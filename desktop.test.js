import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import storageTools from "./desktop/storage.cjs";
import { plan } from "./engine/director.js";
import { commands } from "./engine/commands.js";
import { parameters } from "./nature/parameters.js";
import { specs } from "./engine/controls.js";
const schema = parameters.map(([id, label, min, max, step]) => ({
  id,
  label,
  min,
  max,
  step,
  type: "number",
}));
for (const [id, [label, value, min, max, step]] of Object.entries(specs))
  schema.push({ id, label, min, max, step, type: typeof value });
test("All model directions use registered editor domains", () => {
  const api = commands(
    schema,
    () => undefined,
    () => {},
  );
  for (const name of "morning sunset midday mist clearAir overcast blueSky brighter darker bounce calm rapids breeze stillAir wet flowers lush cinematic focus optimize".split(
    " ",
  )) {
    const p = plan("", [name], schema);
    assert.ok(api.preview(p.patch).length, name);
  }
});
test("Preview and revert leave redo intact", () => {
  let ev = 0;
  const api = commands(
    schema,
    () => ev,
    (_, v) => (ev = v),
  );
  api.apply({ ev: 1 });
  api.undo();
  api.transient({ ev: -0.5 });
  api.transient({ ev: 0 });
  api.redo();
  assert.equal(ev, 1);
  assert.throws(() => api.transient({ ev: 0, unknown: 1 }));
  assert.equal(ev, 1);
});
test("Frame target survives an incomplete model reply and preserves grass", () => {
  const p = plan(
    "Morning at 60 FPS",
    ["morning", "untrusted", "morning"],
    schema,
  );
  assert.equal(p.patch.hour, 7.5);
  assert.equal(p.patch.adaptive, true);
  assert.equal(p.measure, true);
  assert.ok(!("blades" in p.patch));
  assert.deepEqual(plan("set ev to 0.4", ["darker"], schema).patch, {
    ev: 0.4,
  });
});
test("Offline commands select known objects and imported models only", () => {
  const models = [{ name: "Pine.glb", id: "pine" }];
  assert.deepEqual(plan("place pine model", [], schema, models).objects, [
    { kind: "Model", asset: "pine", name: "Pine.glb" },
  ]);
  assert.equal(plan("add a tree", [], schema).objects[0].kind, "Tree");
  assert.deepEqual(plan("sunset", [], schema, [], true).patch, {});
});
test("Recovery, library and recent files persist across process restarts", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "eb-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const a = storageTools.storage(dir);
  const asset = {
    name: "Pine.glb",
    id: "pine",
    kind: "model",
    data: "data:,a",
  };
  await a.autosave({ assets: ["pine"] }, [asset]);
  await a.remember("one");
  await a.remember("two");
  await a.remember("one");
  const b = storageTools.storage(dir);
  assert.deepEqual(JSON.parse(await b.recover()).assets, [asset]);
  assert.deepEqual(await b.recent(), ["one", "two"]);
  await assert.rejects(b.library("../bad"));
  await b.clear();
  assert.equal(await b.recover(), undefined);
  assert.equal((await b.library()).length, 1);
  const file = join(dir, "test.ebproject");
  await a.atomic(file, "first");
  await b.atomic(file, "second");
  assert.equal(await readFile(file, "utf8"), "second");
});
test("Material recommendations address the selected item and camera directions stay reversible", () => {
  const selection = { kind: "Box", name: "Cube", id: 1, metal: 0, rough: 0.6 };
  const p = plan(
    "make the box metallic",
    ["metallic"],
    schema,
    [],
    false,
    selection,
  );
  assert.deepEqual(
    p.objects.map((c) => [c.property, c.value]),
    [
      ["rough", 0.18],
      ["metal", 1],
    ],
  );
  assert.equal(selection.metal, 0);
  const path = plan(
    "Create a camera path through the meadow",
    ["none"],
    schema,
  );
  assert.equal(path.objects[0].kind, "Path");
  assert.equal(path.patch.segment, 8);
});

test("A literal material edit overrides an unrelated lighting classification", () => {
  const p = plan("Make the box metallic", ["morning"], schema, [], false, {
    kind: "Box",
    id: 1,
    name: "Box",
    rough: 1,
    metal: 0,
  });
  assert.deepEqual(p.patch, {});
  assert.equal(p.objects[1].value, 1);
});
