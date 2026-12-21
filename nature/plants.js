import * as T from "three/webgpu";
import { attribute, positionLocal, normalWorldGeometry, vec3 } from "three/tsl";

// Seed each population independently. A density change only changes the draw
// range, so plants keep their locations and sway phases while the slider moves.
export function flora(
  scene,
  ground,
  bank,
  noise,
  light,
  shade,
  time,
  wind,
  trees = [],
  stones = [],
) {
  const variants = new Map();
  const obstacles = stones.filter(([x, y, z, r]) => r > 0.1 && y > -0.2);

  function build(habitat) {
    const populations = [];
    const { sin, cos, PI } = Math;
    const green = [0.056, 0.194, 0.035],
      stem = [0.112, 0.21, 0.029];
    for (const [kind, count, seed0] of [
      ["lupines", 410, 51],
      ["daisies", 670, 102],
      ["ferns", 156, 207],
      ["reeds", 325, 409],
    ]) {
      let seed = seed0;
      const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const pos = [],
        pigment = [],
        sway = [],
        ids = [],
        ends = [0];
      let y0 = 0,
        lift = 0;
      const roots = [];
      function vertex(x, y, z, col, bright) {
        pos.push(x, y, z);
        roots.push(lift);
        pigment.push(...col.map((v) => v * bright));
        sway.push(Math.max(0, y - y0) ** 1.55);
      }
      function stemUp(x, y, z, h, w, col) {
        const i = sway.length;
        for (let j = 0; j < 4; j++) {
          const a = j * PI * 0.5;
          vertex(x + w * cos(a), y, z + w * sin(a), col, 0.44);
          vertex(x + w * 0.65 * cos(a), y + h, z + w * 0.65 * sin(a), col, 1);
          const k = i + j * 2,
            l = i + ((j + 1) % 4) * 2;
          ids.push(k, l, k + 1, k + 1, l, l + 1);
        }
      }
      function petal(x, y, z, a, len, rise, w, col, b = 1) {
        const i = sway.length;
        const u = cos(a),
          v = sin(a);
        vertex(x, y, z, col, b * 0.53);
        vertex(
          x + u * len * 0.58 - v * w,
          y + rise * 0.61 + w * 0.29,
          z + v * len * 0.58 + u * w,
          col,
          b,
        );
        vertex(
          x + u * len * 0.51,
          y + rise * 0.58,
          z + v * len * 0.51,
          col,
          b * 0.86,
        );
        vertex(
          x + u * len * 0.58 + v * w,
          y + rise * 0.61 + w * 0.29,
          z + v * len * 0.58 - u * w,
          col,
          b * 1.16,
        );
        vertex(x + u * len, y + rise, z + v * len, col, b * 1.12);
        ids.push(
          i,
          i + 1,
          i + 2,
          i,
          i + 2,
          i + 3,
          i + 1,
          i + 4,
          i + 2,
          i + 2,
          i + 4,
          i + 3,
        );
      }
      for (let k = 0; k < count; k++) {
        let x, d, y;
        for (let j = 0; j < 80; j++) {
          if (kind === "reeds") {
            d = 13 + rand() * 30;
            x = (rand() - 0.5) * 33;
            if (Math.abs(bank(x, d)) > 1.52) continue;
          } else if (kind === "ferns") {
            d = 17 + rand() * 14;
            x = (rand() < 0.68 ? -10 : 14) + (rand() - 0.5) * 9;
          } else if (rand() < 0.107) {
            d = 1.94 + rand() * 2.37;
            x = (rand() - 0.57) * 4.65;
          } else {
            d = 13 + rand() * 34;
            x = (rand() - 0.5) * d * 1.51;
            if (noise(x * 0.49 + seed0, d * 0.46) < 0.58) continue;
          }
          const h = ground(x, d);
          if (kind === "reeds" ? h > -0.06 && h < 0.22 : h > 0.205) {
            if (habitat) {
              const slope =
                Math.hypot(ground(x + 0.27, d) - h, ground(x, d + 0.27) - h) /
                0.27;
              if (slope > 0.78) continue;
              const shade = trees.some(
                ([tx, , td, size]) =>
                  (x - tx) ** 2 + (d - td) ** 2 < (size * 0.59) ** 2,
              );
              const damp = Math.exp(-Math.abs(bank(x, d)) * 0.62);
              const patch = noise(x * 1.25 + seed0, d * 1.25);
              if (kind === "ferns" && !shade && damp < 0.32) continue;
              if (
                kind === "reeds" &&
                (patch < 0.46 ||
                  h > 0.13 ||
                  obstacles.some(
                    ([cx, , cz, r]) =>
                      (x - cx) ** 2 + (d + cz) ** 2 < (r + 0.055) ** 2,
                  ))
              )
                continue;
              if (kind === "lupines" && (shade || damp > 0.58 || patch < 0.54))
                continue;
              if (kind === "daisies" && (shade || patch < 0.44 || slope > 0.49))
                continue;
            }
            y = h - 0.025;
            break;
          }
        }
        if (y === undefined) continue;
        y0 = y;
        lift = light.liftAt?.(x, d) ?? 0;
        const a = rand() * 6.28;
        if (kind === "ferns") {
          for (let i = 0; i < 7; i++) {
            const t = a + i * 2.4,
              L = 0.29 + rand() * 0.36,
              r = 0.17 + rand() * 0.22;
            for (let j = 1; j <= 10; j++) {
              const f = j / 10,
                h = r * (2.65 * f - 2 * f * f);
              for (const sign of [-1, 1])
                petal(
                  x + cos(t) * L * f,
                  y + h,
                  zAt(d, t, L * f),
                  t + sign * 1.14,
                  L * (0.28 - 0.21 * f),
                  0.046,
                  0.019,
                  green,
                  0.61 + f * 0.58,
                );
            }
            petal(x, y, -d, t, L * 0.5, r * 0.81, 0.014, green);
            petal(
              x + cos(t) * L * 0.5,
              y + r * 0.81,
              zAt(d, t, L * 0.5),
              t,
              L * 0.5,
              -r * 0.16,
              0.012,
              green,
            );
          }
        } else if (kind === "reeds") {
          const h = 0.51 + rand() * 0.55;
          for (let j = 0; j < 11; j++)
            petal(
              x,
              y,
              -d,
              a + 2.4 * j,
              0.04 + rand() * 0.29,
              h * (0.36 + 0.59 * rand()),
              0.013,
              green,
            );
          if (rand() < 0.55) {
            stemUp(x, y, -d, h, 0.006, stem);
            stemUp(x, y + h * 0.77, -d, h * 0.21, 0.017, [0.196, 0.061, 0.018]);
          }
        } else {
          const lupine = kind === "lupines",
            h =
              (0.48 + rand() * 0.58) *
              (lupine ? 0.74 : 0.51) *
              (d < 6 ? 0.81 : 1);
          stemUp(x, y, -d, h, 0.004, stem);
          for (let j = 0; j < 9; j++)
            petal(
              x,
              y + 0.045 + j * 0.012,
              -d,
              a + 2.4 * j,
              0.055 + rand() * 0.115,
              rand() * 0.16,
              0.021,
              green,
            );
          if (lupine) {
            const col =
              rand() < 0.4 ? [0.25, 0.108, 0.32] : [0.113, 0.139, 0.45];
            for (let j = 0; j < 42; j++) {
              const f = j / 42;
              petal(
                x,
                y + h * (0.63 + 0.37 * f),
                -d,
                a + j * 2.4,
                0.045 - 0.027 * f,
                0.022,
                0.016,
                col,
                0.73 + f * 0.85,
              );
            }
          } else {
            const r = 0.026 + rand() * 0.014;
            for (let j = 0; j < 12; j++) {
              const angle = a + (j * PI) / 6,
                end = r * (0.94 + 0.1 * sin(j * 16 + a)),
                tip = 0.005 + sin(angle) * 0.014;
              const col = [1, 0.96, 0.82];
              petal(x, y + h, -d, angle, end, tip, 0.007, col);
              petal(
                x + cos(angle) * end * 0.4,
                y + h + tip * 0.4,
                -d + sin(angle) * end * 0.4,
                angle,
                end * 0.64,
                tip * 0.58,
                0.006,
                col,
              );
            }
            stemUp(x, y + h, -d, 0.012, 0.017, [1, 0.53, 0.016]);
          }
        }
        ends.push(ids.length);
      }
      const geometry = new T.BufferGeometry();
      for (const [key, data, size] of [
        ["position", pos, 3],
        ["tone", pigment, 3],
        ["flex", sway, 1],
        ["rootLift", roots, 1],
      ])
        geometry.setAttribute(key, new T.Float32BufferAttribute(data, size));
      geometry.setIndex(ids);
      geometry.computeVertexNormals();
      const mat = new T.MeshBasicNodeMaterial({ side: T.DoubleSide });
      const drift = positionLocal.x
        .mul(1.6)
        .add(positionLocal.z.mul(2.8))
        .add(time.mul(1.4))
        .sin()
        .mul(0.105)
        .mul(wind)
        .mul(light.breeze?.(positionLocal) ?? 1)
        .mul(attribute("flex", "float"));
      mat.positionNode = positionLocal.add(
        vec3(
          drift,
          attribute("rootLift", "float").mul(light.displacement ?? 0),
          drift.mul(0.29),
        ),
      );
      if (light.push)
        mat.positionNode = mat.positionNode.add(
          light
            .push(positionLocal)
            .mul(light.plantPress)
            .mul(attribute("flex", "float")),
        );
      const lit = normalWorldGeometry
        .dot(light.direction ?? vec3(-0.347, 0.403, -0.847))
        .abs()
        .mul(0.66)
        .add(0.38);
      mat.colorNode = attribute("tone", "vec3").mul(
        vec3(0.26, 0.34, 0.48)
          .mul(light.openness)
          .add(light.irradiance)
          .add(vec3(1.42, 1.17, 0.83).mul(light.direct).mul(lit).mul(shade)),
      );
      const mesh = new T.Mesh(geometry, mat);
      mesh.name = kind;
      if (kind !== "reeds") mesh.layers.set(1);
      scene.add(mesh);
      populations.push({ kind, mesh, ends });
    }
    return populations;
  }
  light.showPlants = (density) => {
    const habitat = !!light.habitat?.value;
    if (!variants.has(habitat)) variants.set(habitat, build(habitat));
    for (const [mode, populations] of variants)
      for (const { kind, mesh, ends } of populations) {
        const n = Math.round((ends.length - 1) * density * light[kind].value);
        mesh.visible = mode === habitat && n > 0;
        mesh.geometry.setDrawRange(0, ends[n]);
      }
  };
}
function zAt(d, a, r) {
  return -d + Math.sin(a) * r;
}
