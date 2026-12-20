import { test } from "node:test";
import assert from "node:assert/strict";
import { uniform, vec3 } from "three/tsl";
import { flora } from "./nature/plants.js";
import { Group, RepeatWrapping, LinearMipmapLinearFilter } from "three/webgpu";
import { surfaceMap, gravelMap } from "./nature/materials.js";

for (const [name, generate] of [
  ["terrain", () => surfaceMap(false, 128)],
  ["bark", () => surfaceMap(true, 128)],
  ["gravel", () => gravelMap(128)],
]) {
  test(name + " repeats, filters and regenerates deterministically", () => {
    const map = generate();
    assert.equal(map.wrapS, RepeatWrapping);
    assert.equal(map.wrapT, RepeatWrapping);
    assert.equal(map.generateMipmaps, true);
    assert.equal(map.minFilter, LinearMipmapLinearFilter);
    const { data } = map.image;
    assert.equal(data.length, 128 * 128 * 4);
    assert.deepEqual(data, generate().image.data);
    for (let c = 0; c < 3; c++) {
      const channel = data.filter((_, i) => i % 4 === c);
      assert.ok(new Set(channel).size > 16);
      if (name !== "gravel" && c < 2) {
        assert.ok(Math.min(...channel) < 128 && Math.max(...channel) > 128);
      }
    }
  });
}

test("species sliders preserve the other populations and reuse their buffers", () => {
  const scene = new Group();
  const names = ["lupines", "daisies", "ferns", "reeds"];
  const light = Object.fromEntries(names.map((name) => [name, uniform(1)]));
  Object.assign(light, { openness: 1, irradiance: vec3(0), direct: 1 });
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
  const buffers = scene.children.map((mesh) => mesh.geometry.index);
  assert.equal(buffers.length, names.length);
  for (const name of names) {
    light[name].value = 0;
    light.showPlants(1);
    scene.children.forEach((mesh, i) => {
      assert.equal(mesh.visible, mesh.name !== name);
      assert.equal(mesh.geometry.index, buffers[i]);
      assert.ok(buffers[i].count > 0);
      assert.equal(
        mesh.geometry.drawRange.count,
        mesh.name === name ? 0 : buffers[i].count,
      );
    });
    light[name].value = 1;
  }
  light.showPlants(0.5);
  for (const { geometry } of scene.children) {
    assert.ok(
      geometry.drawRange.count > 0 &&
        geometry.drawRange.count < geometry.index.count,
    );
    assert.equal(geometry.drawRange.count % 3, 0);
  }
  light.showPlants(0);
  assert.ok(
    scene.children.every(
      (mesh) => !mesh.visible && mesh.geometry.drawRange.count === 0,
    ),
  );
});
