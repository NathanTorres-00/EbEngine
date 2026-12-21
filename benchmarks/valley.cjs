const { chromium } = require(process.env.EB_PLAYWRIGHT || "playwright");
const fs = require("node:fs");
const [label = "current", suite = "suite", port = "5198"] =
  process.argv.slice(2);
if (!/^[\w-]+$/.test(label)) throw Error("Invalid label");
(async () => {
  const b = await chromium.launch({
    ...(["video", "pathVideo"].includes(suite)
      ? { channel: "chrome" }
      : { executablePath: process.env.EB_CHROME }),
    args: ["--enable-gpu"],
  });
  try {
    const p = await b.newPage({ viewport: { width: 2418, height: 1243 } });
    const errors = [];
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message.slice(0, 400));
    });
    p.on("console", (m) => {
      if (["error", "warning"].includes(m.type()) && errors.length < 6) {
        console.log(m.text().slice(0, 400));
        if (m.type() === "error") errors.push(m.text().slice(0, 400));
      }
    });
    await p.goto("http://127.0.0.1:" + port + "/valley.html");
    await p.addStyleTag({
      content:
        "#view{width:1920px!important;height:1080px!important;flex:none!important}",
    });
    await p.waitForFunction(
      () =>
        document.querySelector("#loading").hidden &&
        document.querySelector("canvas")?.width === 1920,
    );
    const adapter = await p.evaluate(async () => {
      let a = await navigator.gpu.requestAdapter();
      return [
        a.info.vendor,
        a.info.architecture,
        a.info.description,
        a.features.has("timestamp-query"),
      ];
    });
    console.log(adapter, b.version());
    if (adapter[0] !== "apple") throw Error("Expected Metal on Apple hardware");
    const report = {
      adapter,
      browser: b.version(),
      label,
      errors,
      results: [],
    };
    const save = () =>
      fs.writeFileSync(
        "measurements/" + label + ".json",
        JSON.stringify(report, null, 2),
      );
    await p.waitForTimeout(2000);
    if (!label.startsWith("baseline"))
      await p.evaluate(() => {
        document.querySelector("#performance").open = true;
        document.querySelector("#profile").click();
      });
    if (suite === "editor") {
      const time = async (name, ms) => {
        await p.waitForTimeout(2200);
        const stats = await p.evaluate((d) => eb.hold(d), ms);
        const view = await p.evaluate(
          () =>
            [...document.querySelectorAll("#view canvas")].map((c) => [
              c.width,
              c.height,
            ])[0],
        );
        if (view.join() !== "1920,1080") throw Error(view);
        report.results.push({ name, view, ...stats });
        console.log(
          name,
          stats.fps.toFixed(2),
          stats.frame.gpu.p95?.toFixed(2),
          stats.over25,
        );
        save();
      };
      await p.selectOption("#shotView", "shore");
      await p.evaluate(() => {
        const studio = eb.studio;
        for (const kind of [
          "Tree",
          "Box",
          "Sphere",
          "Cylinder",
          "Flowers",
          "Grass",
        ])
          studio.add(kind);
        studio.section("Brush");
      });
      await p.locator("#inspect select").first().selectOption("Vegetation");
      const box = await p.locator("#view canvas").boundingBox();
      await p.mouse.move(box.x + 310, box.y + 690);
      await p.mouse.down();
      await p.mouse.move(box.x + 830, box.y + 920, { steps: 18 });
      await p.mouse.up();
      const count = await p.evaluate(
        () => eb.studio.snapshot().scene.items.length,
      );
      if (count !== 7) throw Error("Stroke failed " + count);
      await p.evaluate(() => eb.studio.select(2));
      await time("Shore with seven edits and gizmo", 10000);
      await p.screenshot({
        path: "renders/Studio11-Workload.jpg",
        quality: 93,
      });
      await p.click("#projectMenu");
      await p.click('button:has-text("New empty scene")');
      await p.click('#menuBody button:has-text("Continue")');
      await p.evaluate(() => {
        const s = eb.studio;
        for (const kind of ["Sphere", "Cylinder", "Box", "Point"]) s.add(kind);
        s.select(1);
      });
      await time("Empty template with four objects", 8000);
      await p.screenshot({ path: "renders/Studio11-Objects.jpg", quality: 93 });
    } else if (suite === "phaseEffects") {
      report.samples = await p.evaluate(async () => {
        const { commands: c, hold } = window.eb;
        const original = c.snapshot();
        c.apply({ adaptive: false });
        const groups = { valley: [], grove: [], shore: [], submerged: [] };
        for (const input of document.querySelectorAll("#phase input")) {
          const id = input.id;
          const camera =
            id === "waterBelow"
              ? "submerged"
              : input.closest("#phase2") ||
                  ["tracedGloss", "glossSteps"].includes(id)
                ? "shore"
                : input.closest("#phase1")
                  ? "grove"
                  : "valley";
          groups[camera].push(id);
        }
        const samples = {};
        for (const [camera, keys] of Object.entries(groups)) {
          const menu = document.querySelector("#shotView");
          menu.value = camera;
          menu.dispatchEvent(new Event("change"));
          await new Promise((r) => setTimeout(r, 1200));
          for (const key of ["reference", ...keys]) {
            const control = c.search().find((x) => x.id === key);
            const to =
              control &&
              (control.value === control.min ? control.max : control.min);
            if (control) c.apply({ [key]: to });
            await new Promise((r) => setTimeout(r, 600));
            if (["splash", "drops", "sediment"].includes(key))
              document.querySelector("#splashTest").click();
            const { fps, frame, over25 } = await hold(1000);
            samples[camera + "." + key] = {
              from: control?.value,
              to,
              fps,
              over25,
              gpu: frame.gpu,
              cpu: frame.cpu,
            };
            if (control) c.undo();
          }
        }
        c.apply(original);
        return samples;
      });
      save();
    } else if (suite === "effects") {
      report.samples = await p.evaluate(async () => {
        const { commands: c, hold } = window.eb;
        const original = c.snapshot();
        const measure = async () => {
          await new Promise((resolve) => setTimeout(resolve, 550));
          const { fps, frame, over25 } = await hold(1000);
          return {
            fps,
            over25,
            gpu: frame.gpu,
            cpu: frame.cpu,
            draws: frame.draws?.median,
            triangles: frame.triangles?.median,
          };
        };
        c.apply({ adaptive: false });
        const results = { reference: await measure() };
        for (const control of c.search()) {
          const { id, type, value, min, max } = control;
          if (
            [
              "adaptive",
              "floor",
              "budget",
              "refine",
              "lockGI",
              "lockMask",
              "lockScale",
              "occlusion",
            ].includes(id)
          )
            continue;
          const next = type === "boolean" ? !value : value === min ? max : min;
          c.apply({ [id]: next });
          results[id] = { from: value, to: next, ...(await measure()) };
          c.undo();
        }
        c.apply(original);
        return results;
      });
      save();
    } else if (["video", "pathVideo"].includes(suite)) {
      await p.click("#output");
      await p.selectOption("#format", "MP4");
      const before = await p.evaluate(() => window.eb.navigation?.pose());
      await p.selectOption(
        "#shot",
        suite === "pathVideo" ? "Camera path" : "Pan",
      );
      const file = p.waitForEvent("download", { timeout: 60000 });
      await p.click("#renderFile");
      await (await file).saveAs("renders/" + label + ".mp4");
      await p.waitForTimeout(1000);
      if (
        suite === "pathVideo" &&
        JSON.stringify(before) !==
          JSON.stringify(await p.evaluate(() => eb.navigation.pose()))
      )
        throw Error("Export did not restore camera");
      if (await p.locator("#loading").isVisible())
        throw Error(await p.innerText("#loading"));
    } else if (suite === "smoke") {
      report.checks = await p.evaluate(async () => {
        const { commands: c } = window.eb;
        const snapshot = c.snapshot();
        c.preview(snapshot);
        const proposal = { bounce: 1.45, caustic: 0.65, lockGI: true };
        c.apply(proposal);
        c.undo();
        if (JSON.stringify(snapshot) !== JSON.stringify(c.snapshot()))
          throw Error("Undo drift");
        c.redo();
        if (c.snapshot().bounce !== 1.45) throw Error("Redo drift");
        c.undo();
        document.querySelector("#agent").open = true;
        document.querySelector("#previewPatch").click();
        document.querySelector("#acceptPatch").click();
        document.querySelector("#undo").click();
        if (c.snapshot().bounce !== snapshot.bounce)
          throw Error("Agent preview undo");
        return { controls: c.search().length, stages: window.eb.stages };
      });
      for (const name of [
        "depth",
        "gpu",
        "cpu",
        "economy",
        "interactive",
        "cinematic",
        "production",
        "original",
        "native",
        "balanced",
      ]) {
        await p.evaluate((name) => window.eb.preset(name), name);
        await p.waitForTimeout(1600);
        if (await p.locator("#loading").isVisible())
          throw Error(await p.innerText("#loading"));
      }
      for (const id of ["cel", "anime", "photo"]) {
        await p.click("#" + id);
        await p.waitForTimeout(850);
      }
      await p.setViewportSize({ width: 1500, height: 945 });
      await p.evaluate(() => {
        document.querySelector("#view").style.cssText =
          "width:100%!important;height:100%!important";
        document.querySelector("#agent").open = false;
      });
      await p.waitForTimeout(900);
      await p.screenshot({ path: "renders/Inspector04.jpg", quality: 92 });
      report.profile = await p.evaluate(() => window.eb.report());
      save();
    } else if (suite === "route") {
      report.hold = await p.evaluate(() => window.eb.traverse());
      save();
    } else if (suite === "hold" || suite === "sixty") {
      report.hold = await p.evaluate(
        (ms) => window.eb.hold(ms),
        suite === "hold" ? 300000 : 60000,
      );
      save();
      console.log(report.hold.fps);
    } else {
      for (const shot of suite === "suite"
        ? [
            "valley",
            "bluff",
            "meadow",
            "crown",
            "river",
            "grove",
            "flowers",
            "shore",
          ]
        : suite.split(",")) {
        const [camera, profile] = shot.split(":");
        await p.selectOption("#shotView", camera);
        if (profile)
          await p.evaluate((name) => window.eb.preset(name), profile);
        await p.waitForTimeout(750);
        const done = p.waitForEvent("console", {
          timeout: 40000,
          predicate: (m) => m.text().startsWith("EB Valley "),
        });
        await p.click("#measure");
        const data = JSON.parse((await done).text().slice(10));
        if (data.size.join() !== "1920,1080") throw Error(data.size);
        data.tuning = await p.evaluate(() => window.eb?.commands?.snapshot());
        data.profile = await p.evaluate(() => window.eb?.report());
        report.results.push(data);
        save();
        console.log(
          shot,
          data.runs.map((r) => [r.fps.toFixed(1), r.gpuMs.p95?.toFixed(2)]),
        );
        if (camera === "valley" || camera === "shore")
          await p.screenshot({
            path: "renders/" + label + "-" + shot.replace(":", "-") + ".jpg",
            quality: 94,
            clip: await p.locator("#view").boundingBox(),
          });
      }
    }
    if (errors.length) throw Error(errors[0]);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
