import * as T from "three/webgpu";
import { texture, vec2, vec3 } from "three/tsl";

// A wrapping footprint field stores time and position. Position rejects stale
// marks from other cells sharing the same texel after a long trip.
export function trail(light, time) {
  const n = 128,
    data = new Float32Array(n * n * 4);
  const map = new T.DataTexture(data, n, n, T.RGBAFormat, T.FloatType);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.needsUpdate = true;
  light.press = (x, z, t) => {
    for (let j = -3; j <= 3; j++)
      for (let i = -3; i <= 3; i++) {
        const a = Math.floor(x * 5) + i,
          b = Math.floor(z * 5) + j;
        if (Math.hypot((a + 0.5) / 5 - x, (b + 0.5) / 5 - z) > 0.58) continue;
        const k = ((a & 127) + n * (b & 127)) * 4;
        data[k] = x;
        data[k + 1] = z;
        data[k + 2] = t;
        data[k + 3] = 1;
      }
    map.needsUpdate = true;
  };
  light.push = (p) => {
    const stamp = texture(map, p.xz.mul(5 / n)).level(0);
    const delta = p.xz.sub(stamp.xy);
    const recent = time
      .sub(stamp.z)
      .div(light.recovery.add(0.075))
      .clamp()
      .oneMinus()
      .mul(stamp.w)
      .mul(time.greaterThanEqual(stamp.z).select(1, 0));
    const power = delta.length().smoothstep(0.12, 0.6).oneMinus().mul(recent);
    return vec3(delta.x.mul(2), -0.58, delta.y.mul(2)).mul(power);
  };
  const angle = light.windAngle.mul(Math.PI / 180);
  light.bearing = vec2(angle.cos(), angle.sin());
  light.breeze = (p) =>
    p.xz
      .dot(light.bearing)
      .mul(0.54)
      .sub(time.mul(2.3))
      .sin()
      .mul(light.localWind)
      .mul(0.65)
      .add(1);
}

// Fixed resident pool. Recycle only rows crossing a cell boundary.
export function streaming(scene, light, material, template) {
  const cells = new Map(),
    free = [];
  function allocate() {
    const g = new T.InstancedBufferGeometry();
    g.setIndex(template.index);
    for (const name of ["position", "gradient"])
      g.setAttribute(name, template.attributes[name]);
    for (const [name, size] of [
      ["bladeRoot", 4],
      ["bladeAge", 1],
      ["bladeShape", 4],
      ["bladeColor", 3],
    ])
      g.setAttribute(
        name,
        new T.InstancedBufferAttribute(
          new Float32Array(420 * size),
          size,
        ).setUsage(T.DynamicDrawUsage),
      );
    const m = new T.Mesh(g, material);
    m.layers.set(1);
    scene.add(m);
    return m;
  }
  let builds = 0;
  function fill(m, x, z) {
    const g = m.geometry,
      a = g.attributes;
    let seed = (Math.imul(x, 92837111) ^ Math.imul(z, 689287499) ^ 37187) >>> 0;
    const rand = () =>
      (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    let k = 0;
    for (let i = 0; i < 105; i++) {
      const u = (x + rand()) * 8,
        v = (z + rand()) * 8;
      if (v < 0 && v > -39 && Math.abs(u) < Math.min(-v * 1.02, 23)) continue;
      const y = light.floorAt(u, v);
      if (y < 0.09) continue;
      const h = 0.14 + rand() * 0.24,
        dry = rand() * 0.65 + 0.15 * Math.sin(u * 0.57 + v * 0.4);
      for (let j = 0; j < 4; j++) {
        a.bladeRoot.setXYZW(
          k,
          u + rand() * 0.13,
          y - 0.04,
          v + rand() * 0.13,
          h * (0.62 + rand() * 0.54),
        );
        a.bladeAge.setX(k, dry);
        a.bladeShape.setXYZW(
          k,
          rand() * 6.28,
          0.009 + rand() * 0.011,
          0.15 + rand() * 0.52,
          0,
        );
        a.bladeColor.setXYZ(
          k,
          0.042 + dry * 0.13,
          0.14 + dry * 0.14,
          0.025 + dry * 0.02,
        );
        k++;
      }
    }
    for (const key of ["bladeRoot", "bladeAge", "bladeShape", "bladeColor"])
      a[key].needsUpdate = true;
    m.userData.count = k;
    g.boundingSphere = new T.Sphere(
      new T.Vector3(x * 8 + 4, light.floorAt(x * 8 + 4, z * 8 + 4), z * 8 + 4),
      14,
    );
    builds++;
  }
  light.stream = (cam) => {
    const { x, y, z } = cam.position;
    const density = light.streamGrass.value * light.blades.value;
    const cx = Math.floor(x / 8),
      cz = Math.floor(z / 8);
    const on = density > 0 && y - light.floorAt(x, z) < 24;
    for (const [key, m] of cells)
      if (
        !on ||
        Math.abs(m.userData.x - cx) > 2 ||
        Math.abs(m.userData.z - cz) > 2
      ) {
        cells.delete(key);
        m.visible = false;
        free.push(m);
      }
    if (on)
      for (let i = cx - 2; i <= cx + 2; i++)
        for (let j = cz - 2; j <= cz + 2; j++) {
          const key = i + "," + j;
          let m = cells.get(key);
          if (!m) {
            m = free.pop() || allocate();
            fill(m, i, j);
            m.userData.x = i;
            m.userData.z = j;
            cells.set(key, m);
          }
          m.geometry.instanceCount = Math.floor(m.userData.count * density);
          m.visible = m.geometry.instanceCount > 0;
        }
  };
  light.pool = () => ({
    resident: cells.size,
    allocated: cells.size + free.length,
    builds,
  });
}

export function flotsam(scene, light, time, data) {
  const g = new T.BufferGeometry();
  g.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      [
        -0.065, 0, 0, 0, 0.008, -0.028, 0.075, 0, 0, 0, 0.008, 0.028, 0, 0.003,
        0,
      ],
      3,
    ),
  );
  g.setIndex([0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4]);
  const leaves = new T.InstancedMesh(
    g,
    new T.MeshBasicMaterial({ side: T.DoubleSide }),
    120,
  );
  leaves.layers.set(1);
  leaves.frustumCulled = false;
  scene.add(leaves);
  const dummy = new T.Object3D();
  const seeds = [];
  for (let i = 0; i < data.length; i += 4)
    if (data[i + 2] > 0.13 && Math.abs(data[i + 1]) > 0.03) seeds.push(i);
  const particles = Array.from({ length: 120 }, (_, i) => {
    leaves.setColorAt(i, new T.Color([0x897127, 0x61782e, 0xc9913b][i % 3]));
    return { life: 0 };
  });
  let last = 0;
  light.leaves = () => {
    const t = time.value,
      dt = Math.min(0.06, Math.max(0, t - last));
    leaves.count = Math.floor(light.driftLeaves.value * particles.length);
    leaves.visible = !!leaves.count && seeds.length > 0;
    if (!leaves.visible) return;
    for (let i = 0; i < leaves.count; i++) {
      const p = particles[i];
      let k = 4 * (Math.floor((p.x + 32) * 4) + 256 * Math.floor(-p.z * 4));
      if (t < last || p.life <= 0 || !(data[k + 2] > 0.045)) {
        k = seeds[(7919 * i + Math.floor(t / 13) * 811) % seeds.length];
        p.x = (((k / 4) % 256) + 0.5) / 4 - 32;
        p.z = -(Math.floor(k / 1024) + 0.5) / 4;
        p.life = 8 + (i % 19);
      }
      const speed = dt * light.driftRate.value;
      const angle = (light.windAngle.value * Math.PI) / 180;
      const breeze =
        light.localWind.value *
        0.09 *
        Math.sin(
          t * 2.3 - 0.54 * (Math.cos(angle) * p.x + Math.sin(angle) * p.z),
        );
      p.x += speed * (data[k] * light.flow.value + breeze * Math.cos(angle));
      p.z +=
        speed * (data[k + 1] * light.flow.value + breeze * Math.sin(angle));
      p.life -= speed;
      dummy.position.set(p.x, 0.012 + 0.004 * Math.sin(t * 2 + i), p.z);
      dummy.rotation.set(0, i + Math.sin(t + i) * 0.45, 0.08 * Math.sin(i + t));
      dummy.updateMatrix();
      leaves.setMatrixAt(i, dummy.matrix);
    }
    leaves.instanceMatrix.needsUpdate = true;
    last = t;
  };
}
