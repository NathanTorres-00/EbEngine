const { chromium } = require(process.env.EB_PLAYWRIGHT || "playwright");
const fs = require("node:fs");
const [label = "current", port = "5198"] = process.argv.slice(2);
if (!/^[\w-]+$/.test(label)) throw Error("Invalid label");
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.EB_CHROME,
    args: ["--enable-gpu"],
  });
  try {
    const p = await b.newPage({ viewport: { width: 2240, height: 1200 } });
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
    const assert = require("node:assert/strict");
    await p.addStyleTag({
      content: ".overlay,#motionInfo{display:none!important}",
    });
    report.controls = await p.evaluate(() => {
      const c = eb.commands,
        init = c.snapshot();
      const keys = [
        ...document.querySelectorAll("#journey input[type=range]"),
      ].map((el) => el.id);
      for (const id of keys) {
        const el = document.getElementById(id);
        const to = init[id] === +el.min ? +el.max : +el.min;
        c.apply({ [id]: to });
        if (c.snapshot()[id] !== to) throw Error(id);
        c.undo();
      }
      if (JSON.stringify(init) !== JSON.stringify(c.snapshot()))
        throw Error("Undo drift");
      return keys;
    });
    const shot = async (name) =>
      p.screenshot({
        path: "renders/" + label + "-" + name + ".jpg",
        clip: await p.locator("#view").boundingBox(),
        quality: 94,
      });
    const apply = (patch) =>
      p.evaluate((patch) => eb.commands.apply(patch), patch);
    const pose = () => p.evaluate(() => eb.navigation.pose());
    const camera = (name) => p.selectOption("#shotView", name);
    const mode = (name) => p.selectOption("#motion", name);
    const mark = () =>
      p.evaluate(() => document.querySelector("#saveMark").click());
    const bench = async (name, keys = [], duration = 4500) => {
      for (const k of keys) await p.keyboard.down(k);
      await p.waitForTimeout(650);
      const start = await pose();
      const run = await p.evaluate((ms) => eb.hold(ms), duration);
      const end = await pose();
      const pool = await p.evaluate(() => eb.navigation.pool());
      for (const k of keys) await p.keyboard.up(k);
      assert.ok(pool.allocated <= 25);
      assert.notDeepEqual(start, end);
      assert.deepEqual(errors, []);
      report.results.push({ name, start, end, pool, ...run });
      save();
      console.log(
        name,
        run.fps.toFixed(2),
        run.frame.gpu.p95.toFixed(2),
        run.over25,
        pool,
        end.slice(0, 3).map((x) => x.toFixed(1)),
      );
      await shot(name);
      await mode("still");
    };
    await camera("meadow");
    await mark();
    await mode("walk");
    await bench("meadow", ["w"]);
    await camera("shore");
    await mark();
    await apply({ pace: 1.25 });
    await mode("walk");
    await bench("wade", ["w"]);
    await camera("grove");
    await mode("orbit");
    await bench("orbit", ["d"]);
    await camera("meadow");
    await mode("walk");
    await bench("run", ["Shift", "w"], 3300);
    await camera("valley");
    await apply({ segment: 4 });
    await mode("cinema");
    await bench("path", [], 7000);
    await camera("valley");
    await apply({ worldSize: 500, airSpeed: 40, tilt: 0 });
    await mode("fly");
    await bench("stream500", ["s"], 6200);
    await apply({ worldSize: 1000, airSpeed: 60 });
    await mode("fly");
    await bench("stream1000", ["s"], 8400);
    await camera("valley");
    await apply({ airSpeed: 9, tilt: -22 });
    await mode("fly");
    await bench("flight", ["e", "w"], 3500);
    await camera("valley");
    await mode("fly");
    await p.mouse.move(620, 515);
    await p.mouse.down();
    await p.mouse.move(1920, 515, { steps: 8 });
    await p.mouse.up();
    await p.waitForTimeout(700);
    await shot("reverse");
    await mode("still");
    await apply({ transition: 0 });
    await p.evaluate(() => document.getElementById("recall").click());
    await p.waitForTimeout(300);
    assert.ok(Math.abs((await pose())[0] + 1.45) < 0.001);
    await p.reload();
    await p.waitForFunction(() => document.querySelector("#loading").hidden);
    assert.equal(await p.locator("#marks option").count(), 2);
    await p.evaluate(() => document.querySelector("#forget").click());
    assert.equal(await p.locator("#marks option").count(), 1);
    assert.deepEqual(errors, []);
    report.bookmarks = true;
    save();
    await p.evaluate(() => document.querySelector("#profile").click());
    await apply({ adaptive: false });
    report.controlRuns = {};
    for (const key of report.controls) {
      const shore = [
        "footsteps",
        "wading",
        "driftRate",
        "driftLeaves",
      ].includes(key);
      const cine = [
        "segment",
        "ease",
        "loopPath",
        "trackPoint",
        "transition",
      ].includes(key);
      const moving = [
        "airSpeed",
        "worldSize",
        "streamGrass",
        "farTrees",
      ].includes(key);
      const orbit = key === "orbitRadius";
      const view = shore
        ? "shore"
        : key === "waterline"
          ? "submerged"
          : cine
            ? "valley"
            : "meadow";
      await camera(view);
      const change = await p.evaluate((id) => {
        const c = eb.commands,
          v = c.snapshot()[id],
          el = document.getElementById(id),
          next = v === +el.min ? +el.max : +el.min;
        c.apply({ [id]: next });
        return { from: v, to: next };
      }, key);
      if (cine) {
        if (key === "transition")
          await p.evaluate(() => document.getElementById("recall").click());
        else await mode("cinema");
      } else if (orbit) await mode("orbit");
      else if (key !== "waterline") await mode(moving ? "fly" : "walk");
      const k = orbit ? "d" : moving ? "s" : "w";
      if (key === "sprint") await p.keyboard.down("Shift");
      if (key === "sensitivity") {
        await p.mouse.move(440, 480);
        await p.mouse.down();
        await p.mouse.move(680, 480, { steps: 3 });
        await p.mouse.up();
      }
      if (!cine) await p.keyboard.down(k);
      await p.waitForTimeout(450);
      const { fps, frame, over25 } = await p.evaluate(() => eb.hold(1000));
      report.controlRuns[key] = {
        ...change,
        view,
        fps,
        over25,
        gpu: frame.gpu,
      };
      if (!cine) await p.keyboard.up(k);
      if (key === "sprint") await p.keyboard.up("Shift");
      await mode("still");
      await p.evaluate(() => eb.commands.undo());
    }
    assert.deepEqual(errors, []);
    console.log(
      "Completed",
      Object.keys(report.controlRuns).length,
      "individual control checks",
    );
    save();
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
