import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as T from "three/webgpu";
import { uniform, normalWorldGeometry, positionLocal } from "three/tsl";
import { refineBanks } from "./nature/relief.js";

test("subdivision shares the diagonal and keeps open edges fixed", () => {
  const g = new T.BufferGeometry();
  g.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      [0, 0.1, -20, 1, 0.1, -20, 1, 0.1, -21, 0, 0.1, -21],
      3,
    ),
  );
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.computeVertexNormals();
  g.setAttribute("raisedNormal", g.attributes.normal.clone());
  g.setAttribute("lift", new T.Float32BufferAttribute([0, 0, 0, 0], 1));
  const mat = new T.MeshBasicNodeMaterial();
  mat.positionNode = positionLocal;
  refineBanks(g, mat, normalWorldGeometry, uniform(1), () => 1);
  assert.equal(g.index.count, 24);
  assert.equal(g.attributes.position.count, 9);
  assert.equal(g.attributes.fineLift.array.filter((v) => v !== 0).length, 1);
  const raised = g.attributes.fineLift.array.findIndex((v) => v > 0);
  assert.equal(g.attributes.position.getX(raised), 0.5);
  assert.equal(g.attributes.position.getZ(raised), -20.5);
});
test("optimized field meshes have valid indices, finite vertices and bounded triangle counts", () => {
  for (const name of [
    "ash-body",
    "ash-branch",
    "coast-body",
    "coast-branch",
    "stone-body",
  ]) {
    const buf = readFileSync(
      new URL("./public/field/" + name + ".bin", import.meta.url),
    );
    const count = buf.readUInt32LE(0);
    const data = new Float32Array(buf.buffer, buf.byteOffset + 4, 8 * count);
    const indices = new Uint32Array(
      buf.buffer,
      buf.byteOffset + 4 + count * 32,
      (buf.length - 4 - count * 32) / 4,
    );
    assert.ok(data.every(Number.isFinite));
    assert.ok(
      indices.length > 0 && indices.length < 60000 && indices.length % 3 === 0,
    );
    assert.ok(indices.every((i) => i < count));
  }
});
