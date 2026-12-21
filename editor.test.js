import test from "node:test";
import assert from "node:assert/strict";
import {
  item,
  defaults,
  validate,
  channel,
  descendants,
  deform,
} from "./editor/model.js";
import { commands } from "./engine/commands.js";
const project = (...items) => ({
  version: 1,
  scene: { ...defaults, items },
  assets: [],
});
test("Nested selection includes children, rejects cycles and dangling parents", () => {
  const root = item("Group", 1),
    child = item("Group", 2),
    box = item("Box", 3);
  child.parent = 1;
  box.parent = 2;
  const doc = project(box, child, root, item("Grass", 4));
  validate(doc);
  assert.deepEqual(descendants(doc.scene.items, [1]), new Set([1, 2, 3]));
  root.parent = 3;
  assert.throws(() => validate(doc), /hierarchy/);
  root.parent = 5;
  assert.throws(() => validate(doc), /hierarchy/);
});
test("Invalid transforms and excessive scatter are rejected before loading", () => {
  const layer = {
    ...item("Scatter", 1),
    points: [[0, 0, 0]],
    radius: 1,
    strength: 1,
    density: 4,
  };
  const doc = project(layer);
  validate(doc);
  layer.density = 5e6;
  assert.throws(() => validate(doc), /brush/);
  layer.position[0] = Infinity;
  assert.throws(() => validate(doc), /transform/);
});
test("Brush falloff, visibility and layer order", () => {
  const stroke = {
    ...item("Sculpt", 1),
    mode: "Raise",
    points: [[0, 3, 0]],
    radius: 2,
    strength: 1,
  };
  assert.equal(deform(1, 0, 1, [stroke]), 1.5);
  assert.equal(deform(2, 0, 1, [stroke]), 1);
  assert.equal(deform(0, 0, 1, [stroke, { ...stroke, mode: "Flatten" }]), 3);
  stroke.visible = false;
  assert.equal(deform(0, 0, 1, [stroke]), 1);
});
test("PBR file naming assigns independent channels", () => {
  assert.deepEqual(
    ["nor_gl", "AO", "roughness", "albedo", "metallic", "height"].map((x) =>
      channel("rock_" + x + ".png"),
    ),
    [
      "normalMap",
      "aoMap",
      "roughnessMap",
      "map",
      "metalnessMap",
      "displacementMap",
    ],
  );
});
test("Scene changes and effect controls share one undo stack", () => {
  let sun = 0,
    mesh = true;
  const c = commands(
    [{ id: "sun", min: 0, max: 2, step: 1 }],
    () => sun,
    (_, v) => (sun = v),
  );
  c.apply({ sun: 2 });
  c.transaction((key) => (mesh = key === "after"));
  c.undo();
  assert.deepEqual([sun, mesh], [2, false]);
  c.undo();
  assert.equal(sun, 0);
  c.redo();
  c.redo();
  assert.deepEqual([sun, mesh], [2, true]);
  c.clear();
  assert.equal(c.undo(), false);
});
