import { erode } from "./erosion.js";
import { naturalValley } from "./natural.js";
import { forest } from "./woods.js";
import * as T from "three/webgpu";
import {
  attribute,
  positionLocal,
  positionWorld,
  normalWorldGeometry,
  wgslFn,
  uniform,
  vec3,
  vec2,
  texture,
  screenUV,
  uv,
  textureSize,
} from "three/tsl";
const { sin, cos, abs, pow, max, min, exp, floor, sqrt, PI } = Math;
const sat = (x) => min(1, max(0, x));
const blend = (a, b, t) => a + (b - a) * t;
const mix = (a, b, t) => a.map((x, i) => blend(x, b[i], sat(t)));
const mul = (a, k) => a.map((x) => x * k);
const ease = (t) => t * t * (3 - 2 * t);
const smooth = (a, b, v) => ease(sat((v - a) / (b - a)));
const hash = (i, j) => {
  let k = Math.imul(i, 11743) ^ Math.imul(j, 3755287);
  k = Math.imul(k ^ (k >>> 16), 0x45d9f3b);
  return ((k ^ (k >>> 16)) >>> 0) / 4294967296;
};
function noise(x, z) {
  const i = floor(x),
    j = floor(z),
    u = ease(x - i),
    v = ease(z - j);
  return blend(
    blend(hash(i, j), hash(i + 1, j), u),
    blend(hash(i, j + 1), hash(i + 1, j + 1), u),
    v,
  );
}
function fbm(x, z) {
  let f = 0,
    w = 0.5;
  for (let i = 0; i < 6; i++) {
    f += noise(x, z) * w;
    w *= 0.54;
    const u = x;
    x = 1.77 * x - z + 43;
    z = u + 1.77 * z + 27;
  }
  return f;
}
function stream(d) {
  return (
    0.6 + min(20, d * 0.29) * sin(d * 0.085 - 1.08) + 2.7 * cos(0.138 * d + 1.3)
  );
}
function bank(x, d) {
  return (
    abs(x - stream(d)) -
    (4.8 +
      0.041 * d +
      1.7 * sin(d * 0.125) +
      0.78 * (noise(x * 0.41, d * 0.5) - 0.5))
  );
}
function landHeight(x, d) {
  const edge = bank(x, d);
  const near =
    (1 - smooth(1, 13, d)) *
    (3.75 +
      0.84 * sat(-x * 0.68) +
      0.66 * smooth(1, 4, x) +
      0.1 * cos(d * 0.81));
  const k = max(0, edge);
  const hills =
    (0.24 +
      1.7 * noise(x * 0.046, d * 0.039) +
      k * 0.085 * fbm(x * 0.03, d * 0.019)) *
    smooth(0, 16, k);
  const mountain =
    smooth(62, 224, d) *
    max(0, d - 44) *
    (0.007 + 0.092 * pow(fbm(x * 0.018 + 2, d * 0.012), 2));
  const walls =
    smooth(14, 106, abs(x)) *
    (abs(x) * 0.115 + 3) *
    (fbm(x * 0.038, d * 0.025) + 0.22);
  const coarse =
    noise(x * 0.26, d * 0.24) * 0.25 + noise(x * 1.4, d * 1.42) * 0.075;
  return max(
    near - 0.22,
    min(0.22, edge * 0.19) + hills + mountain + walls + coarse - 0.13,
  );
}
const groundShade = wgslFn(`
fn groundPaint(point:vec3f, base:vec3f, anime:f32, normal:vec3f, rock:f32)->vec3f{
 let pos=point.xz+point.y*vec2f(.47,.8);
 let dist=length(point);
 let n0=meadowNoise(pos*.5);
 let n1=meadowNoise(pos*2.4);
 let n2=meadowNoise(pos*10.6);
 let n3=meadowNoise(pos*55.);
 let fields=n0*.4+n1*.3+n2*.21+n3*.09;
 let stepColor=smoothstep(.46,.53,fields)*.085-.042;
 let leaf=1.+(mix((fields-.5)*.56,stepColor,anime)+.13*(n3-.5))*(1.-smoothstep(32.,180.,dist));
 let lit=dot(normal,normalize(vec3f(-.73,.9,.45)));
 let shadow=1.-smoothstep(.0,.75,lit);
 let surface=base*leaf*(1.14-.32*shadow);
 let rockFace=vec3f(.39,.425,.44)*(.76+.56*n1)*(.74+.44*lit);
 let cloudShadow=mix(.59,1.06,smoothstep(.25,.55,meadowNoise(pos*.031+vec2f(.8,.05))+.09*n0));
 let adapted=mix(surface,rockFace,rock*(1.-smoothstep(.51,.85,normal.y)))*cloudShadow;
 let nearWater=1.-smoothstep(.02,.31,point.y);
 let beach=mix(vec3f(.49,.45,.34),vec3f(.83,.8,.59),anime);
 return mix(adapted,beach*(.8+.35*n2),nearWater*.68);
}
fn meadowNoise(p:vec2f)->f32{
 let a=floor(p);let w=smoothstep(vec2f(0.),vec2f(1.),fract(p));
 let ip=vec4f(a.x,a.x+1.,a.x,a.x+1.)*157.+vec4f(a.y,a.y,a.y+1.,a.y+1.)*89.;
 let v=fract(ip*.1031);let h=fract((v+31.4)*v*(v+v+2.));
 return mix(mix(h.x,h.y,w.x),mix(h.z,h.w,w.x),w.y);
}`);
export function buildValley(scene, anime, time, wind, light) {
  // Share the channel profile between the actual mesh and water ray tests.
  const ground = light
    ? (x, d) => {
        const y = landHeight(x, d);
        if (y >= 0) return y;
        return (
          y -
          smooth(0, 0.22, -y) *
            (0.15 +
              0.36 * noise(x * 0.61, d * 0.59) +
              0.12 * noise(x * 3, d * 3))
        );
      }
    : landHeight;
  let seed = 120491;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const create = (geo, mat) => {
    const mesh = new T.Mesh(geo, mat);
    scene.add(mesh);
    return mesh;
  };
  const ridges = [];
  const terrain = new T.BufferGeometry();
  const positions = [],
    colors = [],
    ids = [],
    pinks = [];
  const W = light ? 560 : 382,
    D = 372;
  for (let j = 0; j <= D; j++) {
    const t = j / D,
      d = -4 + 32 * t + 320 * t ** 3.4,
      extent = max(19, d * 1.75 + 9);
    for (let i = 0; i <= W; i++) {
      const x = ((2 * i) / W - 1) * extent,
        y = ground(x, d);
      positions.push(x, y, -d);
      const light = smooth(0.22, 0.87, fbm(x * 0.116, d * 0.128));
      const dark =
        smooth(0.36, 0.65, noise(x * 0.028 + d * 0.014, d * 0.042)) * 0.4;
      const stripe = smooth(0.32, 0.66, noise(x * 0.27, d * 0.88));

      const ky = 0.92 + 0.13 * stripe - dark;
      colors.push(
        ...mul(
          mix([0.11, 0.205, 0.085], [0.69, 0.7, 0.33], 0.1 + 0.9 * light),
          ky,
        ),
      );
      pinks.push(
        ...mul(
          mix([0.045, 0.32, 0.25], [0.71, 0.86, 0.23], 0.21 + 0.82 * light),
          ky * 1.035,
        ),
      );
      if (i && j) {
        let n = j * (W + 1) + i;
        ids.push(n - W - 2, n - W - 1, n, n - W - 2, n, n - 1);
      }
    }
  }
  function geoFor(g, pos, real, paint, indices) {
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.setAttribute("natural", new T.Float32BufferAttribute(real, 3));
    g.setAttribute("paint", new T.Float32BufferAttribute(paint, 3));
    if (indices) g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }

  const tint = () =>
    attribute("natural", "vec3")
      .mul(anime.oneMinus())
      .add(attribute("paint", "vec3").mul(anime));
  const groundMat = new T.MeshBasicNodeMaterial();
  groundMat.colorNode = groundShade(
    positionWorld,
    tint(),
    anime,
    normalWorldGeometry,
    1,
  )
    .max(0)
    .pow(2.2);
  create(geoFor(terrain, positions, colors, pinks, ids), groundMat);
  // Nested ridgelines, with progressively finer crests and gullies.
  for (let row = 0; row < 4; row++) {
    const pos = [],
      re = [],
      aa = [],
      indices = [],
      N = 620,
      M = 56;
    for (let j = 0; j <= M; j++) {
      const t = j / M;
      for (let i = 0; i <= N; i++) {
        const f = (i / N) * 2 - 1;
        const depth = 175 + row * 106 + 115 * t;
        const x = depth * f * 2.1;
        const ridge = fbm(f * 6 + row * 17, t * 1.54 + row * 9);
        const folds = fbm(f * 24 + t * 0.85, row * 33 + t * 2.3);
        const crest =
          0.031 +
          0.034 * row +
          0.093 * abs(f) +
          0.162 * (ridge - 0.46) +
          0.112 * (folds - 0.48);
        const y =
          depth *
          ((light
            ? crest +
              0.008 * row +
              0.061 * (fbm(f * 69 + t * 3, t * 12) - 0.5) +
              0.044 * Math.sin(f * 21 + row) * Math.sin(f * 7 - row)
            : crest) *
            sin(t * PI) ** 0.68 -
            0.024);
        pos.push(x, y, -depth);
        const level = sat(0.04 + row * 0.071 + ridge * 0.12);
        const tone = 0.56 + folds * 0.72 + max(0, y / depth - 0.11) * 1.6;
        const snow = smooth(
          0.137,
          0.196,
          y / depth + 0.056 * (folds - 0.42) + 0.032 * (ridge - 0.4),
        );
        re.push(
          ...mix(
            mul(mix([0.062, 0.17, 0.18], [0.29, 0.37, 0.482], level), tone),
            [0.91, 0.945, 0.99],
            snow,
          ),
        );
        aa.push(
          ...mix(
            mul(mix([0.055, 0.25, 0.282], [0.37, 0.63, 0.845], level), tone),
            [0.98, 0.99, 1],
            snow,
          ),
        );
        if (i && j) {
          let n = j * (N + 1) + i;
          indices.push(n - N - 2, n - N - 1, n, n - N - 2, n, n - 1);
        }
      }
    }
    const mat = new T.MeshBasicNodeMaterial({ side: T.DoubleSide });
    if (light) {
      const heights = Float32Array.from(
        { length: pos.length / 3 },
        (_, i) => pos[3 * i + 1],
      );
      mat.userData.eroded = erode(heights, N + 1);
    }
    const cosine = normalWorldGeometry
      .dot(vec3(-0.74, 0.71, 0.21))
      .clamp(-0.45, 1);
    const value = cosine.mul(0.25).add(0.94);
    mat.colorNode = tint().mul(value).pow(2.2);
    ridges.push(
      create(geoFor(new T.BufferGeometry(), pos, re, aa, indices), mat),
    );
  }
  if (light)
    return naturalValley({
      scene,
      terrain,
      stride: W + 1,
      groundMat,
      ridges,
      light,
      ground,
      bank,
      noise,
      rand,
      time,
      wind,
    });
  // Close blades and small clusters of white and ochre meadow flowers.
  const blades = [],
    cl = [],
    an = [],
    weights = [],
    bladeIds = [];
  function grassPoint(x, y, d, c1, c2, w) {
    blades.push(x, y, -d);
    cl.push(...c1);
    an.push(...c2);
    weights.push(w);
  }
  for (let i = 0; i < 74000; i++) {
    const d = 1.65 + rand() ** 2 * 25,
      x = (rand() - 0.5) * (5 + 2.62 * d),
      y = ground(x, d);
    if (y < 0.23 || y < 4.7 - 0.45 * d || abs(x) > 1.2 * d) continue;
    const tuft = noise(x * 1.42, d * 1.28),
      shine = noise(x * 0.47, d * 0.53);
    const q = rand(),
      h = (0.11 + q * 0.29) * (0.52 + tuft * 1.3),
      width = 0.004 + 0.01 * rand(),
      lean = 0.14 * h + rand() * 0.33 * h;
    const c = sat(0.24 + 0.42 * shine + 0.4 * rand() - 0.22 * tuft);
    const c1 = mix([0.06, 0.18, 0.034], [0.7, 0.75, 0.23], c);
    const c2 = mix([0.026, 0.32, 0.187], [0.85, 1, 0.255], c);
    const n = weights.length;
    grassPoint(x - width, y - 0.04, d, mul(c1, 0.43), mul(c2, 0.56), 0);
    grassPoint(x + width, y - 0.04, d, mul(c1, 0.43), mul(c2, 0.56), 0);
    grassPoint(x + lean * 0.28 - width * 0.6, y + h * 0.58, d, c1, c2, h * 0.3);
    grassPoint(x + lean * 0.28 + width * 0.6, y + h * 0.58, d, c1, c2, h * 0.3);
    grassPoint(x + lean, y + h, d + 0.05, mul(c1, 1.19), mul(c2, 1.15), h);
    bladeIds.push(n, n + 1, n + 2, n + 2, n + 1, n + 3, n + 2, n + 3, n + 4);
    if (rand() < 0.072 && tuft > 0.49) {
      const r = 0.022 + rand() * 0.035,
        white = rand() < 0.62;
      const col = white ? [0.99, 0.975, 0.87] : [1, 0.75, 0.081];
      const petals = white ? 8 : 6;
      const flip = 0.43 + q * 0.5;
      for (let k = 0; k < petals; k++) {
        const a = (k * 6.283185) / petals + tuft * 8,
          xx = cos(a) * r,
          yy = sin(a) * r;
        const id = weights.length;
        for (const [u, v, l] of [
          [0.05, 0, 0.57],
          [0.69, -0.33, 0.85],
          [1, -0.17, 1],
          [1, 0.17, 1],
          [0.69, 0.33, 0.91],
        ]) {
          const light = l * (0.94 + 0.06 * sin(a));
          grassPoint(
            x + lean + u * xx - v * yy,
            y + h + (u * yy + v * xx) * flip,
            d - 0.01 - u * 0.003,
            mul(col, light),
            mul(col, l),
            h,
          );
        }
        bladeIds.push(
          id,
          id + 1,
          id + 2,
          id,
          id + 2,
          id + 3,
          id,
          id + 3,
          id + 4,
        );
      }
      const id = weights.length;
      for (let k = 0; k < 7; k++) {
        const a = k * 0.897598;
        grassPoint(
          x + lean + cos(a) * r * 0.245,
          y + h + sin(a) * r * 0.245 * flip,
          d - 0.017,
          [1, 0.59, 0.04],
          [1, 0.66, 0.03],
          h,
        );
        if (k >= 2) bladeIds.push(id, id + k - 1, id + k);
      }
    }
  }
  const meadow = geoFor(new T.BufferGeometry(), blades, cl, an, bladeIds);
  meadow.setAttribute("weight", new T.Float32BufferAttribute(weights, 1));
  const green = new T.MeshBasicNodeMaterial({ side: T.DoubleSide });
  const wave = positionLocal.x
    .mul(1.44)
    .add(positionLocal.z.mul(2.12))
    .add(time.mul(1.02))
    .sin();
  const motion = wave
    .mul(0.25)
    .add(time.mul(1.8).add(positionLocal.z.mul(0.7)).sin().mul(0.11))
    .mul(attribute("weight", "float"))
    .mul(wind);
  green.positionNode = positionLocal.add(vec3(motion, 0, 0));
  green.colorNode = tint().pow(2.2);
  const grass = create(meadow, green);
  // Conifer stands follow the banks.
  const trees = [],
    stones = [];
  const addTree = (x, y, d, h) => trees.push([x, y, d, h]);
  for (let i = 0; i < 8500; i++) {
    const d = 22 + rand() * 186,
      x = (rand() - 0.5) * d * 2.5,
      y = ground(x, d),
      b = bank(x, d);
    if (
      (abs(x) < d * 0.37 && d < 75 && rand() < 0.88) ||
      y < 0.24 ||
      b < 0.52 ||
      noise(x * 0.083, d * 0.083) < 0.52 ||
      (b < 12 && rand() > 0.19)
    )
      continue;
    const h = (1.2 + rand() * 3.75) * min(1.25, d * 0.019);
    addTree(x, y - 0.2, d, h);
  }
  for (const [x, d, h] of [
    [-15, 24, 5.5],
    [-13, 26, 4.25],
    [20, 32, 5.9],
    [22, 34, 3.6],
    [-25, 46, 7],
    [26, 68, 8],
  ])
    if (ground(x, d) > 0.2) addTree(x, ground(x, d) - 0.1, d, h);
  for (let i = 0; i < 1400; i++) {
    const d = 15 + rand() * 65,
      x = (rand() - 0.5) * d * 2,
      y = ground(x, d);
    if (abs(bank(x, d)) > 1.2) continue;
    const r = 0.085 + rand() ** 3 * 0.46;
    stones.push([x, y, -d, r, r * 0.65, r * 0.84, rand()]);
  }
  function scatter(data, geometry) {
    if (!data.length) return;
    const mat = new T.MeshBasicNodeMaterial();
    const shape = new T.InstancedMesh(geometry, mat, data.length);
    const dummy = new T.Object3D();
    const shades = [];
    data.forEach(([x, y, z, w, h, l, level], k) => {
      dummy.position.set(x, y, z);
      dummy.scale.set(w, h, l);
      dummy.rotation.y = rand() * 6.28;
      dummy.updateMatrix();
      shape.setMatrixAt(k, dummy.matrix);
      shades.push(level);
    });
    geometry.setAttribute(
      "shade",
      new T.InstancedBufferAttribute(new Float32Array(shades), 1),
    );
    const tone = attribute("shade", "float");
    const n = normalWorldGeometry
      .dot(vec3(-0.67, 0.64, 0.38))
      .mul(0.5)
      .add(0.5);
    const light = n
      .mul(anime.oneMinus())
      .add(n.mul(3.6).floor().div(3.6).mul(anime));
    const sun = light.mul(0.63).add(tone.mul(0.37)).clamp(0, 1);
    const dark = vec3(0.106, 0.106, 0.081);
    const lit = vec3(0.68, 0.636, 0.56);
    mat.colorNode = dark.add(lit.sub(dark).mul(sun.pow(1.9))).pow(2.2);
    scene.add(shape);
  }
  const shade = forest(scene, trees, anime);
  groundMat.colorNode = groundMat.colorNode.mul(shade);
  green.colorNode = green.colorNode.mul(shade);
  scatter(stones, new T.IcosahedronGeometry(1, 0));
  return grass;
}
