import { specimenTrees } from "./field.js";
import { broadleaf } from "./branching.js";
import { surfaceMap } from "./materials.js";
import surfaceSource from "./surface.wgsl?raw";
import barkSource from "./bark.wgsl?raw";
import { texture, cameraPosition, wgslFn } from "three/tsl";
import * as T from "three/webgpu";
import { attribute, normalWorldGeometry, positionLocal, vec3 } from "three/tsl";

// One indexed batch for tapered branches and one for folded, two-sided leaves.
// The crown is generated once in world space, including for the mirrored view.
export function growTrees(scene, trees, light, time, wind, cards) {
  const variants = new Map();
  const total = cards.count;
  const hero = trees.filter(([x, y, d, h, broad]) => broad && h >= 5 && d < 31);
  const scanned = specimenTrees(scene, hero, light, time, wind);
  light.showTrees = (on) => {
    cards.count = total - (on ? trees.length : 0);
    const natural = !!light.branching.value;
    scanned.visible = on && !!light.specimens.value;
    const variant = Number(natural) + 2 * Number(scanned.visible);
    if (on && !variants.has(variant)) {
      const group = new T.Group();
      build(group, natural, scanned.visible);
      scene.add(group);
      variants.set(variant, group);
    }
    for (const [key, g] of variants) g.visible = on && key === variant;
  };
  function build(scene, natural, omit) {
    const axes = [],
      rings = [],
      limbs = [],
      faces = [],
      leaves = [],
      tones = [],
      indices = [];
    let seed = 94837;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const V = T.Vector3;
    function wood(a, b, r, t) {
      const axis = b.clone().sub(a).normalize();
      const side = axis
        .clone()
        .cross(new V(0, 0, 1))
        .normalize();
      const up = axis.clone().cross(side);
      const start = limbs.length / 3;
      const sides = r > 0.055 ? 16 : 5;
      const length = a.distanceTo(b);
      const wraps = Math.max(1, Math.round((r * 6.28) / 0.58));
      for (let i = 0; i <= sides; i++) {
        const angle = (i * Math.PI * 2) / sides;
        const u = (i * wraps) / sides;
        rings.push(u, a.y / 0.93, u, (a.y + length) / 0.93);
        axes.push(...axis.toArray(), ...axis.toArray());
        const n = side
          .clone()
          .multiplyScalar(Math.cos(angle))
          .addScaledVector(up, Math.sin(angle));
        limbs.push(
          ...a.clone().addScaledVector(n, r).toArray(),
          ...b.clone().addScaledVector(n, t).toArray(),
        );
        if (i === sides) break;
        const j = start + 2 * i,
          k = j + 2;
        faces.push(j, k, j + 1, j + 1, k, k + 1);
      }
    }
    const leafOffsets = [];
    function spray(p, r, count, color, shade, needle = false) {
      for (let i = 0; i < count; i++) {
        const phi = rand() * 6.283,
          rad = Math.sqrt(rand()),
          dx = Math.cos(phi) * rad,
          dz = Math.sin(phi) * rad,
          dy = (rand() - 0.4) * 0.98;
        const c = p.clone().add(new V(dx, dy, dz).multiplyScalar(r));
        const angle = phi + rand() * 1.6 - 0.8;
        const oval = natural && !needle && p.z > -34;
        const len = r * (0.18 + rand() * 0.26) * (oval ? 0.69 : 1);
        const along = new V(
          Math.cos(angle),
          rand() * 1.4 - (needle ? 0.15 : 0.85),
          Math.sin(angle),
        ).multiplyScalar(len);
        const side = new V(
          -Math.sin(angle),
          rand() - 0.5,
          Math.cos(angle),
        ).multiplyScalar(len * (needle ? 0.28 : 0.48));
        const level =
          shade *
          (0.65 + 0.6 * rand()) *
          Math.max(0.24, 0.93 + dy * 0.54 - dz * 0.38 - dx * 0.18);
        const start = leaves.length / 3;
        leafOffsets.push(leaves.length);
        for (const [l, w] of oval
          ? [
              [-1, 0],
              [-0.44, -0.85],
              [0.27, -0.91],
              [1, 0],
              [0.27, 0.91],
              [-0.44, 0.85],
            ]
          : [
              [-1, 0],
              [0, -1],
              [1, 0],
              [0, 1],
            ]) {
          const v = c
            .clone()
            .addScaledVector(along, l)
            .addScaledVector(side, w);
          leaves.push(v.x, v.y + Math.abs(w) * len * 0.26, v.z);
          tones.push(
            color[0] * level * 0.89,
            color[1] * level * 0.91,
            color[2] * level,
          );
        }
        if (oval)
          indices.push(
            start,
            start + 1,
            start + 5,
            start + 5,
            start + 1,
            start + 2,
            start + 5,
            start + 2,
            start + 4,
            start + 4,
            start + 2,
            start + 3,
          );
        else
          indices.push(
            start,
            start + 1,
            start + 2,
            start,
            start + 2,
            start + 3,
          );
      }
    }
    for (const [x, y, d, h, broad] of trees) {
      if (omit && broad && h >= 5 && d < 31) continue;
      const base = new V(x, y - 0.05, -d);
      const detail = d < 34 && h > 2.4;
      const autumn = rand();
      const tint = [
        0.079 + 0.152 * autumn,
        0.205 + rand() * 0.095,
        0.019 + 0.018 * autumn,
      ];
      if (broad && natural) {
        broadleaf(base, h, tint, detail, rand, spray, {
          limbs,
          axes,
          rings,
          faces,
        });
      } else if (broad) {
        function branch(p, a, len, r, depth, spread) {
          const q = p
            .clone()
            .add(
              new V(
                Math.cos(a) * spread,
                1.085 - spread * 0.56,
                Math.sin(a) * spread,
              ).multiplyScalar(len),
            );
          const mid = p
            .clone()
            .lerp(q, 0.52)
            .add(
              new V(
                (rand() - 0.5) * len * 0.19,
                0,
                (rand() - 0.5) * len * 0.19,
              ),
            );
          wood(p, mid, r, r * 0.83);
          wood(mid, q, r * 0.84, r * 0.54);
          if (depth === 0) {
            const shade = Math.max(
              0.19,
              (0.87 * (q.y - y)) / h - (0.48 * (q.z + d)) / h,
            );
            spray(
              q,
              h * (0.079 + rand() * 0.059),
              detail ? 110 : 48,
              tint,
              shade,
            );
          } else {
            for (let i = 0; i < 3; i++) {
              branch(
                q,
                a + (i - 1) * 1.43 + rand() * 0.9 - 0.45,
                len * (0.64 + 0.21 * rand()),
                r * 0.56,
                depth - 1,
                0.23 + rand() * 1.04,
              );
            }
          }
        }
        const fork = base.clone().add(new V(h * 0.024, h * 0.31, 0));
        wood(base, fork, h * 0.029, h * 0.018);
        for (let k = 0; k < 6; k++)
          branch(
            fork,
            k * 2.4,
            h * (0.232 + 0.155 * rand()),
            h * 0.013,
            detail ? 3 : 2,
            k === 0 ? 0.09 : 0.38 + rand() * 0.67,
          );
      } else {
        wood(base, base.clone().add(new V(0, h, 0)), 0.023 * h, 0.002 * h);
        for (let i = 0; i < 52; i++) {
          const t = i / 52,
            a = i * 2.4,
            len = (1 - t * 0.91) * (0.08 + rand() * 0.103) * h;
          const p = base.clone().add(new V(0, h * (0.16 + 0.83 * t), 0));
          const q = p
            .clone()
            .add(new V(Math.cos(a), -0.17, Math.sin(a)).multiplyScalar(len));
          wood(p, q, 0.007 * h, 0.001 * h);
          spray(
            q.lerp(p, 0.27),
            0.54 * len + 0.018 * h,
            19,
            [0.044, 0.121, 0.046],
            0.55 + t * 0.62,
            true,
          );
        }
      }
    }
    function batch(p, id, mat, colors) {
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
      if (colors)
        g.setAttribute("leafColor", new T.Float32BufferAttribute(colors, 3));
      g.setIndex(id);
      g.computeVertexNormals();
      const mesh = new T.Mesh(g, mat);
      scene.add(mesh);
      return mesh;
    }
    // Cache a sunward depth estimate per leaf to break up dense crowns.
    const canopyDepth = new Map();
    const key = (x, y, z) =>
      Math.round((x + 0.86 * y) * 6) * 65536 + Math.round((z + 2.1 * y) * 6);
    for (const i of leafOffsets) {
      const k = key(leaves[i], leaves[i + 1], leaves[i + 2]);
      canopyDepth.set(
        k,
        Math.max(canopyDepth.get(k) ?? -Infinity, leaves[i + 1]),
      );
    }
    for (const [index, i] of leafOffsets.entries()) {
      const k = key(leaves[i], leaves[i + 1], leaves[i + 2]);
      const shade =
        0.4 + 0.6 * Math.exp(-3 * (canopyDepth.get(k) - leaves[i + 1]));
      for (let j = i; j < (leafOffsets[index + 1] ?? leaves.length); j++)
        tones[j] *= shade;
    }
    const bark = new T.MeshBasicNodeMaterial({ side: T.DoubleSide });
    const sun = normalWorldGeometry.dot(
      light.direction ?? vec3(-0.347, 0.403, -0.847),
    );
    const grain = positionLocal.x
      .mul(128)
      .add(positionLocal.z.mul(79))
      .add(positionLocal.y.mul(6).sin())
      .sin()
      .mul(0.21)
      .add(0.94);
    bark.colorNode = vec3(0.154, 0.096, 0.052)
      .mul(grain)
      .mul(
        sun
          .max(0)
          .mul(light.direct)
          .add(vec3(0.19, 0.24, 0.33).mul(light.openness))
          .add(light.irradiance),
      );
    const map = surfaceMap(true),
      coords = attribute("grainUV", "vec2");
    bark.colorNode = wgslFn(barkSource + surfaceSource)(
      positionLocal,
      cameraPosition,
      normalWorldGeometry,
      attribute("axis", "vec3"),
      texture(map, coords),
      texture(map, coords.mul(0.36)),
      light.bark,
      light.direct,
      light.irradiance,
      light.openness,
      bark.colorNode,
      ...light.maps.wood(coords),
      light.willow,
      light.direction,
      light.patina,
    );
    const foliage = new T.MeshBasicNodeMaterial({ side: T.DoubleSide });
    const sway = positionLocal.x
      .mul(3.4)
      .add(positionLocal.z.mul(2))
      .add(time.mul(2.6))
      .sin()
      .mul(0.014)
      .mul(wind)
      .mul(light.breeze(positionLocal));
    foliage.positionNode = positionLocal.add(vec3(sway, sway.mul(0.35), 0));
    const sky = vec3(0.28, 0.38, 0.52).mul(light.openness);
    const backlight = sun
      .negate()
      .max(0)
      .mul(light.transmission)
      .mul(vec3(2.75, 2.11, 0.86));
    const diffuse = vec3(1.75, 1.53, 1.25).mul(sun.max(0).add(0.21));
    // Thin-leaf diffusion with a thicker midrib and a forward scattering lobe.
    const opticalDepth = attribute("leafDepth", "float").div(
      sun.abs().mul(0.7).add(0.3),
    );
    const transmittance = vec3(-1.65, -0.59, -2.4).mul(opticalDepth).exp();
    const towardSun = positionLocal
      .sub(cameraPosition)
      .normalize()
      .dot(light.direction ?? vec3(-0.347, 0.403, -0.847))
      .max(0);
    const scatter = transmittance
      .mul(towardSun.pow(6).mul(3.1).add(0.48))
      .mul(sun.negate().add(0.36).max(0))
      .mul(light.subsurface);
    foliage.colorNode = attribute("leafColor", "vec3").mul(
      sky
        .add(light.irradiance.mul(1.65))
        .add(backlight.add(diffuse).add(scatter).mul(light.direct)),
    );
    const trunk = batch(limbs, faces, bark),
      crown = batch(leaves, indices, foliage, tones);
    light.castLeaves(crown, scene);
    const depth = new Float32Array(leaves.length / 3);
    for (const [i, offset] of leafOffsets.entries()) {
      const end = (leafOffsets[i + 1] ?? leaves.length) / 3,
        start = offset / 3;
      const thickness = 0.58 + 0.28 * Math.sin(i * 43.6);
      for (let j = start; j < end; j++)
        depth[j] =
          thickness * (j === start || j === (start + end) / 2 ? 1.55 : 0.55);
    }
    crown.geometry.setAttribute("leafDepth", new T.BufferAttribute(depth, 1));
    trunk.geometry.setAttribute(
      "grainUV",
      new T.Float32BufferAttribute(rings, 2),
    );
    trunk.geometry.setAttribute("axis", new T.Float32BufferAttribute(axes, 3));
  }
}
