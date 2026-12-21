import { test } from "node:test";
import assert from "node:assert/strict";
import {
  curves,
  curve,
  focal,
  fov,
  validateFilm,
  lensDefaults,
  sample,
  lengthOf,
  valleyFilm,
} from "./engine/cinema.js";
const film = () => ({ lens: { ...lensDefaults }, shots: valleyFilm() });
test("16:9 lens presets invert the vertical gate projection", () => {
  for (const mm of [18, 24, 35, 50, 85])
    assert.ok(Math.abs(focal(fov({ sensor: 36, mm }), 36) - mm) < 1e-8);
});
test("Curves respect endpoints, dwell and monotonicity", () => {
  for (const key of curves) {
    let prev = curve(0, key);
    assert.equal(prev, 0);
    for (let i = 1; i <= 100; i++) {
      const n = curve(i / 100, key);
      assert.ok(n >= prev);
      prev = n;
    }
    assert.equal(prev, 1);
  }
  assert.equal(curve(0.999, "Hold"), 0);
});
test("Cuts select the next shot at the exact frame and stop on the final key", () => {
  const { shots } = validateFilm(film());
  assert.equal(lengthOf(shots), 16);
  assert.equal(sample(shots, 95 / 24).index, 0);
  assert.equal(sample(shots, 96 / 24).index, 1);
  assert.equal(sample(shots, 6).lens.focus, 12.9);
  assert.equal(sample(shots, 20).u, 1);
  assert.equal(sample(shots, -1).u, 0);
});
test("Orbit preserves distance from pivot, yaw crosses the short arc", () => {
  const s = film().shots.at(-1);
  const pivot = (pose) => [
    pose[0] + s.radius * Math.sin(pose[3]),
    pose[2] - s.radius * Math.cos(pose[3]),
  ];
  const [x, z] = pivot(sample([s], 0).pose);
  const [X, Z] = pivot(sample([s], 4).pose);
  assert.ok(Math.hypot(x - X, z - Z) < 1e-8);
  s.rig = "Free";
  s.keys[0].pose[3] = 3.1;
  s.keys[1].pose[3] = -3.1;
  assert.ok(Math.abs(sample([s], 2).pose[3] - Math.PI) < 1e-8);
});
test("Sparse object tracks interpolate independently from lens keys", () => {
  const { shots } = film();
  const keys = shots[0].keys;
  keys[0].objects[7] = [0, 1, 2, 0, 0, 0, 1, 1, 1];
  keys[1].objects[7] = [2, 3, 4, 0, 0, 0, 1, 1, 1];
  keys.splice(1, 0, { ...keys[0], at: 0.5, objects: {} });
  assert.deepEqual(sample(shots, 2).objects[7].slice(0, 3), [1, 2, 3]);
  assert.deepEqual(sample(shots, 4).objects, {});
});
test("Malformed track data is rejected before scene replacement", () => {
  for (const fn of [
    (s) => (s.duration = 0),
    (s) => (s.keys[0].lens.fstop = 0),
    (s) => (s.keys[1].at = 0),
    (s) => (s.keys[0].objects[1] = [NaN]),
    (s) => (s.keys[0].pose[5] = 180),
  ]) {
    const doc = film();
    fn(doc.shots[0]);
    assert.throws(() => validateFilm(doc));
  }
});
