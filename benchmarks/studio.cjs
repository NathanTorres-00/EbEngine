const { chromium } = require(process.env.EB_PLAYWRIGHT || "playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.EB_CHROME,
    args: ["--enable-gpu"],
  });
  const p = await browser.newPage({ viewport: { width: 1512, height: 940 } });
  p.setDefaultTimeout(12000);
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.stack?.slice(0, 500));
  });
  p.on("console", (m) => {
    if (
      m.type() === "error" ||
      /GPUValidationError|invalid due/.test(m.text())
    ) {
      errors.push(m.text().slice(0, 300));
      if (errors.length < 4) console.log(m.text().slice(0, 700));
    }
  });
  const port = process.argv[2] || 5198;
  const shot = async (name) => {
    await p.waitForTimeout(1100);
    await p.screenshot({
      path: (process.env.EB_SHOTS || "renders/") + "Studio11-" + name + ".jpg",
      quality: 92,
    });
    assert.deepEqual(errors, []);
  };
  const click = (sel) => p.locator(sel).first().click();
  const state = () => p.evaluate(() => eb.studio.snapshot());
  const obj = async (name) => {
    await click("#addObject");
    await p.getByRole("button", { name, exact: true }).last().click();
    await p.waitForTimeout(550);
  };
  try {
    await p.goto("http://127.0.0.1:" + port + "/valley.html");
    await p.waitForFunction(
      () => document.querySelector("#loading").hidden && window.eb?.studio,
    );
    await p.waitForTimeout(2000);
    await shot("Valley");
    const ask = async (request) => {
      await click("#askAgent");
      await p.fill("#brief", request);
      await click("#generate");
      await p.waitForSelector("#accept:enabled");
    };
    const controls = () => p.evaluate(() => eb.commands.snapshot());
    const initial = await controls();
    await ask("Morning mist");
    await p.locator("#diff input").first().uncheck();
    await click("#see");
    assert.equal((await controls()).hour, initial.hour);
    assert.notEqual((await controls()).fogBank, initial.fogBank);
    await click("#director header button");
    await p.waitForTimeout(100);
    assert.deepEqual(await controls(), initial);
    await ask("Camera path through the meadow");
    const marks = () => p.evaluate(() => eb.studio.project().bookmarks);
    const old = await marks();
    await click("#accept");
    assert.equal((await marks()).length, 3);
    await click("#backEdit");
    assert.deepEqual(await marks(), old);
    await ask("Add a tree at sunset");
    await click("#see");
    assert.equal((await state()).scene.items[0].kind, "Tree");
    await click("#accept");
    await click("#backEdit");
    assert.deepEqual(await controls(), initial);
    assert.equal((await state()).scene.items.length, 0);

    await click('#sceneRows button:has-text("River")');
    await click("#inspect .pin");
    await click("#stars");
    assert.equal(await p.locator("#inspect [data-key=flow]").count(), 1);
    await p.keyboard.press("Meta+k");
    await p.fill("#menuBody input", "leaf normals".slice(0, -1));
    await p.keyboard.press("Enter");
    await p.waitForSelector("#inspect [data-key=leafNormals]");
    await obj("Box");
    await shot("Edit");
    await ask("metallic");
    await click("#accept");
    assert.equal((await state()).scene.items[0].metal, 1);
    await click("#backEdit");
    assert.equal((await state()).scene.items[0].metal, 0);

    await p.keyboard.press("Meta+d");
    assert.equal((await state()).scene.items.length, 2);
    await click("#backEdit");
    assert.equal((await state()).scene.items.length, 1);
    await click("#nextEdit");
    assert.equal((await state()).scene.items.length, 2);
    await p
      .locator("#objectRows button")
      .first()
      .click({ modifiers: ["Meta"] });
    await p.keyboard.press("Meta+g");
    assert.equal((await state()).scene.items.filter((o) => o.parent).length, 2);
    await click("#backEdit");
    assert.equal((await state()).scene.items.length, 2);
    await click("#projectMenu");
    await click('button:has-text("New empty scene")');
    await click('button:has-text("Continue")');
    await obj("Sphere");
    await shot("Empty");
    // Red X handle in the default empty scene camera.
    const box = await p.locator("#view canvas").boundingBox();
    const x = box.x + box.width / 2 + 56,
      y = box.y + box.height / 2 + 102;
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x + 75, y, { steps: 8 });
    await p.mouse.up();
    assert.ok((await state()).scene.items[0].position[0] > 0.1, "X gizmo drag");
    await click("#backEdit");
    assert.equal((await state()).scene.items[0].position[0], 0);
    await obj("Area");
    await shot("Light");
    await click("#brush");
    await p.locator("#inspect select").first().selectOption("Vegetation");
    const r = await p.locator("#view canvas").boundingBox();
    const drag = async () => {
      await p.mouse.move(r.x + r.width * 0.17, r.y + r.height * 0.73);
      await p.mouse.down();
      await p.mouse.move(r.x + r.width * 0.55, r.y + r.height * 0.78, {
        steps: 14,
      });
      await p.mouse.up();
    };
    await drag();
    await shot("Scatter");
    assert.equal((await state()).scene.items.at(-1).kind, "Scatter");
    const importFiles = async (files) => {
      await p.setInputFiles("#files", files);
      await click('#menuBody>button:has-text("Import")');
      await p.waitForTimeout(1100);
    };
    await importFiles([
      {
        name: "Test.obj",
        mimeType: "text/plain",
        buffer: Buffer.from("v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n"),
      },
    ]);
    assert.equal((await state()).scene.items.at(-1).kind, "Model");
    await importFiles([
      {
        name: "sample_roughness.png",
        mimeType: "image/png",
        buffer: Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIW2P4//8/AwAI/AL+KDvqeAAAAABJRU5ErkJggg==",
          "base64",
        ),
      },
    ]);
    const header = Buffer.from(
      "#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 4 +X 8\n",
    );
    await importFiles([
      {
        name: "day.hdr",
        mimeType: "application/octet-stream",
        buffer: Buffer.concat([header, Buffer.alloc(128, 128)]),
      },
    ]);
    assert.ok((await state()).scene.env);
    const volume = Buffer.alloc(16 + 2 * 64);
    volume.write("EBV1");
    for (const at of [4, 8, 12]) volume.writeUInt32LE(4, at);
    await importFiles([
      {
        name: "cloud.ebv",
        mimeType: "application/octet-stream",
        buffer: volume,
      },
    ]);
    assert.ok((await state()).scene.cloud);
    const before = await state();
    assert.ok(before.scene.items.at(-1).maps.roughnessMap);
    const download = p.waitForEvent("download");
    await click("#saveScene");
    const file = await (await download).path();
    await click("#projectMenu");
    await click('button:has-text("New River Valley")');
    await click('button:has-text("Continue")');
    await click("#brush");
    await p.locator("#inspect select").first().selectOption("Raise");
    await drag();
    await shot("Sculpt");
    assert.equal((await state()).scene.items.at(-1).kind, "Sculpt");
    await p.setInputFiles("#openProject", file);
    await click('#menuBody>button:has-text("Continue")');
    await p.waitForTimeout(1000);
    assert.deepEqual((await state()).scene, before.scene);
    await shot("Reopen");
    if (port === "5176" && fs.existsSync("/tmp/eb11-fixture.blend")) {
      await importFiles("/tmp/eb11-fixture.blend");
      await p.waitForFunction(
        () =>
          eb.studio.snapshot().scene.items.at(-1).name.endsWith(".blend.glb"),
        null,
        { timeout: 45000 },
      );
      await shot("Blender");
    }
    console.log("Passed editor workflows");
  } catch (e) {
    console.log(
      await p
        .locator("#loading")
        .textContent()
        .catch(() => ""),
    );
    await p.screenshot({ path: "/tmp/ebfail.jpg" });
    throw e;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
