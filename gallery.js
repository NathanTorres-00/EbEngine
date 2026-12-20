import * as T from "three/webgpu";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

function limestone() {
  const n = 512,
    pixels = new Uint8Array(n * n * 4);
  let seed = 27;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const field = Float32Array.from({ length: n * n }, () => rand() - 0.5);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let l = 210 + 26 * (rand() - 0.5) - (rand() < 0.024 ? rand() * 90 : 0);
      for (let step = 2; step <= 64; step *= 2) {
        const a = x / step,
          b = y / step,
          i = Math.floor(a),
          j = Math.floor(b),
          u = a - i,
          v = b - j;
        const at = (x, y) => field[(y % (n / step)) * n + (x % (n / step))];
        l +=
          12 *
          ((1 - v) * ((1 - u) * at(i, j) + u * at(i + 1, j)) +
            v * ((1 - u) * at(i, j + 1) + u * at(i + 1, j + 1)));
      }
      pixels.set([l, l, l, 255], 4 * (y * n + x));
    }
  const map = new T.DataTexture(pixels, n, n);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

// A linear HDR studio panorama. Its tall windows form long highlights on curved metal.
function studio() {
  const w = 512,
    h = 256,
    data = new Uint16Array(w * h * 4);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const u = i / w,
        v = j / h;
      const window =
        v > 0.46 &&
        v < 0.78 &&
        (u < 0.3 || (u > 0.55 && u < 0.72)) &&
        (u * 18) % 1 > 0.14;
      const light = window ? 5 : v > 0.85 ? 1.5 : v < 0.49 ? 0.38 : 0.12;
      data.set(
        [
          light,
          light * (v < 0.5 ? 0.81 : 0.94),
          light * (v < 0.5 ? 0.63 : 0.94),
          1,
        ].map(T.DataUtils.toHalfFloat),
        4 * (j * w + i),
      );
    }
  const env = new T.DataTexture(data, w, h, T.RGBAFormat, T.HalfFloatType);
  env.mapping = T.EquirectangularReflectionMapping;
  env.needsUpdate = true;
  return env;
}
export function buildGallery() {
  const scene = new T.Scene();
  scene.background = new T.Color(0x96c8fc).multiplyScalar(1.4);
  const env = studio();
  const surface = (opts) => new T.MeshStandardMaterial(opts);
  const map = limestone();
  const stone = surface({
    color: 0xe7d4ba,
    map,
    bumpMap: map,
    bumpScale: 0.034,
    roughness: 0.8,
  });
  const floor = stone.clone();
  floor.color.setHex(0xcab9a6);
  floor.roughness = 0.42;
  const dark = surface({ color: 0x33261a, roughness: 0.45, metalness: 0.45 });
  const add = (geometry, material, x, y, z) => {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  };
  function box(w, h, d, x, y, z, mat = stone) {
    const geo = new T.BoxGeometry(w, h, d);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(
        i,
        (uv.getX(i) * (i < 8 ? d : w)) / 3,
        (uv.getY(i) * (i >= 8 && i < 16 ? d : h)) / 3,
      );
    }
    return add(geo, mat, x, y, z);
  }
  for (let x = -4; x <= 4; x++)
    for (let z = -5; z <= 3; z++)
      box(2.99, 0.22, 2.99, x * 3, -0.11, z * 3, floor);
  box(30, 0.15, 30, 0, -0.25, -2, dark);
  // Recessed gallery and colonnade
  box(0.5, 10, 26, 5, 5, -3);
  box(20, 10, 0.4, 0, 5, -13);
  for (let i = -1; i < 5; i++) {
    box(0.68, 8, 0.85, -3.6, 4, 3 - i * 3.4);
    box(8.6, 0.45, 0.85, 0.5, 7.5, 3 - i * 3.4);
  }
  function arcade(z) {
    const s = new T.Shape();
    s.moveTo(-4, 0);
    s.lineTo(-2.1, 0);
    s.lineTo(-2.1, 2.8);
    s.absarc(0.2, 2.8, 2.3, Math.PI, 0, true);
    s.lineTo(2.5, 0);
    s.lineTo(5, 0);
    s.lineTo(5, 8);
    s.lineTo(-4, 8);
    s.closePath();
    const g = new T.ExtrudeGeometry(s, {
      depth: 0.56,
      bevelSize: 0.024,
      bevelThickness: 0.024,
      bevelSegments: 2,
      curveSegments: 48,
    });
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, uv.getX(i) / 3, uv.getY(i) / 3);
    add(g, stone, 0, 0, z);
  }
  for (const z of [-3.9, -7.3, -10.7]) arcade(z);
  for (let i = 0; i < 5; i++)
    box(4, 0.16 * (i + 1), 0.66, 0.2, 0.08 * (i + 1), -4.5 - i * 0.66);
  for (let i = 0; i < 28; i++)
    box(0.065, 6, 0.15, 2.74 + i * 0.077, 3, -3.22, dark);
  // Combine repeated architectural pieces into one instanced draw per family.
  const groups = new Map();
  for (const mesh of scene.children) {
    if (!mesh.geometry) continue;
    const key =
      mesh.material.uuid +
      JSON.stringify(
        mesh.geometry.parameters?.width
          ? [
              mesh.geometry.parameters.width,
              mesh.geometry.parameters.height,
              mesh.geometry.parameters.depth,
            ]
          : ["arch"],
      );
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(mesh);
  }
  for (const items of groups.values()) {
    if (items.length < 2) continue;
    const batch = new T.InstancedMesh(
      items[0].geometry,
      items[0].material,
      items.length,
    );
    items.forEach((m, i) => {
      m.updateMatrix();
      batch.setMatrixAt(i, m.matrix);
      scene.remove(m);
      if (i) m.geometry.dispose();
    });
    batch.castShadow = batch.receiveShadow = true;
    scene.add(batch);
  }
  const plinth = surface({
    color: 0xffedd3,
    roughness: 0.5,
    map,
    bumpMap: map,
    bumpScale: 0.012,
  });
  add(new T.CylinderGeometry(1.37, 1.37, 0.12, 128), dark, 0, 0.06, 0);
  add(new T.CylinderGeometry(1.44, 1.44, 0.74, 128), plinth, 0, 0.49, 0);
  add(new T.CylinderGeometry(1.445, 1.445, 0.026, 128), dark, 0, 0.87, 0);
  add(new T.CylinderGeometry(1.45, 1.45, 0.07, 128), plinth, 0, 0.917, 0);
  const copper = surface({
    color: 0xdd4813,
    metalness: 0.83,
    roughness: 0.245,
  });
  const tube = new T.TorusKnotGeometry(0.84, 0.295, 1440, 56, 2, 3);
  const pos = tube.attributes.position,
    normal = tube.attributes.normal,
    v = new T.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).addScaledVector(
      new T.Vector3().fromBufferAttribute(normal, i),
      0.009 * Math.cos((Math.floor(i / 57) * Math.PI) / 4),
    );
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  tube.computeVertexNormals();
  tube.rotateZ(0.35);
  tube.rotateY(-0.27);
  tube.computeBoundingBox();
  const subject = add(tube, copper, 0, 0.953 - tube.boundingBox.min.y, 0);
  const steel = surface({ color: 0xd7dce4, metalness: 1, roughness: 0.12 });
  add(
    new RoundedBoxGeometry(1.07, 1.26, 1.07, 3, 0.025),
    plinth,
    -2.77,
    0.63,
    -1.52,
  );
  add(new T.SphereGeometry(0.48, 96, 64), steel, -2.77, 1.74, -1.52);
  const sun = new T.DirectionalLight(0xffecd1, 4.4);
  sun.position.set(-7, 7, 6);
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {
    left: -8,
    right: 8,
    top: 8,
    bottom: -8,
    near: 0.2,
    far: 32,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.016;
  sun.shadow.bias = -0.00015;
  scene.add(sun, new T.HemisphereLight(0xe3efff, 0xffc68e, 0.29));
  scene.environmentIntensity = 0.24;
  sun.shadow.autoUpdate = false;
  sun.shadow.needsUpdate = true;
  return { scene, sun, env, subject };
}
