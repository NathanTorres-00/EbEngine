import test from "node:test";
import assert from "node:assert/strict";
import { coveredMs } from "./timer.js";

test("GPU time counts overlapping and nested intervals once, excluding gaps", () => {
  assert.equal(
    coveredMs([
      6000000n,
      7000000n,
      1000000n,
      3000000n,
      2000000n,
      4000000n,
      2200000n,
      2400000n,
    ]),
    4,
  );
});
test("invalid timestamp ordering cannot lower the benchmark result", () => {
  assert.ok(Number.isNaN(coveredMs([500n, 0n])));
});
