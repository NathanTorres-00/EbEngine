import * as T from "three/webgpu";
import { attribute, positionLocal, vec3 } from "three/tsl";

// Conform roots, twigs and folded leaves to the bank before displacement.
export function forestFloor(scene, near, light, shade) {
  let seed = 7829;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const layers = [];
  for (const name of ["roots", "litter"]) {
    const xyz = [],
      color = [],
      lift = [],
      indices = [];
    function strip(x, d, angle, length, width, rise, tint, count, curve) {
      const start = lift.length;
      for (let i = 0; i <= count; i++) {
        const t = i / count,
          offset = Math.sin(Math.PI * t) * curve;
        for (let j = -1; j <= 1; j++) {
          const w =
            offset +
            j *
              width *
              (name === "roots" ? 1 - 0.94 * t : Math.sin(Math.PI * t));
          const a = x + Math.cos(angle) * length * t - Math.sin(angle) * w;
          const b = d + Math.sin(angle) * length * t + Math.cos(angle) * w;
          const bump =
            (j === 0 ? rise : 0.001) *
            (name === "roots" ? (1 - t) ** 1.4 : Math.sin(Math.PI * t));
          xyz.push(a, light.surfaceY(a, b) + 0.005 + bump, -b);
          lift.push(light.liftAt(a, b));
          const factor = j === 0 ? 1.32 : j === 1 ? 0.77 : 0.52;
          color.push(...tint.map((c) => c * factor));
        }
        if (i)
          for (let k = 0; k < 2; k++) {
            const v = start + (i - 1) * 3 + k;
            indices.push(v, v + 1, v + 3, v + 1, v + 4, v + 3);
          }
      }
    }
    for (const [x, , d, h] of near) {
      if (d > 42 || h < 1.6) continue;
      if (name === "roots") {
        for (let k = 0; k < 8; k++)
          strip(
            x,
            d,
            k * 0.785 + rand() * 0.42,
            h * (0.15 + 0.22 * rand()),
            h * 0.036,
            h * 0.089,
            [0.119, 0.062, 0.025],
            10,
            (rand() - 0.5) * 0.48,
          );
      } else
        for (let i = 0; i < 190; i++) {
          const theta = rand() * 6.283,
            r = rand() ** 0.6 * h * 0.74;
          const a = x + Math.cos(theta) * r,
            b = d + Math.sin(theta) * r;
          if (light.surfaceY(a, b) < 0.06) continue;
          const twig = i % 8 === 0;
          strip(
            a,
            b,
            rand() * 6.28,
            twig ? 0.2 + rand() * 0.25 : 0.065 + rand() * 0.089,
            twig ? 0.01 : 0.032,
            0.016,
            twig
              ? [0.11, 0.06, 0.028]
              : [0.18 + rand() * 0.2, 0.08 + rand() * 0.11, 0.025],
            4,
            0.019,
          );
        }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
    geo.setAttribute("albedo", new T.Float32BufferAttribute(color, 3));
    geo.setAttribute("offsetY", new T.Float32BufferAttribute(lift, 1));
    geo.setIndex(indices);
    const mat = new T.MeshBasicNodeMaterial({ side: T.DoubleSide });
    mat.positionNode = positionLocal.add(
      vec3(0, attribute("offsetY", "float").mul(light.displacement), 0),
    );
    mat.colorNode = attribute("albedo", "vec3").mul(
      light.irradiance.add(light.direct.mul(shade).mul(0.83)).add(0.19),
    );
    const mesh = new T.Mesh(geo, mat);
    mesh.layers.set(1);
    scene.add(mesh);
    layers.push(
      () => (mesh.visible = !!light[name].value && !!light.foliage.value),
    );
  }
  light.floor = () => layers.forEach((show) => show());
}
