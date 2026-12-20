import test from "node:test";
import assert from "node:assert/strict";
import {
  summarizePass,
  formatComparison,
  median,
  trialStats,
} from "./benchmark.js";

function series(...values) {
  return values.map((time, i) => ({
    pass: "Bloom",
    enabled: i === 1 || i === 2,
    gpuMs: Array(30).fill(time),
    frameMs: Array(30).fill(16.67),
  }));
}

test("paired medians resist outliers and balance linear clock drift", () => {
  const trials = series(1, 4, 5, 4);
  trials[0].gpuMs[0] = 100;
  const result = summarizePass(trials);
  assert.equal(result.gpu.quality, "clear");
  assert.deepEqual(result.gpu.roundDeltas, [3, 1]);
  assert.equal(result.frame.quality, "flat");
  assert.deepEqual(formatComparison(result), ["2.50", "4.50", "+2.00", "0.00"]);
  assert.equal(trials[0].gpuMs[0], 100);
  assert.equal(median([3, 1, 4, 2]), 2.5);
  assert.ok(Number.isNaN(median([])));
});

test("contradictory rounds remain flagged even when the average vanishes", () => {
  const result = summarizePass(series(2, 4, 1, 3));
  assert.equal(result.gpu.quality, "noisy");
  assert.equal(formatComparison(result)[2], "0.00 *");
});

test("consistent but small effects are flagged relative to the sample spread", () => {
  const trials = series(4, 4.5, 4.5, 4);
  for (const { gpuMs } of trials) {
    gpuMs.fill(gpuMs[0] - 2, 0, 10);
    gpuMs.fill(gpuMs[15] + 2, 20);
  }
  const result = summarizePass(trials);
  assert.equal(result.gpu.noiseFloor, 2);
  assert.equal(formatComparison(result)[2], "+0.50 *");
  assert.equal(result.gpu.stats[0].p95, 6);
});

test("sparse or invalid GPU samples never become zero-cost measurements", () => {
  const trials = series(1, 2, 2, 1);
  trials[0].gpuMs = [0, -1, NaN, Infinity, ...Array(9).fill(1)];
  const result = summarizePass(trials);
  assert.equal(result.gpu.quality, "missing");
  assert.deepEqual(formatComparison(result), ["—", "—", "—", "0.00"]);
  assert.deepEqual(formatComparison(result, false), [
    "16.67",
    "16.67",
    "—",
    "0.00",
  ]);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), result);
});

test("incomplete, mixed and out-of-order trials cannot be reported", () => {
  const trials = series(1, 2, 2, 1);
  assert.throws(() => summarizePass(trials.slice(1)));
  trials[0].pass = "FXAA";
  assert.throws(() => summarizePass(trials));
  trials[0].pass = "Bloom";
  trials[0].enabled = true;
  assert.throws(() => summarizePass(trials));
});

test("valley frame percentiles ignore unavailable readings", () => {
  const readings = trialStats([
    0,
    NaN,
    Infinity,
    -1,
    ...Array.from({ length: 21 }, (_, i) => i + 1),
  ]);
  assert.equal(readings.samples, 21);
  assert.equal(readings.p95, 20);
  assert.equal(readings.median, 11);
  assert.equal(trialStats([]).p95, null);
});
