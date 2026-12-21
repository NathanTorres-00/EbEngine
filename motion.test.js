import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { exposure, validateFilm, playbackClock } from "./engine/cinema.js";
import { adaptiveQuality } from "./engine/quality.js";
const load = () =>
  JSON.parse(
    readFileSync(
      new URL("./examples/Shutter-Study.ebproject", import.meta.url),
    ),
  ).film;
test("Shutter is deterministic, bounded to the shot and scales with frame interval", () => {
  const { shots } = load();
  const delta = (fps) => {
    const { current, prior } = exposure(shots, 0.5, 180, fps);
    return current[5][4] - prior[5][4];
  };
  assert.ok(Math.abs(delta(24) - Math.PI / 48) < 1e-10);
  assert.ok(Math.abs(delta(60) - Math.PI / 120) < 1e-10);
  assert.equal(exposure([...shots, ...shots], 2.001, 360, 24), null);
  shots[0].keys[0].curve = "Hold";
  assert.equal(exposure(shots, 1.001, 180, 24), null);
});
test("Older projects load and invalid motion settings fail validation", () => {
  const f = load();
  validateFilm(f);
  delete f.motion;
  validateFilm(f);
  for (const change of [
    { strength: -1 },
    { radius: Infinity },
    { enabled: "true" },
  ]) {
    assert.throws(() =>
      validateFilm({ ...f, motion: { ...load().motion, ...change } }),
    );
  }
  assert.throws(() => validateFilm({ ...f, stable: 1 }));
});
test("Stable playback holds resolution under load, respects all locks and leaves export at full scale", () => {
  const q = adaptiveQuality(),
    opts = { floor: 0.75, ceiling: 0.85, budget: 12, adaptive: true };
  for (let i = 0; i < 450; i++)
    assert.equal(q(opts, 30, 25, true, true, true).scale, 0.75);
  const locked = q(
    { ...opts, lockScale: true, lockMask: true, lockGI: true },
    30,
    28,
    true,
    true,
    true,
  );
  assert.deepEqual([locked.scale, locked.mask, locked.gi], [0.85, 1, 1]);
  assert.equal(q(opts, 30, 25, true, false, true).scale, 1);
  assert.equal(
    q({ ...opts, adaptive: false }, 30, 25, true, true, true).scale,
    0.85,
  );
});

test("Playback bounds a stall and restores elapsed time without a second jump", () => {
  const advance = playbackClock();
  assert.equal(advance(null), 0);
  let time = advance(95);
  assert.equal(time, 0.025);
  for (let i = 0; i < 80; i++) {
    const dt = advance(10);
    assert.ok(dt <= 0.011);
    time += dt;
  }
  assert.ok(Math.abs(time - 0.895) < 1e-9);
  assert.equal(advance(80, false), 0.08);
  advance(80);
  advance(null);
  assert.equal(advance(10), 0.01);
});

test("Sustained 30 fps still advances at real time", () => {
  const advance = playbackClock();
  let seconds = 0;
  for (let i = 0; i < 300; i++) seconds += advance(1000 / 30);
  assert.ok(Math.abs(seconds - 10) < 1e-8);
});
