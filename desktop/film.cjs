const fs = require("node:fs/promises"),
  path = require("node:path"),
  assert = require("node:assert/strict");
module.exports = async function film(
  win,
  root,
  { run, wait, record, report, out },
) {
  const render = process.argv.includes("--showcase");
  const click = (id) =>
    win.webContents.executeJavaScript(
      "document.getElementById(" + JSON.stringify(id) + ").click()",
    );
  const select = (id, val) =>
    win.webContents.executeJavaScript(
      `(()=>{const e=document.getElementById(${JSON.stringify(id)});e.value=${JSON.stringify(val)};e.dispatchEvent(new Event("change"))})()`,
    );
  async function exportJob(format, dimensions, name) {
    await click("output");
    await select("dimensions", dimensions);
    await select("format", format);
    await select("shot", "Timeline");
    const before = await fs.readdir(root);
    await click("enqueue");
    await click("runQueue");
    for (let i = 0; i < 360; i++) {
      await wait(500);
      const status = await run(
        () => document.querySelector("#outputStatus").textContent,
      );
      if (i % 20 === 0) console.log(status);
      if (/complete|Saved .* PNG frames/.test(status)) break;
      if (!/Frame |Preparing|^$/.test(status)) throw Error(status);
    }
    const files = (await fs.readdir(root))
      .filter((n) => !before.includes(n) && /\.(mp4|png)$/.test(n))
      .sort();
    console.log("Export", format, files.length);
    assert.equal(files.length, format === "PNG sequence" ? 24 : 1);
    if (name)
      await fs.copyFile(
        path.join(root, files[0]),
        path.join(out, "renders", name),
      );
    await click("dismiss");
    await wait(500);
  }
  if (render) {
    await run(() => eb.studio.cine.demo());
    await wait(1400);
    await exportJob("MP4", 1920, "River-Light.mp4");
    await run(() => eb.studio.cine.seek(13, true));
    await exportJob("PNG", 3840, "River-Light-4K.png");
    await run(() => {
      const film = structuredClone(eb.studio.project().film);
      film.shots = film.shots.slice(0, 1);
      film.shots[0].duration = 1;
      eb.studio.cine.load(film);
    });
    await exportJob("PNG sequence", 1280);
    return;
  }
  const profile = (label, ms) =>
    record(label, Function("return eb.hold(" + ms + ")"));
  async function orbit(enabled, valley = false) {
    const doc = JSON.parse(
      await fs.readFile(
        path.join(out, "examples/Shutter-Study.ebproject"),
        "utf8",
      ),
    );
    doc.film.motion.enabled = enabled;
    if (valley) {
      doc.scene.empty = false;
      // Lift the test rig and camera together above the river.
      for (const item of doc.scene.items)
        if (!item.parent) item.position[1] += 5;
      for (const key of doc.film.shots[0].keys) {
        key.pose[1] += 5;
        key.objects[5][1] += 5;
      }
    }
    assert.equal(
      await win.webContents.executeJavaScript(
        "eb.studio.openProject({text:()=>" +
          JSON.stringify(JSON.stringify(doc)) +
          "})",
      ),
      true,
    );
    await run(() => eb.studio.cine.seek(0.26, true));
    await wait(950);
  }
  if (process.argv.includes("--motion")) {
    for (const enabled of [false, true]) {
      await orbit(enabled);
      await exportJob(
        "PNG",
        1920,
        enabled ? "Motion-On.png" : "Motion-Off.png",
      );
    }
    await exportJob("MP4", 1920, "Shutter-Study.mp4");
    return;
  }
  async function measureObjects(valley) {
    for (const enabled of [false, true]) {
      await orbit(enabled, valley);
      await run(() => {
        eb.studio.cine.play();
      });
      await wait(300);
      assert.ok(await run(() => eb.studio.cine.playing()));
      const size = await run(() => {
        const canvas = document.querySelector("#view canvas");
        return [canvas.width, canvas.height];
      });
      assert.deepEqual(size, [1920, 1080]);
      await profile(
        (valley ? "ValleyObject" : "Object") + (enabled ? "On" : "Off"),
        valley ? 15000 : 8000,
      );
      assert.ok(await run(() => eb.studio.cine.playing()));
      if (enabled && valley) {
        await run(() => eb.preset("interactive"));
        await profile("InteractiveObjectOn", 15000);
        assert.ok(await run(() => eb.studio.cine.playing()));
      }
      await run(() => eb.studio.cine.stop());
    }
  }
  if (process.argv.includes("--objects")) {
    await run(() => {
      eb.studio.openTimeline();
      document.querySelector("#play15").nextElementSibling.click();
      document.querySelector("[data-dock=Timeline]").click();
    });
    await measureObjects(false);
    await measureObjects(true);
    return;
  }
  await profile("Valley", 8000);
  await run(() => {
    eb.studio.cine.demo();
    eb.studio.cine.play();
  });
  await profile("Moving", 10000);
  await run(() => {
    eb.studio.cine.stop();
    eb.studio.cine.seek(6, true);
  });
  await profile("Meadow", 8000);
  await run(() => eb.studio.cine.seek(10, true));
  await profile("Water", 8000);
  await run(() => {
    eb.studio.openTimeline();
    document.querySelector("#play15").click();
    document.querySelector("#play15").nextElementSibling.click();
  });
  await win.webContents.insertCSS("body.studio main{height:1346px!important}");
  await wait(500);
  const view = await run(() => {
    const c = document.querySelector("#view canvas");
    return [c.width, c.height];
  });
  await win.webContents.insertCSS(
    "body.studio main{height:" + (1346 + 1080 - view[1]) + "px!important}",
  );
  await wait(600);
  report.timelineView = await run(() => {
    const c = document.querySelector("#view canvas");
    return [c.width, c.height];
  });
  assert.deepEqual(report.timelineView, [1920, 1080]);
  await profile("Timeline", 60000);
  await run(() => {
    eb.studio.cine.stop();
    eb.studio.cine.seek(0, true);
    document.querySelector("[data-dock=Timeline]").click();
  });
  await win.webContents.insertCSS("body.studio main{height:1192px!important}");
  await run(() => {
    for (let i = 0; i < 50; i++) eb.studio.add(i % 2 ? "Tree" : "Box");
    eb.studio.section("Camera");
  });
  await profile("Large", 10000);
  await run(() => eb.studio.flush());
  const check = await run(async () => {
    const body = await nativeEB.open("recover");
    const doc = JSON.parse(body);
    const success = await eb.studio.openProject({ text: () => body });
    return [success, doc.film.shots.length, doc.scene.items.length];
  });
  console.log("Recovery", check);
  assert.deepEqual(check, [true, 4, 50]);
  report.recovery = check;
  await profile("Reopened", 8000);
  await measureObjects(false);
  await measureObjects(true);
};
