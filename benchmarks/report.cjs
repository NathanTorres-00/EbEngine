// Exercise the comparison viewer against the local Vite dev server.
const { chromium } = require(process.env.EB_PLAYWRIGHT || "playwright");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.EB_CHROME,
  });
  try {
    const p = await browser.newPage({ viewport: { width: 1366, height: 940 } });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("response", (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    await p.goto("http://127.0.0.1:5176/renders/Performance04.html");
    await p.waitForSelector("#soak strong");
    assert.equal(await p.locator("tbody").first().locator("tr").count(), 8);
    await p.click("#shore");
    await p.click("#fixed");
    await p.locator("figure input").press("ArrowRight");
    await p.evaluate(() =>
      Promise.all([...document.images].map((img) => img.decode())),
    );
    await p.selectOption("#detail", "flowers");
    await p.fill("#filter", "caustics");
    assert.equal(await p.locator("#effectTable tr:visible").count(), 1);
    await p.setViewportSize({ width: 390, height: 820 });
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    assert.deepEqual(errors, []);
    console.log("Comparison page passed desktop and narrow-layout checks.");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
