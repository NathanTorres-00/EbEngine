const { chromium } = require(process.env.EB_PLAYWRIGHT || "playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.EB_CHROME,
    args: ["--enable-gpu"],
  });
  try {
    const p = await b.newPage({ viewport: { width: 1512, height: 940 } });
    const errors = [];
    p.on("console", (m) => {
      if (
        m.type() === "error" ||
        /validationerror|invalid due/i.test(m.text())
      ) {
        if (errors.length < 3) console.log(m.text().slice(0, 800));
        errors.push(m.text().slice(0, 150));
      }
    });
    p.on("pageerror", (e) => {
      console.log(e.stack.slice(0, 450));
      errors.push(e.message);
    });
    const shot = async (n) => {
      await p.waitForTimeout(1000);
      await p.screenshot({
        path: (process.env.EB_SHOTS || "renders/Film15-") + n + ".jpg",
        quality: 94,
      });
    };
    await p.goto(
      "http://127.0.0.1:" + (process.argv[2] || 5198) + "/valley.html",
    );
    await p.waitForFunction(
      () => window.eb?.studio && document.querySelector("#loading").hidden,
      null,
      { timeout: 50000 },
    );
    await p.click('[data-dock="Timeline"]');
    await p.click("#demo15");
    await shot("Camera");
    const project = () => p.evaluate(() => eb.studio.project());
    let doc = await project();
    assert.equal(doc.film.shots.length, 4);
    if (!process.env.EB_SHOTS)
      fs.writeFileSync(
        "examples/River-Light.ebproject",
        JSON.stringify(doc, null, 2),
      );
    await p.click("#play15");
    await p.waitForTimeout(1600);
    await p.click("#play15");
    await p.evaluate(() => {
      eb.studio.cine.seek(6, true);
      eb.studio.openTimeline();
    });
    await shot("Meadow");
    await p.click("#key15");
    assert.equal((await project()).film.shots[1].keys.length, 3);
    await p.click("#backEdit");
    assert.equal((await project()).film.shots[1].keys.length, 2);
    await p.click("#nextEdit");
    assert.equal((await project()).film.shots[1].keys.length, 3);
    await p.evaluate(() => eb.studio.cine.tour());
    for (let i = 0; i < 5; i++)
      await p.locator("#filmTour button.active").click();
    await p.locator("#filmTour button.active").click();
    assert.equal(await p.locator("#filmTour").count(), 0);
    await p.evaluate(() => {
      eb.studio.cine.seek(5.123, true);
      eb.studio.openTimeline();
    });
    const roundTrip = await p.evaluate(async () => {
      const doc = JSON.stringify(eb.studio.project());
      return await eb.studio.openProject({ text: () => doc });
    });
    assert.equal(roundTrip, true);
    assert.equal((await project()).film.playhead, 5.123);
    await p.evaluate(() => {
      eb.studio.add("Box");
      eb.studio.openTimeline();
    });
    const id = (await project()).scene.items.at(-1).id;
    await p.locator("#drawer select[title]").first().selectOption(String(id));
    await p.click("#key15");
    assert.ok(
      (await project()).film.shots[1].keys.some(
        (k) => k.objects[id]?.length === 9,
      ),
    );
    const picker = p
      .locator("#inspect label")
      .filter({ hasText: "Follow focus" })
      .locator("select");
    await picker.selectOption(String(id));
    assert.equal((await project()).film.lens.tracking, id);
    await p
      .locator("#inspect .cineRow button")
      .filter({ hasText: "85" })
      .click();
    assert.equal((await project()).film.lens.mm, 85);
    await p.click("#backEdit");
    assert.equal((await project()).film.lens.mm, 32);
    const orbit = fs.readFileSync("examples/Orbit-Study.ebproject", "utf8");
    const ok = await p.evaluate(async (body) => {
      const studio = eb.studio;
      const ready = await studio.openProject({ text: () => body });
      studio.openTimeline();
      studio.cine.seek(1, true);
      return ready;
    }, orbit);
    assert.equal(ok, true);
    await shot("Orbit");
    const controls = p
      .locator("#inspect details details")
      .filter({ hasText: "Object motion" });
    await controls.locator("summary").click();
    await controls.locator("input[type=checkbox]").uncheck();
    assert.equal((await project()).film.motion.enabled, false);
    await p.click("#backEdit");
    assert.equal((await project()).film.motion?.enabled ?? true, true);
    const input = controls.locator("input[type=number]").first();
    await input.fill("1.75");
    await input.press("Enter");
    assert.equal((await project()).film.motion.strength, 1.75);
    assert.equal(
      await p.evaluate(async () => {
        const body = JSON.stringify(eb.studio.project());
        return eb.studio.openProject({ text: () => body });
      }),
      true,
    );
    assert.equal((await project()).film.motion.strength, 1.75);
    assert.deepEqual(errors, []);
    console.log("Film UI passed");
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
