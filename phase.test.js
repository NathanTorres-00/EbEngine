import { test } from "node:test";
import assert from "node:assert/strict";
import { solar, erode } from "./nature/erosion.js";
import { channel } from "./nature/flow.js";
import { parameters } from "./nature/parameters.js";
import { phaseDefaults, phaseParameters } from "./nature/phase.js";
import { commands } from "./engine/commands.js";

test("Sun crosses the valley with a normalized direction above the horizon", () => {
  let last = -1;
  for (let h = 6.5; h <= 17.5; h += 0.25) {
    const d = solar(h);
    assert.ok(Math.abs(Math.hypot(...d) - 1) < 1e-6);
    assert.ok(d[0] > last && d[1] > 0);
    assert.ok(Math.abs(d[1] - solar(24 - h)[1]) < 1e-6);
    last = d[0];
  }
});
test("Erosion smooths a ridge without mutating the original endpoint", () => {
  const y = new Float32Array(49);
  y[24] = 32;
  const out = erode(y, 7);
  assert.equal(y[24], 32);
  assert.ok(out[24] < 32 && out[23] > 0);
  assert.deepEqual(out, erode(y, 7));
  assert.deepEqual(
    erode(new Float32Array(49).fill(1), 7),
    new Float32Array(49).fill(1),
  );
});
test("Current stays bounded, avoids stones and leaves dry cells still", () => {
  const w = 20,
    h = 12,
    n = w * h,
    bed = new Uint8Array(n * 4);
  assert.deepEqual(channel(bed, [], w, h), new Float32Array(n * 4));
  bed.fill(110);
  const k = 4 * (w * 6 + 10);
  const straight = channel(bed, [], w, h);
  assert.equal(straight[k], 0);
  assert.ok(straight[k + 1] > 0);
  const flow = channel(bed, [[-29.5, 0, -1.5, 0.75]], w, h);
  assert.equal(flow[k + 2], 0);
  assert.ok(flow.some((x, i) => i % 4 === 0 && Math.abs(x) > 0.01));
  for (let i = 0; i < n; i++)
    assert.ok(Math.hypot(flow[4 * i], flow[4 * i + 1]) < 1.601);
});
test("Phase controls have unique ids and valid steps with grouped undo", () => {
  assert.equal(new Set(parameters.map((p) => p[0])).size, parameters.length);
  const values = { ...phaseDefaults };
  const c = commands(
    phaseParameters.map(([id, label, min, max, step]) => ({
      id,
      label,
      min,
      max,
      step,
    })),
    (k) => values[k],
    (k, v) => (values[k] = v),
  );
  c.preview(phaseDefaults);
  assert.throws(() => c.apply({ hour: 7, wakes: 0.1 }));
  assert.deepEqual(values, phaseDefaults);
  c.apply({ hour: 7, wakes: 0 });
  assert.equal(values.hour, 7);
  c.undo();
  assert.deepEqual(values, phaseDefaults);
});
