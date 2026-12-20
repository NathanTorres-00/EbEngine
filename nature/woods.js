import { alder } from "./grove.js";
import * as T from "three/webgpu";
import { attribute, texture, vec3, uv, positionWorld } from "three/tsl";

// A seeded set of conifers. Build their branch structure and needle sprays once,
// then reuse the lit cutouts across distant stands.
export function forest(scene, trees, anime, light) {
  let seed = 617;
  const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const atlas = document.createElement("canvas");
  atlas.width = 2048;
  atlas.height = 1024;
  const c = atlas.getContext("2d");
  for (let tree = 0; tree < 8; tree++) {
    c.save();
    c.translate((tree % 4) * 512, tree > 3 ? 512 : 0);
    if (light && tree >= 5) {
      alder(c, rng, tree);
      c.restore();
      continue;
    }
    const top = 13,
      base = 501,
      off = rng() * 26 - 13,
      reach = tree % 3 === 0 ? 202 : 150;
    const trunk = (y) => 256 + off * (1 - y / 512);
    function line(x, y, u, v, w, color) {
      c.beginPath();
      c.strokeStyle = color;
      c.lineWidth = w;
      c.moveTo(x, y);
      c.lineTo(u, v);
      c.stroke();
    }
    line(256, base, trunk(top), top, 5, "#352a25");
    line(255, base, trunk(215), 215, 10, "#392f25");
    line(250, base, trunk(235) - 3, 235, 2, "#8d7553");
    const low = tree % 3 === 0 ? 435 : 455 - rng() * 85;
    for (let k = 0; k < 128; k++) {
      const angle = k * 2.4 + rng() * 0.54;
      const y = low - ((low - top) * k) / 128 + rng() * 8;
      const len =
        (0.55 + 0.45 * rng()) * (0.042 + Math.pow(y / low, 0.8)) * reach;
      const dx = Math.cos(angle) * len;
      const tilt = (tree % 3 === 0 ? 0.24 : 0.35) * len;
      const shadow = Math.sin(angle) * 0.14 - Math.cos(angle) * 0.21;
      const branch = trunk(y);
      const above = 1 - y / low;
      const pen = 0.6 + len * 0.022;
      line(branch, y, branch + dx, y + tilt * 0.77, pen, "#23332c");
      for (let j = 0; j < 21; j++) {
        const t = j / 21;
        const x = branch + t * dx,
          h = y + tilt * (t + 0.19 * Math.sin(t * Math.PI));
        const l = (0.4 + rng() * 0.6) * (1 - t * 0.34) * (0.21 * len + 3);
        const a = rng() * 5.5;
        const ex = x + Math.cos(a) * l,
          ey = h + Math.sin(a) * l * 0.71 + rng() * 9 - 3;
        const light = Math.max(
          0,
          Math.min(1, 0.04 + shadow + 0.26 * above + 0.35 * t + 0.23 * rng()),
        );
        const leaf = (lum) =>
          "rgb(" +
          [18 + lum * 83, 36 + lum * 98, 34 + lum * 37]
            .map(Math.round)
            .join(",") +
          ")";
        line(x, h, ex, ey, 2.3, leaf(light * 0.6));
        c.fillStyle = leaf(light);
        for (let m = 0; m < 19; m++) {
          const p = rng(),
            mx = x + (ex - x) * p,
            my = h + (ey - h) * p;
          c.beginPath();
          c.moveTo(mx - 2, my + 3);
          c.lineTo(mx + 2, my + 3);
          c.lineTo(mx + rng() * 13 - 6, my - 4 - rng() * 7);
          c.fill();
        }
      }
    }
    c.restore();
  }
  const map = new T.CanvasTexture(atlas);
  map.anisotropy = 4;
  const geom = new T.PlaneGeometry(1, 1);
  const mat = new T.MeshBasicNodeMaterial({
    alphaTest: 0.41,
    side: T.DoubleSide,
  });
  const mesh = new T.InstancedMesh(geom, mat, trees.length);
  const matrix = new T.Object3D(),
    info = [];
  const shadows = document.createElement("canvas");
  shadows.width = 2048;
  shadows.height = 2048;
  const ctx = shadows.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, 2048, 2048);
  ctx.scale(2048 / 220, 2048 / 220);
  trees.forEach(([x, y, d, h], i) => {
    const broad = !!trees[i][4];
    matrix.position.set(x, y + h * 0.475, -d);
    matrix.scale.set(
      h * (broad ? 1.21 : light ? 0.55 + rng() * 0.26 : 0.59 + rng() * 0.34),
      h,
      1,
    );
    matrix.rotation.y = Math.atan2(-x, d);
    matrix.updateMatrix();
    mesh.setMatrixAt(i, matrix.matrix);
    const variant = light
      ? broad
        ? 5 + Math.floor(rng() * 3)
        : Math.floor(rng() * 5)
      : Math.floor(rng() * 8);
    info.push((variant % 4) * 0.25, variant > 3 ? 0 : 0.5, 0.7 + 0.59 * rng());
    ctx.save();
    ctx.translate(110 + x, d);
    if (light) {
      ctx.rotate(-1.18);
      ctx.fillStyle = "rgba(0,0,0,.64)";
      ctx.beginPath();
      ctx.ellipse(h * 0.08, 0, h * 0.33, h * 0.19, 0, 0, 6.284);
      ctx.fill();
      ctx.rotate(Math.PI / 2);
      ctx.globalAlpha = 0.93;
      ctx.drawImage(
        atlas,
        (variant % 4) * 512,
        variant >= 4 ? 512 : 0,
        512,
        512,
        -matrix.scale.x / 2,
        -h * 2.27,
        matrix.scale.x,
        h * 2.27,
      );
      ctx.restore();
      return;
    }
    ctx.rotate(0.22);
    for (let n = 0; n < 7; n++) {
      ctx.fillStyle = "rgba(0,0,0,.32)";
      ctx.beginPath();
      ctx.ellipse(
        h * (0.085 + 0.122 * n),
        0,
        h * 0.16,
        h * (0.18 - 0.017 * n),
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    ctx.restore();
  });
  geom.setAttribute(
    "species",
    new T.InstancedBufferAttribute(new Float32Array(info), 3),
  );
  const type = attribute("species", "vec3");
  const leaf = texture(map, uv().mul(new T.Vector2(0.25, 0.5)).add(type.xy));
  mat.opacityNode = leaf.a;
  const color = leaf.rgb.mul(type.z);
  const ink = color
    .mul(6)
    .floor()
    .div(6)
    .add(vec3(0.025, 0.114, 0.104))
    .mul(vec3(0.69, 1.04, 1.03));
  mat.colorNode = color.mul(anime.oneMinus()).add(ink.mul(anime)).pow(2.2);
  if (light) {
    mat.alphaTest = 0.29;
    mat.alphaToCoverage = true;
    const sun = light.direct.mul(0.87).add(0.16);
    mat.colorNode = color
      .mul(vec3(0.81, 0.9, 0.97))
      .pow(2.28)
      .mul(sun.add(light.irradiance));
  }
  scene.add(mesh);
  const shade = new T.CanvasTexture(shadows);
  const dim = texture(
    shade,
    positionWorld.xz.div(220).add(new T.Vector2(0.5, 1)),
  ).r;
  if (light)
    return {
      shade: dim.oneMinus().mul(light.canopy).oneMinus().max(0.03),
      cards: mesh,
    };
  return dim.mul(0.68).add(0.32);
}
