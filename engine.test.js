import { test } from "node:test";
import assert from "node:assert/strict";
import * as T from "three/webgpu";
import { commands } from "./engine/commands.js";
import { adaptiveQuality } from "./engine/quality.js";
import { specs } from "./engine/controls.js";
import { partitionInstances, partitionSurface } from "./engine/partition.js";
import { passTimes } from "./timer.js";
import { graph } from "./engine/runtime.js";
import { summarize } from "./engine/profiler.js";
const defaults = Object.fromEntries(
  Object.entries(specs).map(([k, v]) => [k, v[1]]),
);
test("adaptive quality bounds, locks, cooldown, recovery and export bypass", () => {
  const adapt = adaptiveQuality();
  const run = (n, cost, patch = {}) =>
    Array.from({ length: n }, () =>
      adapt({ ...defaults, ...patch }, 16.7, cost, false),
    ).at(-1);
  assert.equal(run(1, 30).scale, 0.85);
  assert.equal(run(44, 15).scale, 0.8);
  assert.equal(run(45, 18).scale, 0.8);
  assert.equal(run(450, 16).scale, 0.75);
  assert.equal(run(1, 16, { lockGI: true }).gi, 1);
  assert.equal(run(1, 16, { lockMask: true }).mask, 1);
  assert.equal(run(1, 16, { lockScale: true }).scale, 0.85);
  assert.equal(run(900, 6).scale, 0.85);
  assert.equal(adapt(defaults, 16, 15, true, false).scale, 1);
});
test("agent proposals validate atomically and undo a group", () => {
  const values = { a: 0, b: true };
  const c = commands(
    [
      { id: "a", min: 0, max: 1, step: 0.1 },
      { id: "b", type: "boolean" },
    ],
    (k) => values[k],
    (k, v) => (values[k] = v),
  );
  assert.throws(() => c.apply({ a: 0.4, b: 0 }));
  assert.throws(() => c.apply({ a: 0.41 }));
  assert.throws(() => c.apply({ unknown: 1 }));
  assert.equal(c.preview({ a: 0.4, b: false }).length, 2);
  assert.equal(values.a, 0);
  c.apply({ a: 0.4, b: false });
  assert.equal(values.b, false);
  c.undo();
  assert.deepEqual(values, { a: 0, b: true });
  c.redo();
  assert.equal(values.a, 0.4);
});
test("frame graph rejects forward dependencies and skips disabled work", () => {
  assert.throws(() => graph([{ id: "composition", after: ["beauty"] }]));
  const a = [];
  graph([
    { id: "a", enabled: () => false, run: () => a.push(0) },
    { id: "b", after: ["a"], run: () => a.push(1) },
  ]).run({});
  assert.deepEqual(a, [1]);
});
test("per-pass labels handle overlaps and absent samples", () => {
  const row = {
    passes: passTimes(
      [0n, 3000000n, 1000000n, 4000000n, 1000000n, 2000000n],
      ["scene", "scene", "AO"],
    ),
  };
  assert.deepEqual(row.passes, { scene: 4, AO: 1 });
  assert.equal(summarize([row, {}]).passes.AO.samples, 1);
});
test("indexed terrain tiles retain all triangles and share vertices", () => {
  const g = new T.PlaneGeometry(60, 60, 20, 20).rotateX(-Math.PI / 2);
  const scene = new T.Scene(),
    mesh = new T.Mesh(g);
  scene.add(mesh);
  const toggle = partitionSurface(mesh);
  toggle(true);
  const parts = scene.children[1].children;
  assert.ok(parts.length > 1);
  assert.equal(
    parts.reduce((sum, p) => sum + p.geometry.index.count, 0),
    g.index.count,
  );
  assert.ok(
    parts.every(
      (p) => p.geometry.attributes.position === g.attributes.position,
    ),
  );
  assert.equal(mesh.visible, false);
  toggle(false);
  assert.equal(mesh.visible, true);
});
test("spatial batches keep transforms paired with instance data", () => {
  const mesh = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshBasicMaterial(),
    3,
  );
  mesh.geometry.setAttribute(
    "height",
    new T.InstancedBufferAttribute(new Float32Array([1, 20, 2]), 1),
  );
  [1, 20, 2].forEach((x, i) =>
    mesh.setMatrixAt(i, new T.Matrix4().makeTranslation(x, 0, 0)),
  );
  const parent = new T.Group();
  parent.add(mesh);
  partitionInstances(mesh)(true);
  assert.equal(parent.children[1].children.length, 2);
  for (const part of parent.children[1].children)
    for (let i = 0; i < part.count; i++) {
      const m = new T.Matrix4();
      part.getMatrixAt(i, m);
      assert.equal(m.elements[12], part.geometry.attributes.height.getX(i));
    }
});
