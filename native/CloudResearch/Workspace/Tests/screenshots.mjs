// Capture workspace screenshots at 1440x900, 1920x1080 and 2560x1440 (needs a Playwright
// Chromium: `npx playwright install chromium`). Not part of `npm test`: the cloud environment
// that built this prototype had no browser, so no screenshots were produced there.
//
//   npm run build && npm run screenshots            # writes Screenshots/<ws>-<w>x<h>.png
import { chromium } from "playwright";
import { createServer } from "vite";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "Screenshots");
fs.mkdirSync(out, { recursive: true });
const server = await createServer({ root, server: { port: 5191, host: "127.0.0.1" }, logLevel: "error" });
await server.listen();
const browser = await chromium.launch({ args: ["--use-gl=angle", "--enable-unsafe-swiftshader"] });
const sizes = [[1440, 900], [1920, 1080], [2560, 1440]];
const shots = [["world", "Boulder"], ["cinema", ""], ["light", ""], ["material", "Boulder"], ["render", ""], ["animate", "Boulder"]];
for (const [w, h] of sizes) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  for (const [ws, sel] of shots) {
    await page.goto(`http://127.0.0.1:5191/?fresh&ws=${ws}${sel ? `&select=${encodeURIComponent(sel)}` : ""}`);
    await page.waitForTimeout(1500);
    const file = path.join(out, `${ws}-${w}x${h}.png`);
    await page.screenshot({ path: file });
    console.log("wrote", path.relative(root, file));
  }
  await page.close();
}
await browser.close();
await server.close();
