import { test } from "node:test";
import assert from "node:assert/strict";
import * as T from "three/webgpu";
import {
  bounds,
  blendPose,
  exploreParams,
  exploreDefaults,
} from "./nature/explore.js";
import { commands } from "./engine/commands.js";
import { streaming } from "./nature/trail.js";
import { parameters } from "./nature/parameters.js";
test("Ranges include the original camera and keep the mountain backdrop outside collision bounds", () => {
  for (const size of [250, 500, 750, 1000]) {
    const [a, b, c, d] = bounds(size);
    assert.equal(b - a, size);
    assert.equal(d - c, size);
    assert.ok(a < 0 && b > 0 && c < 0 && c >= -160 && d > 0);
  }
});
test("Camera interpolation takes the short arc across north and animates the lens", () => {
  const a = [0, 2, 5, Math.PI - 0.1, 0, 50, 1, 5],
    b = [2, 4, 7, -Math.PI + 0.1, 10, 60, 3, 9];
  const mid = blendPose(a, b, 0.5, 1);
  assert.deepEqual(mid, [1, 3, 6, Math.PI, 5, 55, 2, 7]);
  assert.ok(blendPose(a, b, 0.1, 1)[0] < blendPose(a, b, 0.1, 0)[0]);
  assert.deepEqual(blendPose(a, b, 0, 0.3), a);
});
test("Movement and physics controls validate and undo atomically", () => {
  const values = { ...exploreDefaults };
  const c = commands(
    exploreParams.map(([id, label, min, max, step]) => ({
      id,
      label,
      min,
      max,
      step,
    })),
    (k) => values[k],
    (k, v) => (values[k] = v),
  );
  c.preview(values);
  assert.equal(new Set(parameters.map(([k]) => k)).size, parameters.length);
  assert.throws(() => c.apply({ pace: 1.25, worldSize: 350 }));
  assert.deepEqual(values, exploreDefaults);
  c.apply({ pace: 1.25, worldSize: 1000, collide: 0, windAngle: -55 });
  c.undo();
  assert.deepEqual(values, exploreDefaults);
});
test("Ground cover reuses a fixed pool and restores identical roots after a long round trip", () => {
  const scene = new T.Group(),
    cam = new T.PerspectiveCamera(),
    g = new T.InstancedBufferGeometry();
  for (const name of ["position", "gradient"])
    g.setAttribute(name, new T.Float32BufferAttribute([0, 0, 0], 3));
  g.setIndex([0]);
  const light = {
    floorAt: () => 2,
    streamGrass: { value: 1 },
    blades: { value: 1 },
  };
  streaming(scene, light, new T.MeshBasicMaterial(), g);
  const roots = () =>
    Array.from(
      scene.children.find((m) => m.userData.x === 0 && m.userData.z === 0)
        .geometry.attributes.bladeRoot.array,
    );
  cam.position.set(0, 4, 0);
  light.stream(cam);
  const original = roots();
  assert.ok(original.some((v) => v !== 0));
  light.stream(cam);
  assert.equal(light.pool().builds, 25);
  for (let i = 0; i <= 800; i += 16) {
    cam.position.z = i;
    light.stream(cam);
  }
  assert.equal(scene.children.length, 25);
  cam.position.set(0, 4, 0);
  light.stream(cam);
  assert.deepEqual(roots(), original);
  light.streamGrass.value = 0;
  light.stream(cam);
  assert.equal(light.pool().resident, 0);
  assert.ok(scene.children.every((m) => !m.visible));
});
import { highlands } from "./nature/range.js";
test("Outer terrain rejects appended refinement vertices and nonmonotone rows", () => {
  const pos = new T.Float32BufferAttribute(
    [0, 0, 0, 1, 0, 0, 0, 0, -1, 1, 0, -1, 0.5, 0, -0.5],
    3,
  );
  assert.throws(() => highlands(null, pos, 2), /complete terrain rows/);
  const rows = new T.Float32BufferAttribute([...pos.array, 0.6, 0, -0.5], 3);
  assert.throws(() => highlands(null, rows, 2), /rows must be ordered/);
});
import { explore } from "./nature/explore.js";
test("Walking stamps land, slows in water, triggers wakes and stops on blur", (t) => {
  const controls = new Map(),
    listeners = new Map();
  const mode = { value: "walk", selectedOptions: [{ textContent: "Walk" }] };
  controls.set("motion", mode);
  const prior = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: () => null },
  });
  globalThis.window = {
    addEventListener: (name, fn) => listeners.set(name, fn),
  };
  globalThis.document = {
    getElementById: (k) => {
      if (!controls.has(k)) controls.set(k, { replaceChildren() {} });
      return controls.get(k);
    },
    querySelector: () => null,
    addEventListener() {},
  };
  t.after(() => {
    if (prior) Object.defineProperty(globalThis, "localStorage", prior);
    else delete globalThis.localStorage;
    delete globalThis.window;
    delete globalThis.document;
  });
  let pose = [0, 1.6, 0, 0, 0, 48, 0, 10],
    height = 0,
    pressed = 0,
    splashes = 0,
    clock = 0;
  const s = { ...exploreDefaults, gait: 0 };
  const nav = explore({
    state: s,
    canvas: { focus() {} },
    light: {
      floorAt: () => height,
      press: () => pressed++,
      splashAt: () => splashes++,
    },
    read: () => pose.slice(),
    write: (p) => (pose = p),
    blocked: () => false,
  });
  mode.onchange();
  const move = () => {
    for (let i = 0; i < 120; i++) nav.update((clock += 1000 / 60));
  };
  const key = (code) =>
    listeners.get("keydown")({ code, target: {}, preventDefault() {} });
  key("KeyW");
  move();
  const land = -pose[2];
  assert.ok(land > 3.6 && land <= 4);
  assert.ok(pressed > 100);
  assert.equal(splashes, 0);
  height = -0.7;
  move();
  const wet = -pose[2] - land;
  assert.ok(wet > 2 && wet < 3);
  assert.ok(splashes >= 3);
  assert.ok(Math.abs(pose[1] - 0.9) < 0.001);
  const count = splashes;
  s.footsteps = 0;
  move();
  assert.equal(splashes, count);
  listeners.get("blur")();
  const start = pose.slice();
  move();
  assert.deepEqual(start, pose);
  key("Escape");
  assert.equal(nav.active(), false);
});
