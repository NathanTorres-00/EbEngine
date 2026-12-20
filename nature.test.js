import assert from "node:assert/strict";
import test from "node:test";
import { Vector3, Group } from "three/webgpu";
import { uniform, vec3 } from "three/tsl";
import { sweep } from "./nature/branching.js";
import { groundContacts } from "./nature/contacts.js";
import { flora } from "./nature/plants.js";

test("bark wraps exactly around curved limbs with continuous longitudinal UVs", () => {
  const b = { limbs: [], axes: [], rings: [], faces: [] };
  sweep(
    [new Vector3(), new Vector3(0.2, 0.5, 0.1), new Vector3(0.9, 1, 0.2)],
    0.29,
    0.03,
    12,
    9,
    0.3,
    b,
  );
  assert.equal(b.faces.length, 9 * 12 * 6);
  assert.ok(b.faces.every((i) => i >= 0 && i < b.limbs.length / 3));
  for (let i = 0; i < 10; i++) {
    const k = 13 * i;
    const a = new Vector3().fromArray(b.limbs, k * 3);
    const z = new Vector3().fromArray(b.limbs, (k + 12) * 3);
    assert.ok(a.distanceTo(z) < 1e-6);
    assert.ok(Math.abs(b.rings[k * 2 + 24] - b.rings[k * 2] - 2) < 1e-6);
    assert.ok(!i || b.rings[k * 2 + 1] > b.rings[(k - 13) * 2 + 1]);
  }
});
test("contact shadows deepen under overlapping objects and extend away from the sun", () => {
  const { map, stamp } = groundContacts(256);
  const sample = (x, y) => map.image.data[y * 256 + x];
  stamp(0, 32, 1, 3, 0.8);
  const center = sample(128, 128);
  assert.ok(center > sample(132, 117) && sample(132, 117) > 0);
  assert.equal(sample(124, 139), 0);
  stamp(0, 32, 1, 3, 0.8);
  assert.ok(sample(128, 128) > center);
  stamp(32, 64, 1, 1, 1);
  assert.equal(sample(0, 255), 0);
});
test("habitat excludes lupines at the waterline and cattails above it and switching back reuses geometry", () => {
  const scene = new Group();
  const light = {
    openness: 1,
    direct: 1,
    irradiance: vec3(0),
    habitat: uniform(1),
  };
  for (const name of ["ferns", "lupines", "reeds", "daisies"])
    light[name] = uniform(1);
  flora(
    scene,
    () => 0.21,
    () => 0,
    () => 1,
    light,
    1,
    uniform(0),
    uniform(1),
  );
  light.showPlants(1);
  assert.deepEqual(
    scene.children.filter((m) => m.visible).map((m) => m.name),
    ["daisies", "ferns"],
  );
  light.habitat.value = 0;
  light.showPlants(1);
  assert.equal(scene.children.filter((m) => m.visible).length, 4);
  light.habitat.value = 1;
  light.showPlants(1);
  assert.equal(scene.children.length, 8);
  assert.equal(scene.children.filter((m) => m.visible).length, 2);
});
