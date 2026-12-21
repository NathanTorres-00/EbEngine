import * as T from "three/webgpu";
// Complete the original fan of terrain with two wings and a rear valley.
// Reuse its boundary vertices. The extended mesh and foot solver share
// triangle interpolation, including the diagonal of each trapezoid.
export function highlands(scene, pos, stride, light, ground, noise, material) {
  if (pos.count % stride) throw new Error("Expected complete terrain rows");
  const depth = Array.from(
    { length: pos.count / stride },
    (_, i) => -pos.getZ(i * stride),
  );
  if (depth.some((d, i) => i > 0 && d <= depth[i - 1]))
    throw new Error("Terrain rows must be ordered");
  const widths = depth.map((_, i) => -pos.getX(i * stride));
  const heights = [];
  const floor = (x, d) => {
    const h = ground(x, Math.max(-4, d));
    if (d >= -4) return h;
    const s = Math.min(1, (-4 - d) / 65);
    const ridge = noise(x * 0.005 + 14, d * 0.006);
    const wall = Math.max(0, -d - 860, Math.abs(x) - 595);
    return (
      h * (1 - s) +
      s *
        (3 +
          18 * noise(x * 0.01, d * 0.009) +
          6 * noise(x * 0.031, d * 0.025) +
          0.000075 * x * x +
          27 * ridge ** 3 +
          wall * (0.13 + ridge * 0.53))
    );
  };
  function strip(ds, edges, cols) {
    const p = [],
      idx = [],
      rows = [];
    for (let j = 0; j < ds.length; j++) {
      const [a, b] = edges(j),
        d = ds[j],
        row = [];
      for (let i = 0; i <= cols; i++) {
        const x = a + ((b - a) * i) / cols,
          k = p.length / 3;
        const y = floor(x, d);
        row.push(y);
        p.push(x, y, -d);
        if (i && j)
          idx.push(k - cols - 2, k - cols - 1, k, k - cols - 2, k, k - 1);
      }
      rows.push(row);
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const mesh = new T.Mesh(g, material);
    scene.add(mesh);
    heights.push((x, d) => {
      if (d < ds[0] || d > ds.at(-1)) return;
      let j = 0,
        r = ds.length - 1;
      while (r - j > 1) {
        const m = (j + r) >> 1;
        if (ds[m] <= d) j = m;
        else r = m;
      }
      const t = (d - ds[j]) / (ds[r] - ds[j]);
      const [a, b] = edges(j),
        [c, e] = edges(r);
      const start = a * (1 - t) + c * t,
        w = (b - a) / cols,
        v = (e - c) / cols,
        step = w * (1 - t) + v * t;
      const u = (x - start) / step;
      if (u < 0 || u > cols) return;
      const i = Math.min(cols - 1, Math.floor(u)),
        q = (u - i) * step;
      const h = rows[j],
        l = rows[r];
      return (
        h[i] * (1 - t) +
        l[i] * t +
        Math.min(q / v, t) * (l[i + 1] - l[i]) +
        Math.max(0, (q - t * v) / w) * (h[i + 1] - h[i])
      );
    });
  }
  const back = Array.from(
    { length: 221 },
    (_, i) => -4 - 1100 * ((220 - i) / 220) ** 1.35,
  );
  for (const sign of [-1, 1]) {
    const edge = (w) => (sign < 0 ? [-1050, -w] : [w, 1050]);
    strip(depth, (j) => edge(widths[j]), 180);
    strip(back, () => edge(19), 180);
  }
  strip(back, () => [-19, 19], 24);
  light.floorAt = (x, z) => {
    const d = -z;
    if (d >= -4 && Math.abs(x) < Math.max(19, d * 1.75 + 9))
      return (
        light.surfaceY(x, d) + light.displacement.value * light.liftAt(x, d)
      );
    for (const sample of heights) {
      const y = sample(x, d);
      if (y !== undefined) return y;
    }
    return floor(x, d);
  };
}

// Reuse the baked tree atlas in crossed pairs. Draw clusters in spatial
// batches so the original camera doesn't submit the forest behind it.
export function uplandForest(scene, light, cards, noise) {
  let seed = 582781;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const bins = new Map();
  for (let i = 0; i < 46000; i++) {
    const x = random() * 1460 - 730,
      z = random() * 1140 - 190;
    if (z < 6 && Math.abs(x) < Math.max(22, -z * 1.75 + 12)) continue;
    const f =
      noise(x * 0.017, z * 0.016) * 0.63 + noise(x * 0.04, z * 0.04) * 0.37;
    if (f < 0.55 || Math.hypot(x, z) < 32) continue;
    const key = Math.floor(x / 190) + 20 * Math.floor(z / 190);
    if (!bins.has(key)) bins.set(key, []);
    const h = 2.1 + random() ** 1.6 * 8.3;
    bins.get(key).push([x, light.floorAt(x, z) + h * 0.41, z, h, random() * 3]);
  }
  const meshes = [],
    dummy = new T.Object3D();
  for (const group of bins.values()) {
    const g = new T.PlaneGeometry(1, 1),
      info = [];
    const mesh = new T.InstancedMesh(g, cards.material, group.length * 2);
    group.forEach(([x, y, z, h, a], i) => {
      const choice = Math.floor(random() * 5),
        tone = 0.64 + 0.44 * random();
      dummy.position.set(x, y, z);
      dummy.scale.set(h * 0.57, h, 1);
      for (let j = 0; j < 2; j++) {
        dummy.rotation.y = a + j * Math.PI * 0.5;
        dummy.updateMatrix();
        mesh.setMatrixAt(2 * i + j, dummy.matrix);
        info.push((choice % 4) * 0.25, choice < 4 ? 0.5 : 0, tone);
      }
    });
    g.setAttribute(
      "species",
      new T.InstancedBufferAttribute(new Float32Array(info), 3),
    );
    mesh.computeBoundingSphere();
    meshes.push(mesh);
    scene.add(mesh);
  }
  light.uplands = (cam) => {
    for (const m of meshes) {
      m.count =
        Math.floor((light.farTrees.value * m.instanceMatrix.count) / 2) * 2;
      m.visible =
        !!m.count &&
        !!light.foliage.value &&
        m.boundingSphere.distanceToPoint(cam.position) < 570;
    }
  };
}
