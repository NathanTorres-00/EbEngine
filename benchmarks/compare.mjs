import { readFileSync } from "node:fs";
const [before, after] = process.argv
  .slice(2)
  .map((path) => JSON.parse(readFileSync(path)));
if (
  before.adapter.join() !== after.adapter.join() ||
  before.browser !== after.browser
)
  throw Error("Browser or adapter mismatch");
const results = [];
for (const view of after.results) {
  const camera = view.settings.camera;
  const ref = before.results.find((x) => x.settings.camera === camera);
  if (
    !ref ||
    ref.size.join() !== view.size.join() ||
    ref.settings.quality !== view.settings.quality
  )
    throw Error("No compatible baseline for " + camera);
  for (const shot of view.runs) {
    const b = ref.runs.find((item) => item.shot === shot.shot);
    const prior = b.gpuMs.p95,
      current = shot.gpuMs.p95;
    if (!prior || !current) throw Error("GPU timestamp data unavailable");
    results.push({
      camera,
      shot: shot.shot,
      fps: +shot.fps.toFixed(2),
      prior: +prior.toFixed(2),
      current: +current.toFixed(2),
      changePct: +(100 * (current / prior - 1)).toFixed(1),
      over25: shot.over25ms,
      regression: current > prior * 1.1 || shot.fps < b.fps - 1,
      headroom: current <= 13,
    });
  }
}
console.table(results);
if (results.some((r) => r.regression)) process.exitCode = 1;
