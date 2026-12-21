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
};
