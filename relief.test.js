import { trail } from "./nature/trail.js";
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three/webgpu";
import {
  heightSampler,
  gridSampler,
  shapeStone,
  displace,
} from "./nature/relief.js";
import { uniform, vec3 } from "three/tsl";
import { meadow } from "./nature/meadow.js";

test("height samples repeat on both axes and respect flipped image rows", () => {
  const map = heightSampler(
    Uint8Array.from([
      0, 0, 0, 255, 255, 0, 0, 255, 51, 0, 0, 255, 102, 0, 0, 255,
    ]),
    2,
  );
  assert.equal(map(0.25, 0.25), 0.2);
  assert.equal(map(0.75, 0.75), 1);
  assert.equal(map(-0.25, 1.75), 1);
  assert.ok(Math.abs(map(0, 0.75) - 0.5) < 1e-6);
});
test("roots follow the rendered triangle diagonal as the valley widens", () => {
  const pos = new T.Float32BufferAttribute(
    [-1, 0, 0, 1, 0, 0, -2, 0, -1, 2, 0, -1],
    3,
  );
  const sample = gridSampler(pos, 2, [0, 1, 3, 2]);
  assert.equal(sample(0.5, 0.5), 1);
  assert.equal(sample(-0.5, 0.5), 1.25);
  assert.equal(sample(1, 0.5), 1.25);
  assert.equal(sample(-3, 0.5), 0);
  const g = new T.BufferGeometry();
  g.setAttribute("position", pos);
  g.setIndex([0, 1, 3, 0, 3, 2]);
  g.computeVertexNormals();
  const source = pos.array.slice();
  const m = new T.MeshBasicNodeMaterial();
  const { h } = displace(g, m, uniform(1), (x) => x * 0.1);
  assert.deepEqual(source, pos.array);
  assert.ok(h[0] < 0 && h[3] > 0);
  assert.ok(Array.from(g.attributes.raisedNormal.array).every(Number.isFinite));
});
test("stone displacement has no accumulated drift or uploads at rest", () => {
  const g = new T.IcosahedronGeometry(1, 2);
  const attr = g.attributes.position;
  const base = attr.array.slice();
  const update = shapeStone(g, () => 0.68);
  update(1);
  assert.notDeepEqual(attr.array, base);
  const v = attr.version;
  update(1);
  assert.equal(attr.version, v);
  update(0);
  assert.deepEqual(attr.array, base);
});
test("meadow uses shared instanced geometry, stable roots and distance thinning", () => {
  const scene = new T.Group();
  const light = {
    surfaceY: () => 5,
    liftAt: () => 0.11,
    displacement: uniform(1),
    direct: 1,
    openness: 1,
    irradiance: vec3(0),
  };
  Object.assign(light, {
    windAngle: uniform(15),
    localWind: uniform(0.6),
    grassPress: uniform(0.9),
    recovery: uniform(5),
  });
  trail(light, uniform(0));
  meadow(
    scene,
    () => 5,
    () => 0.5,
    light,
    uniform(0),
    uniform(1),
    1,
  );
  const camera = new T.PerspectiveCamera();
  camera.position.set(0, 5, 0);
  const count = () =>
    scene.children.reduce(
      (sum, m) => sum + (m.visible ? m.geometry.instanceCount : 0),
      0,
    );
  light.updateMeadow(camera, 1);
  const full = count();
  assert.ok(full > 100000);
  assert.ok(
    scene.children.every(
      (m) =>
        m.geometry.isInstancedBufferGeometry &&
        m.geometry.instanceCount <= m.geometry.attributes.bladeRoot.count,
    ),
  );
  light.updateMeadow(camera, 0.5);
  assert.ok(Math.abs(count() - full * 0.5) < scene.children.length);
  light.updateMeadow(camera, 0);
  assert.equal(count(), 0);
  camera.position.z = 100;
  light.updateMeadow(camera, 1);
  assert.equal(count(), 0);
});
