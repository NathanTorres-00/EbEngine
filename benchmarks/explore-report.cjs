const { chromium } = require(process.env.EB_PLAYWRIGHT || "playwright");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.EB_CHROME,
    args: ["--enable-gpu"],
  });
  try {
    const p = await browser.newPage({ viewport: { width: 1440, height: 910 } });
    const errors = [];
    p.on("pageerror", (e) => {
      console.error(e.message);
      errors.push(e.message);
    });
    p.on("response", (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    await p.goto("http://127.0.0.1:5176/renders/Explore09.html");
    await p.waitForSelector("#motion tr");
    assert.equal(await p.locator("#motion tr").count(), 8);
    assert.equal(await p.locator("#cameras tr").count(), 9);
    assert.equal(await p.locator("#fx tr").count(), 28);
    for (const button of await p.locator("#views button").all()) {
      if ((await button.textContent()) === "Film") continue;
      await button.click();
      await p.evaluate(() => document.querySelector("img").decode());
    }
    await p.click("summary");
    await p.setViewportSize({ width: 390, height: 820 });
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await p.setViewportSize({ width: 1440, height: 910 });
    await p.goto("http://127.0.0.1:5176/valley.html");
    await p.waitForFunction(() => document.querySelector("#loading").hidden);
    await p.click("#explore");
    await p.keyboard.down("w");
    await p.waitForTimeout(1100);
    await p.keyboard.up("w");
    assert.ok(await p.evaluate(() => eb.navigation.pose()[2] < -1));
    await p.keyboard.press("Escape");
    assert.equal(await p.inputValue("#motion"), "still");
    await p.locator("#journey details summary").first().click();
    await p.fill("#markName", "North bank");
    await p.click("#saveMark");
    await p.click("#effects09 summary");
    await p.waitForTimeout(500);
    await p.screenshot({ path: "renders/Inspector09.jpg", quality: 93 });
    await p.click("#anime");
    assert.ok(await p.locator("#journey").isHidden());
    await p.click("#cel");
    await p.waitForTimeout(500);
    await p.click("#photo");
    await p.waitForTimeout(1100);
    assert.ok(await p.locator("#loading").isHidden());
    assert.deepEqual(errors, []);
    console.log("Report, keyboard, bookmarks and three styles passed.");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
