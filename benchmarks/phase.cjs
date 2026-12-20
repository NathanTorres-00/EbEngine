const { chromium } = require(process.env.EB_PLAYWRIGHT || "playwright");
const fs = require("node:fs");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.EB_CHROME,
    args: ["--enable-gpu"],
  });
  try {
    const p = await browser.newPage({
      viewport: { width: 2250, height: 1210 },
    });
    const errors = [];
    p.on("pageerror", (e) => {
      console.log(e.message);
      errors.push(e.message);
    });
    p.on("console", (m) => {
      if (m.type() === "error" || /GPUValidationError/.test(m.text())) {
        if (!errors.length) console.log(m.text().slice(0, 700));
        errors.push(m.text().slice(0, 300));
      }
    });
    await p.goto("http://127.0.0.1:5198/valley.html");
    await p.addStyleTag({
      content:
        "#view{width:1920px!important;height:1080px!important;flex:none!important}.overlay{display:none!important}",
    });
    await p.waitForFunction(
      () =>
        document.querySelector("#loading").hidden &&
        document.querySelector("#view canvas")?.width === 1920,
    );
    const checks = await p.evaluate(async () => {
      const c = window.eb.commands,
        original = c.snapshot();
      c.preview(original);
      const keys = [...document.querySelectorAll("#phase input")].map(
        (x) => x.id,
      );
      for (const key of keys) {
        const el = document.getElementById(key);
        const next = original[key] === +el.min ? +el.max : +el.min;
        c.apply({ [key]: next });
        if (c.snapshot()[key] !== next) throw Error(key);
        c.undo();
      }
      if (JSON.stringify(c.snapshot()) !== JSON.stringify(original))
        throw Error("Undo drift");
      return { controls: keys, all: c.search().length };
    });
    console.log(checks.all);
    const shot = async (camera, name, settings = {}, impact = false) => {
      await p.selectOption("#shotView", camera);
      await p.evaluate(() =>
        window.eb.commands.preview(window.eb.commands.snapshot()),
      );
      await p.evaluate(
        (settings) => window.eb.commands.apply(settings),
        settings,
      );
      await p.waitForTimeout(1550);
      if (impact) {
        await p.evaluate(() => document.getElementById("splashTest").click());
        await p.waitForTimeout(230);
      }
      if (await p.locator("#loading").isVisible())
        throw Error(await p.innerText("#loading"));
      if (errors.length) throw Error(errors[0]);
      await p.screenshot({
        path: "renders/PhaseII-" + name + ".jpg",
        quality: 96,
        clip: await p.locator("#view").boundingBox(),
      });
      console.log(name);
    };
    await shot("valley", "Valley");
    await shot("grove", "Grove");
    await shot("shore", "Shore");
    await shot("shore", "Splash", {}, true);
    await shot("river", "Flow", { flowOnly: 1 });
    await shot("submerged", "Underwater", { flowOnly: 0 });
    await shot("valley", "Dawn", { hour: 7, weather: 0.15, fogBank: 0.9 });
    await shot("bluff", "Bluff", { hour: 10.5, weather: 0.05, fogBank: 0.35 });
    await shot("valley", "Overcast", { weather: 0.9 });
    await shot("shore", "Bypass", { wakes: 0, history: 1, ssgi: 0, bounce: 0 });
    await shot("valley", "Restore", {
      wakes: 1,
      history: 6,
      ssgi: 1.25,
      bounce: 1.2,
      weather: 0.05,
    });
    assert.deepEqual(errors, []);
    fs.writeFileSync(
      "measurements/phase-checks.json",
      JSON.stringify({ ...checks, errors }, null, 2),
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
