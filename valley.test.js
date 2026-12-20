import test from "node:test";
import assert from "node:assert/strict";
import { heightField } from "./nature/heightField.js";
import { temporalStep } from "./nature/finish.js";

test("foliage only raises the crown channel and overlapping trees keep the tallest crown", () => {
  const ground = (x, d) => x + d;
  const trees = [
    [-0.5, 70, 64.5, 9, true],
    [-0.5, 70, 64.5, 4, false],
    [140, 20, 12, 8, false],
  ];
  const data = heightField(ground, trees, 128);
  const i = 2 * (64 * 128 + 63);
  assert.equal(data[i], 64);
  assert.equal(data[i + 1], 79);
  assert.equal(data[0], data[1]);
  assert.deepEqual(data, heightField(ground, trees.reverse(), 128));
});
test("camera motion and temporal bypass discard previous samples", () => {
  const fresh = { index: 0, weight: 0, x: 0, y: 0 };
  assert.deepEqual(temporalStep(7, 8, true), fresh);
  assert.deepEqual(temporalStep(7, 1, false), fresh);
  assert.equal(temporalStep(0, 8, false).weight, 0.5);
  assert.equal(temporalStep(91, 8, false).weight, 0.875);
});
test("subpixel samples are centered and stay within half a pixel", () => {
  const samples = Array.from({ length: 8 }, (_, i) =>
    temporalStep(i, 6, false),
  );
  for (const axis of ["x", "y"]) {
    assert.equal(
      samples.reduce((sum, p) => sum + p[axis], 0),
      0,
    );
    assert.ok(samples.every((p) => Math.abs(p[axis]) < 0.5));
  }
});
