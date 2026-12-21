const fs = require("node:fs/promises"),
  path = require("node:path"),
  assert = require("node:assert/strict");
module.exports = async function bench(win, root) {
  const film = process.argv.includes("--film");
  const wc = win.webContents,
    run = (fn) => wc.executeJavaScript("(" + fn.toString() + ")()");
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const report = {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    chip: require("node:os").cpus()[0].model,
    tests: {},
  };
  const out = process.cwd();
  const screenshot = async (name) =>
    fs.writeFile(
      path.join(out, "renders/Native13-" + name + ".jpg"),
      (await wc.capturePage()).resize({ width: 1512 }).toJPEG(92),
    );
  wc.setZoomFactor(
    Math.min(...win.getContentSize().map((v, i) => v / [2418, 1244][i])),
  );
  await wc.insertCSS(
    "body.studio main{width:2418px!important;height:1192px!important}",
  );
  for (let i = 0; i < 120; i++) {
    if (
      await run(
        () => !!window.eb?.studio && document.querySelector("#loading").hidden,
      )
    )
      break;
    if (i % 15 === 0)
      console.log(
        await run(() => [
          location.href,
          document.querySelector("#loading")?.textContent,
          !!navigator.gpu,
        ]),
      );
    await wait(500);
  }
  report.view = await run(async () => {
    const a = await navigator.gpu.requestAdapter(),
      c = document.querySelector("#view canvas");
    return [
      c.width,
      c.height,
      a.info.vendor,
      a.info.architecture,
      !!window.nativeEB,
    ];
  });
  console.log(report.view);
  assert.deepEqual(report.view.slice(0, 2), [1920, 1080]);
  async function record(name, fn) {
    await wait(2800);
    const s = (report.tests[name] = await run(fn));
    console.log(name, s.fps, s.over25, s.frame.gpu?.p95, s.frame.scale?.median);
    await fs.writeFile(
      path.join(
        out,
        process.argv.includes("--objects")
          ? "measurements/objects20.json"
          : film
            ? "measurements/final20.json"
            : "measurements/desktop13.json",
      ),
      JSON.stringify(report, null, 2),
    );
  }
  if (film)
    return require("./film.cjs")(win, root, { run, wait, record, report, out });
  if (process.argv.includes("--smoke")) {
    const file = process.env.EB_TEST_BLEND;
    if (file) {
      const data = (await fs.readFile(file)).toString("base64");
      const converted = await wc.executeJavaScript(`(async()=>{
 const r=await fetch('/__eb/blend',{method:'POST',headers:{'content-type':'application/x-blender','x-eb-conversion':await nativeEB.conversion()},body:Uint8Array.from(atob('${data}'),c=>c.charCodeAt(0))})
 return [r.status,await r.blob().then(b=>b.slice(0,4).text())]
 })()`);
      console.log("Blender", converted);
      assert.deepEqual(converted, [200, "glTF"]);
    }
    await run(() => {
      eb.studio.add("Box");
      document.querySelector("#askAgent").click();
      document.querySelector("#brief").value = "Make the box metallic";
      document.querySelector("#generate").click();
    });
    for (
      let i = 0;
      i < 65 && (await run(() => document.querySelector("#generate").disabled));
      i++
    )
      await wait(500);
    console.log(await run(() => document.querySelector("#director").innerText));
    await run(() => document.querySelector("#accept").click());
    assert.equal(await run(() => eb.studio.snapshot().scene.items[0].metal), 1);
    await run(() => {
      eb.studio.add("Point");
      eb.studio.add("Tree");
    });
    assert.equal(
      await run(() =>
        eb.studio
          .save(true)
          .then(() => nativeEB.recent())
          .then((x) => x.length),
      ),
      1,
    );
    const doc = JSON.parse(
      await fs.readFile(path.join(root, "test.ebproject"), "utf8"),
    );
    assert.equal(doc.scene.items.length, 3);
    console.log("Saved native project");
  } else {
    await record("Valley", () => eb.hold(10000));
    await run(() => {
      document.querySelector("#askAgent").click();
      document.querySelector("#brief").value =
        "Early morning with mist over the river and keep 60 fps";
    });
    await record("Inference", async () => {
      const stats = eb.hold(10000);
      const ids = await nativeEB.plan(document.querySelector("#brief").value);
      return { ...(await stats), ids };
    });
    await run(() => document.querySelector("#generate").click());
    for (
      let i = 0;
      i < 60 && (await run(() => document.querySelector("#generate").disabled));
      i++
    )
      await wait(500);
    report.proposal = await run(
      () => document.querySelector("#director").innerText,
    );
    console.log(report.proposal);
    await screenshot("Agent");
    assert.ok(await run(() => !document.querySelector("#see").disabled));
    await run(() => {
      window.initial = eb.commands.snapshot();
      document.querySelector("#see").click();
    });
    await record("Preview", () => eb.hold(10000));
    await run(() => document.querySelector("#see").click());
    assert.ok(
      await run(
        () =>
          JSON.stringify(initial) === JSON.stringify(eb.commands.snapshot()),
      ),
    );
    await run(() => document.querySelector("#accept").click());
    await wait(500);
    await run(() => document.querySelector("#undo").click());
    assert.ok(
      await run(
        () =>
          JSON.stringify(initial) === JSON.stringify(eb.commands.snapshot()),
      ),
    );
    await record("Traversal", () => eb.traverse(20000));
    await run(() => {
      document.querySelector("#shotView").value = "flowers";
      document.querySelector("#shotView").dispatchEvent(new Event("change"));
    });
    await record("Flowers", () => eb.hold(10000));
    await run(() => {
      document.querySelector("#home").click();
      eb.studio.add("Tree");
      eb.studio.add("Box");
      eb.studio.add("Point");
    });
    await record("Edited", () => eb.hold(60000));
  }
  await run(() => eb.studio.flush());
  const doc = await run(
    async () => JSON.parse(await nativeEB.open("recover")).scene.items.length,
  );
  assert.equal(doc, 3);
  console.log("Recovery round trip OK");
  await run(() => {
    document.querySelector("#output").click();
    document.querySelector("#dimensions").value = "1280";
    document.querySelector("#enqueue").click();
    document.querySelector("#dimensions").value = "1920";
    document.querySelector("#enqueue").click();
    document.querySelector("#runQueue").click();
  });
  await wait(5000);
  const files = (await fs.readdir(root)).filter((n) => n.endsWith(".png"));
  assert.equal(files.length, 2);
  console.log("Render queue OK");
  await run(() => document.querySelector("#dismiss").click());
};
