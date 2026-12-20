// node bake-field.mjs <directory with unzipped Poly Haven 1K glTF and maps>
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { MeshoptSimplifier } from "three/addons/libs/meshopt_simplifier.module.js";
await MeshoptSimplifier.ready;
const dir = process.argv[2],
  out = "public/field";
for (const [asset, short] of [
  ["tree_small_02", "ash"],
  ["island_tree_02", "coast"],
  ["rock_boulder_cracked", "stone"],
]) {
  const doc = JSON.parse(readFileSync(join(dir, asset + "_1k.gltf")));
  const data = readFileSync(join(dir, doc.buffers[0].uri));
  function read(id) {
    const a = doc.accessors[id],
      v = doc.bufferViews[a.bufferView];
    const Type = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[
      a.componentType
    ];
    return new Type(
      data.buffer,
      data.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0),
      a.count * { SCALAR: 1, VEC3: 3, VEC2: 2 }[a.type],
    );
  }
  for (const p of doc.meshes[0].primitives) {
    const name = doc.materials[p.material].name;
    const part = name.includes("leaves")
      ? "leaves"
      : name.includes("branches")
        ? "branch"
        : "body";
    const file = out + "/" + short + "-" + part;
    const pos = read(p.attributes.POSITION),
      normal = read(p.attributes.NORMAL),
      uv = read(p.attributes.TEXCOORD_0);
    if (part === "leaves") {
      // Stratified samples from the source crown. Expand to bent leaf cards at load time.
      const roots = [];
      const n = short === "ash" ? 4800 : 15700;
      let seed = 117;
      for (let i = 0; i < n; i++) {
        seed = (seed * 16807) % 2147483647;
        const j =
          Math.floor(((i + seed / 2147483647) * pos.length) / (3 * n)) * 3;
        roots.push(...pos.subarray(j, j + 3));
      }
      writeFileSync(
        file + ".bin",
        new Uint8Array(new Float32Array(roots).buffer),
      );
    } else {
      const target =
        short === "stone" ? 3700 : part === "branch" ? 19400 : 15500;
      const [idx] = MeshoptSimplifier.simplify(
        read(p.indices),
        pos,
        3,
        target * 3,
        0.018,
        ["Prune", "Permissive"],
      );
      const map = new Map(),
        packed = [];
      const index = Uint32Array.from(idx, (i) => {
        if (!map.has(i)) {
          map.set(i, map.size);
          packed.push(
            ...pos.subarray(3 * i, 3 * i + 3),
            ...normal.subarray(3 * i, 3 * i + 3),
            ...uv.subarray(i * 2, i * 2 + 2),
          );
        }
        return map.get(i);
      });
      console.log(short, part, index.length / 3, map.size);
      writeFileSync(
        file + ".bin",
        Buffer.concat([
          Buffer.from(new Uint32Array([map.size]).buffer),
          Buffer.from(new Float32Array(packed).buffer),
          Buffer.from(index.buffer),
        ]),
      );
    }
    const prefix =
      asset +
      (part === "body"
        ? ""
        : part === "leaves"
          ? "_leaves"
          : short === "ash"
            ? "_branch"
            : "_branches");
    for (const type of part === "leaves"
      ? ["diff", "alpha", "nor_gl"]
      : part === "branch"
        ? ["diff"]
        : ["diff", "nor_gl"]) {
      const filename = prefix + "_" + type + "_1k.jpg";
      const source = readFileSyncSafe(filename);
      writeFileSync(file + "-" + type + ".jpg", source);
    }
  }
}
function readFileSyncSafe(name) {
  try {
    return readFileSync(join(dir, name));
  } catch {
    return readFileSync(join(dir, "textures", name));
  }
}
