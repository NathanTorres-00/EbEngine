// CPU preview renderer for the Render workspace: a small deterministic ray tracer in plain
// TypeScript that runs unchanged in Node (tests, Tools/render-frames.mjs) and in the browser.
//
// What it is: primary rays with jittered sub-pixel samples and a thin-lens aperture, a heightfield
// ray march for the procedural terrain, analytic primitives (box, sphere, cylinder, cone, plane,
// half-ellipsoid rocks, torus by sphere tracing) under a BVH for meshes and scatter instances,
// one shadow ray to the sun, one cosine-weighted sky-visibility ray per sample, a water surface
// with Fresnel reflection (one bounce) and depth-attenuated transmission, exponential fog, the
// same exposure convention as the viewport, ACES-fit tone mapping and the Composite grade's
// exposure/contrast/saturation/vignette.  What it is not: EB Engine Hybrid or Path, or a physical
// light transport reference — times it reports are this machine's CPU and are labelled as such.
import type { Material, Project, SceneObject, Vec3 } from "./types.ts";
import { cameraAt, evaluateObject } from "./animation.ts";
import { heightAt, heightfield, scatter } from "./terrain.ts";
import { meteredEV100 } from "./lens.ts";
import { skyColors, sunState, kelvinToHex } from "./sun.ts";
import { clamp, fbm, rad } from "./math.ts";

// ---------------------------------------------------------------- small vector / matrix helpers
type M = Float64Array; // 3x4 affine, row-major [r00 r01 r02 tx r10 r11 r12 ty r20 r21 r22 tz]
const ident = (): M => new Float64Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);
function mul(a: M, b: M): M {
  const o = new Float64Array(12);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      o[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0);
    }
  }
  return o;
}
const translate = (x: number, y: number, z: number): M => new Float64Array([1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z]);
const scaleM = (x: number, y: number, z: number): M => new Float64Array([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0]);
function rotX(a: number): M { const c = Math.cos(a), s = Math.sin(a); return new Float64Array([1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0]); }
function rotY(a: number): M { const c = Math.cos(a), s = Math.sin(a); return new Float64Array([c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]); }
function rotZ(a: number): M { const c = Math.cos(a), s = Math.sin(a); return new Float64Array([c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]); }
function invert(m: M): M {
  const [a, b, c, , d, e, f, , g, h, i] = m;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C;
  const inv = 1 / det;
  const r = new Float64Array(12);
  r[0] = A * inv; r[1] = -(b * i - c * h) * inv; r[2] = (b * f - c * e) * inv;
  r[4] = B * inv; r[5] = (a * i - c * g) * inv; r[6] = -(a * f - c * d) * inv;
  r[8] = C * inv; r[9] = -(a * h - b * g) * inv; r[10] = (a * e - b * d) * inv;
  r[3] = -(r[0] * m[3] + r[1] * m[7] + r[2] * m[11]);
  r[7] = -(r[4] * m[3] + r[5] * m[7] + r[6] * m[11]);
  r[11] = -(r[8] * m[3] + r[9] * m[7] + r[10] * m[11]);
  return r;
}
const norm3 = (x: number, y: number, z: number): Vec3 => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };

/** sRGB hex to linear RGB. */
export function hexToLinear(hex: string): Vec3 {
  const n = parseInt(hex.replace("#", "").padEnd(6, "0").slice(0, 6), 16);
  const f = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)];
}
const linToSrgb8 = (v: number) => {
  const c = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
  return Math.round(clamp(c, 0, 1) * 255);
};
/** Narkowicz ACES filmic fit. */
const aces = (x: number) => clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0, 1);

// ---------------------------------------------------------------- scene description
const Kind = { Box: 0, Sphere: 1, Cylinder: 2, Cone: 3, Plane: 4, Rock: 5, Torus: 6 } as const;
type Kind = (typeof Kind)[keyof typeof Kind];
interface Prim {
  kind: Kind;
  inv: M;           // world -> object
  nrm: M;           // object normal -> world normal (transpose of inv's 3x3)
  color: Vec3;      // linear albedo
  bump: number;     // procedural normal noise amount
  obj: string;      // owning object id (or scatter id)
  lo: Vec3; hi: Vec3; // world AABB
}
interface BvhNode { lo: Vec3; hi: Vec3; left: number; right: number; start: number; count: number }

export interface CpuScene {
  frame: number;
  width: number; height: number;
  camPos: Vec3; camRight: Vec3; camUp: Vec3; camFwd: Vec3;
  tanHalfV: number; aspect: number; aperture: number; focus: number;
  sunDir: Vec3; sunColor: Vec3; sunE: number; skyE: number;
  skyZenith: Vec3; skyHorizon: Vec3;
  exposureScale: number; fogDensity: number;
  hf: Float32Array | null; hfRes: number; size: number; hMin: number; hMax: number;
  terrainBase: Vec3; terrainRock: Vec3; terrainWet: Vec3; rockAmount: number; wetAmount: number; seed: number;
  water: { level: number; color: Vec3; clarity: number } | null;
  prims: Prim[]; nodes: BvhNode[]; order: number[];
  lights: { pos: Vec3; color: Vec3; power: number }[];
  grade: { exposure: number; contrast: number; saturation: number; vignette: number };
  cameraId: string | null;
  cameraBelowTerrain: boolean;
}

export interface CpuRenderOptions {
  width: number;
  height: number;
  spp?: number;
  frame?: number;
  cameraId?: string;
  /** Override the terrain heightfield resolution (default: the project's terrain resolution). */
  terrainResolution?: number;
}

function worldMatrix(p: Project, id: string, frame: number): M {
  let m = ident();
  const chain: SceneObject[] = [];
  for (let cur: string | null = id; cur && p.objects[cur]; cur = p.objects[cur].parent) chain.unshift(evaluateObject(p, cur, frame));
  for (const o of chain) {
    const t = o.transform;
    // Euler XYZ as in three.js: R = Rx * Ry * Rz
    const local = mul(translate(...t.position), mul(mul(rotX(rad(t.rotation[0])), mul(rotY(rad(t.rotation[1])), rotZ(rad(t.rotation[2])))), scaleM(...t.scale)));
    m = mul(m, local);
  }
  return m;
}

function visibleInChain(p: Project, id: string): boolean {
  for (let cur: string | null = id; cur && p.objects[cur]; cur = p.objects[cur].parent) if (!p.objects[cur].visible) return false;
  return true;
}

// unit primitive bounds in object space
const UNIT_BOUNDS: Record<Kind, [Vec3, Vec3]> = {
  [Kind.Box]: [[-0.5, 0, -0.5], [0.5, 1, 0.5]],
  [Kind.Sphere]: [[-0.5, -0.5, -0.5], [0.5, 0.5, 0.5]],
  [Kind.Cylinder]: [[-0.5, 0, -0.5], [0.5, 1, 0.5]],
  [Kind.Cone]: [[-0.5, 0, -0.5], [0.5, 1, 0.5]],
  [Kind.Plane]: [[-0.5, -1e-3, -0.5], [0.5, 1e-3, 0.5]],
  [Kind.Rock]: [[-1.3, -0.6, -1.3], [1.3, 1.05, 1.3]],
  [Kind.Torus]: [[-0.68, -0.18, -0.68], [0.68, 0.18, 0.68]],
};

function makePrim(kind: Kind, m: M, color: Vec3, obj: string, bump = 0): Prim {
  const inv = invert(m);
  const nrm = new Float64Array([inv[0], inv[4], inv[8], 0, inv[1], inv[5], inv[9], 0, inv[2], inv[6], inv[10], 0]);
  const [l, h] = UNIT_BOUNDS[kind];
  const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let k = 0; k < 8; k++) {
    const x = k & 1 ? h[0] : l[0], y = k & 2 ? h[1] : l[1], z = k & 4 ? h[2] : l[2];
    const w: Vec3 = [m[0] * x + m[1] * y + m[2] * z + m[3], m[4] * x + m[5] * y + m[6] * z + m[7], m[8] * x + m[9] * y + m[10] * z + m[11]];
    for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], w[a]); hi[a] = Math.max(hi[a], w[a]); }
  }
  return { kind, inv, nrm, color, bump, obj, lo, hi };
}

/** cone/cylinder part of a scatter or tree: radius r, height h, base at y0 (object space). */
const part = (kind: Kind, r: number, h: number, y0: number): M => mul(translate(0, y0, 0), scaleM(2 * r, h, 2 * r));
const TREE_PARTS: [Kind, M, string | null][] = [
  [Kind.Cylinder, part(Kind.Cylinder, 0.17, 2.2, 0), "#4a3a2a"],
  [Kind.Cone, part(Kind.Cone, 1.5, 3.2, 1.6), null],
  [Kind.Cone, part(Kind.Cone, 1.15, 2.6, 3.3), null],
  [Kind.Cone, part(Kind.Cone, 0.75, 2.0, 4.8), null],
];
const MEADOW_PARTS: [Kind, M, string | null][] = [
  [Kind.Cylinder, part(Kind.Cylinder, 0.025, 0.7, 0), null],
  [Kind.Cone, part(Kind.Cone, 0.09, 0.42, 0.64), "#7f63c9"],
];
const ROCK_PART: [Kind, M, string | null][] = [[Kind.Rock, scaleM(1, 1, 1), null]];

function matColor(p: Project, o: SceneObject, fallback: string): Vec3 {
  const m: Material | undefined = o.material ? p.materials[o.material] : undefined;
  return hexToLinear(m?.baseColor ?? fallback);
}

/** Build the ray-traceable scene for `frame` through the cut track (or a named camera). */
export function buildScene(p: Project, opts: CpuRenderOptions): CpuScene {
  const frame = opts.frame ?? p.animation.start;
  const view = cameraAt(p, frame, opts.cameraId);
  const w = p.world;
  // camera: three.js Euler YXZ for cameras (R = Ry * Rx * Rz), looking down -Z
  let camM = ident(), lens = { sensor: 36, focal: 35, fstop: 8, focus: 40, dof: false, focusTarget: null as string | null };
  if (view) {
    const t = view.transform;
    camM = mul(translate(...t.position), mul(rotY(rad(t.rotation[1])), mul(rotX(rad(t.rotation[0])), rotZ(rad(t.rotation[2])))));
    lens = { ...view.lens };
  } else {
    camM = mul(translate(0, 16, 58), rotX(rad(-8)));
  }
  const camPos: Vec3 = [camM[3], camM[7], camM[11]];
  const camRight = norm3(camM[0], camM[4], camM[8]), camUp = norm3(camM[1], camM[5], camM[9]);
  const camFwd = norm3(-camM[2], -camM[6], -camM[10]);
  const aspect = opts.width / opts.height;
  const tanHalfV = (lens.sensor / (16 / 9)) / 2 / lens.focal; // 16:9 gate, as verticalFov()
  let focus = lens.focus;
  if (lens.focusTarget && p.objects[lens.focusTarget]) {
    const tm = worldMatrix(p, lens.focusTarget, frame);
    focus = Math.max(0.1, (tm[3] - camPos[0]) * camFwd[0] + (tm[7] - camPos[1]) * camFwd[1] + (tm[11] - camPos[2]) * camFwd[2]);
  }
  const aperture = lens.dof ? (lens.focal / lens.fstop) / 2 / 1000 : 0; // radius in metres

  const sun = sunState(p.light);
  const sunE = sun.elevation > -2 ? Math.max(0, sun.illuminance - (p.light.skyIntensity * (sun.elevation > -6 ? 1.5e4 * Math.max(0, Math.sin(rad(sun.elevation + 6))) ** 1.2 : 0))) : 0;
  const skyE = Math.max(sun.illuminance - sunE, 0) + 30; // +30 lux floor of night sky/ambient
  const ev = p.light.autoExposure ? Math.max(7, meteredEV100(Math.max(1, sun.illuminance))) : p.light.exposure;
  const exposureScale = 1 / (2.5 * 2 ** ev); // a horizontal white surface under the metered light maps to 1.0
  const sky = skyColors(sun.elevation);

  // terrain
  let hf: Float32Array | null = null, hfRes = 0, hMin = 0, hMax = 0;
  const terrainObj = p.order.map((id) => p.objects[id]).find((o) => o.kind === "terrain" && visibleInChain(p, o.id));
  let terrainBase = hexToLinear("#56683a"), terrainRock = hexToLinear("#7b7466"), terrainWet = hexToLinear("#3b3a2f"), rockAmount = 0, wetAmount = 0;
  if (terrainObj) {
    // at least 257 samples: the carved channel is ~9 m wide and 129 samples facet its banks
    hfRes = Math.max(17, Math.min(513, opts.terrainResolution ?? Math.max(257, w.terrain.resolution)));
    hf = heightfield(w, hfRes);
    hMin = Infinity; hMax = -Infinity;
    for (const v of hf) { hMin = Math.min(hMin, v); hMax = Math.max(hMax, v); }
    const mat = terrainObj.material ? p.materials[terrainObj.material] : null;
    if (mat) terrainBase = hexToLinear(mat.baseColor);
    const rl = mat?.layers.find((l) => l.mask === "slope"), wl = mat?.layers.find((l) => l.mask === "wetness");
    if (rl) { terrainRock = hexToLinear(rl.color); rockAmount = rl.amount; }
    if (wl) { terrainWet = hexToLinear(wl.color); wetAmount = wl.amount; }
  }
  const waterObj = p.order.map((id) => p.objects[id]).find((o) => o.kind === "water" && visibleInChain(p, o.id));
  const water = waterObj && w.river.enabled
    ? { level: w.water.level, color: matColor(p, waterObj, "#2d5562"), clarity: w.water.clarity }
    : null;

  // primitives
  const prims: Prim[] = [];
  const lights: CpuScene["lights"] = [];
  for (const id of p.order) {
    const o = p.objects[id];
    if (!o || !visibleInChain(p, id)) continue;
    if (o.kind === "mesh" && o.mesh) {
      const m = worldMatrix(p, id, frame);
      const col = matColor(p, o, "#8c8f88");
      const noise = o.mesh.modifiers.filter((x) => x.enabled && x.type === "noise").reduce((a, x) => a + x.amount, 0);
      const kinds: Record<string, Kind> = { box: Kind.Box, sphere: Kind.Sphere, cylinder: Kind.Cylinder, cone: Kind.Cone, plane: Kind.Plane, torus: Kind.Torus, rock: Kind.Rock };
      if (o.mesh.primitive === "tree") {
        for (const [k, pm, c] of TREE_PARTS) prims.push(makePrim(k, mul(m, pm), c ? hexToLinear(c) : col, id));
      } else {
        prims.push(makePrim(kinds[o.mesh.primitive] ?? Kind.Box, m, col, id, o.mesh.primitive === "rock" ? 0.25 + noise : 0));
      }
    } else if (o.kind === "scatter" && o.scatter) {
      const col = matColor(p, o, "#4f6a2a");
      const parts = o.scatter.kind === "trees" ? TREE_PARTS : o.scatter.kind === "rocks" ? ROCK_PART : MEADOW_PARTS;
      for (const it of scatter(w, o.scatter)) {
        const base = mul(translate(it.x, it.y - 0.05, it.z), mul(rotY(rad(it.yaw)), scaleM(it.scale, it.scale, it.scale)));
        for (const [k, pm, c] of parts) prims.push(makePrim(k, mul(base, o.scatter.kind === "rocks" ? scaleM(0.8, 0.8, 0.8) : pm), c ? hexToLinear(c) : col, id, k === Kind.Rock ? 0.45 : 0));
      }
    } else if (o.kind === "light" && o.light && o.light.type !== "area") {
      const m = worldMatrix(p, id, frame);
      lights.push({ pos: [m[3], m[7], m[11]], color: hexToLinear(kelvinToHex(o.light.temperature)), power: o.light.power });
    }
  }
  const { nodes, order } = buildBvh(prims);
  const c = p.composite;
  const scene: CpuScene = {
    frame, width: opts.width, height: opts.height, camPos, camRight, camUp, camFwd, tanHalfV, aspect, aperture, focus,
    sunDir: sun.direction, sunColor: hexToLinear(sun.color), sunE, skyE,
    skyZenith: hexToLinear(sky.zenith), skyHorizon: hexToLinear(sky.horizon),
    exposureScale, fogDensity: 0.0006 + 0.006 * w.weather.fog,
    hf, hfRes, size: w.terrain.size, hMin, hMax,
    terrainBase, terrainRock, terrainWet, rockAmount, wetAmount, seed: w.seed,
    water, prims, nodes, order, lights,
    grade: { exposure: c.exposure, contrast: c.contrast, saturation: c.saturation, vignette: c.vignette },
    cameraId: view?.camera ?? null,
    cameraBelowTerrain: false,
  };
  scene.cameraBelowTerrain = !!hf && camPos[1] < terrainHeight(scene, camPos[0], camPos[2]);
  return scene;
}

// ---------------------------------------------------------------- BVH
function buildBvh(prims: Prim[]): { nodes: BvhNode[]; order: number[] } {
  const order = prims.map((_, i) => i);
  const nodes: BvhNode[] = [];
  const build = (start: number, count: number): number => {
    const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity];
    for (let i = start; i < start + count; i++) {
      const q = prims[order[i]];
      for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], q.lo[a]); hi[a] = Math.max(hi[a], q.hi[a]); }
    }
    const idx = nodes.length;
    nodes.push({ lo, hi, left: -1, right: -1, start, count });
    if (count <= 4) return idx;
    const ext = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
    const axis = ext[0] >= ext[1] && ext[0] >= ext[2] ? 0 : ext[1] >= ext[2] ? 1 : 2;
    const sub = order.slice(start, start + count).sort((a, b) => (prims[a].lo[axis] + prims[a].hi[axis]) - (prims[b].lo[axis] + prims[b].hi[axis]));
    for (let i = 0; i < count; i++) order[start + i] = sub[i];
    const half = count >> 1;
    const l = build(start, half), r = build(start + half, count - half);
    nodes[idx].left = l; nodes[idx].right = r; nodes[idx].count = 0;
    return idx;
  };
  if (prims.length) build(0, prims.length);
  return { nodes, order };
}

function boxHit(lo: Vec3, hi: Vec3, o: Vec3, inv: Vec3, tMax: number): boolean {
  let t0 = 0, t1 = tMax;
  for (let a = 0; a < 3; a++) {
    let ta = (lo[a] - o[a]) * inv[a], tb = (hi[a] - o[a]) * inv[a];
    if (ta > tb) { const s = ta; ta = tb; tb = s; }
    t0 = ta > t0 ? ta : t0; t1 = tb < t1 ? tb : t1;
    if (t1 < t0) return false;
  }
  return true;
}

// ---------------------------------------------------------------- primitive intersection (object space)
interface Hit { t: number; nx: number; ny: number; nz: number; prim: number; px: number; py: number; pz: number }

/** Smallest t > eps on a unit primitive in object space; writes object-space normal into n. */
function intersectUnit(kind: Kind, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, tMax: number, n: number[]): number {
  const eps = 1e-6;
  let best = Infinity;
  const take = (t: number, x: number, y: number, z: number) => { if (t > eps && t < best && t < tMax) { best = t; n[0] = x; n[1] = y; n[2] = z; } };
  switch (kind) {
    case Kind.Sphere: case Kind.Rock: {
      if (kind === Kind.Sphere) {
        const b = ox * dx + oy * dy + oz * dz, c = ox * ox + oy * oy + oz * oz - 0.25, a = dx * dx + dy * dy + dz * dz;
        const disc = b * b - a * c; if (disc < 0) return Infinity;
        const s = Math.sqrt(disc);
        for (const t of [(-b - s) / a, (-b + s) / a]) take(t, ox + t * dx, oy + t * dy, oz + t * dz);
      } else {
        // two half-ellipsoids: radius 1 in x/z, 0.8 above y=0 and 0.45 below (viewport rock shape)
        for (const ry of [0.8, 0.45]) {
          const sy = 1 / ry;
          const oy2 = oy * sy, dy2 = dy * sy;
          const a = dx * dx + dy2 * dy2 + dz * dz, b = ox * dx + oy2 * dy2 + oz * dz, c = ox * ox + oy2 * oy2 + oz * oz - 1;
          const disc = b * b - a * c; if (disc < 0) continue;
          const s = Math.sqrt(disc);
          for (const t of [(-b - s) / a, (-b + s) / a]) {
            const y = oy + t * dy;
            if ((ry === 0.8 && y >= 0) || (ry === 0.45 && y < 0)) take(t, ox + t * dx, y * sy * sy, oz + t * dz);
          }
        }
      }
      break;
    }
    case Kind.Cylinder: case Kind.Cone: {
      const cone = kind === Kind.Cone;
      // side: x^2 + z^2 = r(y)^2, r(y) = 0.5 (cylinder) or 0.5 (1 - y) (cone), 0 <= y <= 1
      let a: number, b: number, c: number;
      if (!cone) { a = dx * dx + dz * dz; b = ox * dx + oz * dz; c = ox * ox + oz * oz - 0.25; }
      else {
        const k = 0.25; // (0.5)^2
        const ry = 1 - oy;
        a = dx * dx + dz * dz - k * dy * dy; b = ox * dx + oz * dz + k * ry * dy; c = ox * ox + oz * oz - k * ry * ry;
      }
      if (Math.abs(a) > 1e-12) {
        const disc = b * b - a * c;
        if (disc >= 0) {
          const s = Math.sqrt(disc);
          for (const t of [(-b - s) / a, (-b + s) / a]) {
            const y = oy + t * dy;
            if (y < 0 || y > 1) continue;
            const x = ox + t * dx, z = oz + t * dz;
            take(t, x, cone ? 0.25 * (1 - y) : 0, z);
          }
        }
      }
      // caps
      if (Math.abs(dy) > 1e-12) {
        const t0 = -oy / dy, x0 = ox + t0 * dx, z0 = oz + t0 * dz;
        if (x0 * x0 + z0 * z0 <= 0.25) take(t0, 0, -1, 0);
        if (!cone) { const t1 = (1 - oy) / dy, x1 = ox + t1 * dx, z1 = oz + t1 * dz; if (x1 * x1 + z1 * z1 <= 0.25) take(t1, 0, 1, 0); }
      }
      break;
    }
    case Kind.Box: {
      let t0 = -Infinity, t1 = Infinity, ax0 = 0, ax1 = 0, s0 = 1, s1 = 1;
      const lo = [-0.5, 0, -0.5], hi = [0.5, 1, 0.5], o = [ox, oy, oz], d = [dx, dy, dz];
      for (let k = 0; k < 3; k++) {
        if (Math.abs(d[k]) < 1e-12) { if (o[k] < lo[k] || o[k] > hi[k]) return Infinity; continue; }
        let ta = (lo[k] - o[k]) / d[k], tb = (hi[k] - o[k]) / d[k], sa = -1, sb = 1;
        if (ta > tb) { [ta, tb] = [tb, ta]; [sa, sb] = [sb, sa]; }
        if (ta > t0) { t0 = ta; ax0 = k; s0 = sa; }
        if (tb < t1) { t1 = tb; ax1 = k; s1 = sb; }
      }
      if (t0 > t1) return Infinity;
      const nn = (ax: number, s: number) => [ax === 0 ? s : 0, ax === 1 ? s : 0, ax === 2 ? s : 0];
      if (t0 > eps) { const v = nn(ax0, s0); take(t0, v[0], v[1], v[2]); } else { const v = nn(ax1, s1); take(t1, v[0], v[1], v[2]); }
      break;
    }
    case Kind.Plane: {
      if (Math.abs(dy) < 1e-12) return Infinity;
      const t = -oy / dy, x = ox + t * dx, z = oz + t * dz;
      if (Math.abs(x) <= 0.5 && Math.abs(z) <= 0.5) take(t, 0, dy < 0 ? 1 : -1, 0);
      break;
    }
    case Kind.Torus: {
      // sphere tracing on the SDF of a torus (R 0.5, r 0.18) in the xz plane
      const dl = Math.hypot(dx, dy, dz);
      let t = 0;
      for (let i = 0; i < 96 && t < Math.min(tMax, 8) * dl; i++) {
        const x = ox + (t / dl) * dx, y = oy + (t / dl) * dy, z = oz + (t / dl) * dz;
        const q = Math.hypot(x, z) - 0.5, d = Math.hypot(q, y) - 0.18;
        if (d < 1e-4) {
          const r = Math.hypot(x, z) || 1;
          take(t / dl, x - (0.5 * x) / r, y, z - (0.5 * z) / r);
          break;
        }
        t += d;
      }
      break;
    }
  }
  return best;
}

const tmpN = [0, 0, 0];
function intersectPrims(s: CpuScene, o: Vec3, d: Vec3, tMax: number, any: boolean, hit: Hit | null): number {
  if (!s.nodes.length) return Infinity;
  const inv: Vec3 = [1 / d[0], 1 / d[1], 1 / d[2]];
  const stack = [0];
  let best = tMax;
  let found = -1;
  while (stack.length) {
    const ni = stack.pop()!;
    const nd = s.nodes[ni];
    if (!boxHit(nd.lo, nd.hi, o, inv, best)) continue;
    if (nd.count === 0) { stack.push(nd.left, nd.right); continue; }
    for (let i = nd.start; i < nd.start + nd.count; i++) {
      const pi = s.order[i], q = s.prims[pi], m = q.inv;
      const ox = m[0] * o[0] + m[1] * o[1] + m[2] * o[2] + m[3];
      const oy = m[4] * o[0] + m[5] * o[1] + m[6] * o[2] + m[7];
      const oz = m[8] * o[0] + m[9] * o[1] + m[10] * o[2] + m[11];
      const dx = m[0] * d[0] + m[1] * d[1] + m[2] * d[2];
      const dy = m[4] * d[0] + m[5] * d[1] + m[6] * d[2];
      const dz = m[8] * d[0] + m[9] * d[1] + m[10] * d[2];
      const t = intersectUnit(q.kind, ox, oy, oz, dx, dy, dz, best, tmpN);
      if (t < best) {
        best = t; found = pi;
        if (any) return t;
        if (hit) {
          const n = q.nrm;
          const wn = norm3(n[0] * tmpN[0] + n[1] * tmpN[1] + n[2] * tmpN[2], n[4] * tmpN[0] + n[5] * tmpN[1] + n[6] * tmpN[2], n[8] * tmpN[0] + n[9] * tmpN[1] + n[10] * tmpN[2]);
          hit.nx = wn[0]; hit.ny = wn[1]; hit.nz = wn[2];
        }
      }
    }
  }
  if (found >= 0 && hit) { hit.t = best; hit.prim = found; }
  return found >= 0 ? best : Infinity;
}

// ---------------------------------------------------------------- terrain
function terrainHeight(s: CpuScene, x: number, z: number): number {
  const r = s.hfRes, hf = s.hf!;
  const u = clamp(((x / s.size) + 0.5) * (r - 1), 0, r - 1.000001), v = clamp(((z / s.size) + 0.5) * (r - 1), 0, r - 1.000001);
  const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
  const a = hf[j * r + i], b = hf[j * r + i + 1], c = hf[(j + 1) * r + i], e = hf[(j + 1) * r + i + 1];
  return (a * (1 - fu) + b * fu) * (1 - fv) + (c * (1 - fu) + e * fu) * fv;
}

function intersectTerrain(s: CpuScene, o: Vec3, d: Vec3, tMax: number): number {
  if (!s.hf) return Infinity;
  const half = s.size / 2;
  // clip to terrain AABB
  let t0 = 0, t1 = tMax;
  const lo = [-half, s.hMin - 0.01, -half], hi = [half, s.hMax + 0.01, half];
  for (let a = 0; a < 3; a++) {
    if (Math.abs(d[a]) < 1e-12) { if (o[a] < lo[a] || o[a] > hi[a]) return Infinity; continue; }
    let ta = (lo[a] - o[a]) / d[a], tb = (hi[a] - o[a]) / d[a];
    if (ta > tb) { const q = ta; ta = tb; tb = q; }
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    if (t1 < t0) return Infinity;
  }
  const cell = s.size / (s.hfRes - 1);
  let t = t0 + 1e-4;
  let prevT = t, prevD = o[1] + t * d[1] - terrainHeight(s, o[0] + t * d[0], o[2] + t * d[2]);
  // One-sided like the viewport's front-face terrain: a ray that starts under the surface (a camera
  // below the ground) passes through until it emerges, then searches for the next crossing.
  while (prevD <= 0 && t < t1) {
    t = Math.min(t + cell * 0.25, t1);
    prevT = t; prevD = o[1] + t * d[1] - terrainHeight(s, o[0] + t * d[0], o[2] + t * d[2]);
  }
  if (prevD <= 0) return Infinity;
  while (t < t1) {
    const step = clamp(prevD * 0.5, 0.02 + t * 0.0015, cell * 0.6);
    t = Math.min(t + step, t1);
    const y = o[1] + t * d[1], hgt = terrainHeight(s, o[0] + t * d[0], o[2] + t * d[2]);
    const dd = y - hgt;
    if (dd <= 0) {
      let a = prevT, b = t;
      for (let k = 0; k < 8; k++) {
        const m = 0.5 * (a + b);
        const ym = o[1] + m * d[1] - terrainHeight(s, o[0] + m * d[0], o[2] + m * d[2]);
        if (ym > 0) a = m; else b = m;
      }
      return b;
    }
    prevT = t; prevD = dd;
    if (t >= t1) break;
  }
  return Infinity;
}

function terrainNormal(s: CpuScene, x: number, z: number): Vec3 {
  const e = s.size / (s.hfRes - 1) * 0.5;
  const dx = terrainHeight(s, x + e, z) - terrainHeight(s, x - e, z);
  const dz = terrainHeight(s, x, z + e) - terrainHeight(s, x, z - e);
  return norm3(-dx, 2 * e, -dz);
}

// ---------------------------------------------------------------- shading
const Surf = { Sky: 0, Terrain: 1, Prim: 2, Water: 3 } as const;
type Surf = (typeof Surf)[keyof typeof Surf];
interface Trace { surf: Surf; t: number; p: Vec3; n: Vec3; prim: number }
const hitTmp: Hit = { t: 0, nx: 0, ny: 1, nz: 0, prim: -1, px: 0, py: 0, pz: 0 };

function trace(s: CpuScene, o: Vec3, d: Vec3, withWater: boolean): Trace {
  const tMax = 5000;
  const tt = intersectTerrain(s, o, d, tMax);
  const tp = intersectPrims(s, o, d, Math.min(tMax, tt), false, hitTmp);
  let surf: Surf = Surf.Sky, t = Infinity, n: Vec3 = [0, 1, 0], prim = -1;
  if (tp < tt) { surf = Surf.Prim; t = tp; n = [hitTmp.nx, hitTmp.ny, hitTmp.nz]; prim = hitTmp.prim; }
  else if (tt < Infinity) { surf = Surf.Terrain; t = tt; }
  if (withWater && s.water && Math.abs(d[1]) > 1e-9) {
    const tw = (s.water.level - o[1]) / d[1];
    if (tw > 1e-4 && tw < t) {
      const x = o[0] + tw * d[0], z = o[2] + tw * d[2];
      const half = s.size / 2;
      if (Math.abs(x) <= half && Math.abs(z) <= half && (!s.hf || terrainHeight(s, x, z) < s.water.level)) {
        surf = Surf.Water; t = tw; n = [0, o[1] > s.water.level ? 1 : -1, 0]; prim = -1;
      }
    }
  }
  const p: Vec3 = surf === Surf.Sky ? [0, 0, 0] : [o[0] + t * d[0], o[1] + t * d[1], o[2] + t * d[2]];
  if (surf === Surf.Terrain) n = terrainNormal(s, p[0], p[2]);
  return { surf, t, p, n, prim };
}

function occluded(s: CpuScene, o: Vec3, d: Vec3, tMax = 5000): boolean {
  if (intersectPrims(s, o, d, tMax, true, null) < tMax) return true;
  return intersectTerrain(s, o, d, tMax) < tMax;
}

function skyRadiance(s: CpuScene, d: Vec3): Vec3 {
  const u = clamp(d[1], 0, 1) ** 0.5;
  const c: Vec3 = [s.skyHorizon[0] + (s.skyZenith[0] - s.skyHorizon[0]) * u, s.skyHorizon[1] + (s.skyZenith[1] - s.skyHorizon[1]) * u, s.skyHorizon[2] + (s.skyZenith[2] - s.skyHorizon[2]) * u];
  const lum = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] || 1;
  const k = (s.skyE / Math.PI) / lum; // uniform-sky radiance that gives skyE lux on a horizontal plane
  return [c[0] * k, c[1] * k, c[2] * k];
}

function albedoAt(s: CpuScene, tr: Trace): Vec3 {
  if (tr.surf === Surf.Prim) {
    const q = s.prims[tr.prim];
    return q.color;
  }
  // terrain colouring as in the viewport: noise-modulated base, rock on slopes, wet bank near water
  const [x, y, z] = tr.p;
  const nz = fbm(x / 9, z / 9, s.seed + 3, 3);
  const k = 0.82 + 0.36 * nz;
  let c: Vec3 = [s.terrainBase[0] * k, s.terrainBase[1] * k, s.terrainBase[2] * k];
  const slope = (Math.acos(clamp(tr.n[1], -1, 1)) * 180) / Math.PI;
  const r = clamp((slope - 22) / 14, 0, 1) * s.rockAmount;
  c = [c[0] + (s.terrainRock[0] - c[0]) * r, c[1] + (s.terrainRock[1] - c[1]) * r, c[2] + (s.terrainRock[2] - c[2]) * r];
  if (s.water) {
    const wv = Math.max(0, 1 - Math.max(0, y - s.water.level) / 1.2) * s.wetAmount;
    c = [c[0] + (s.terrainWet[0] - c[0]) * wv, c[1] + (s.terrainWet[1] - c[1]) * wv, c[2] + (s.terrainWet[2] - c[2]) * wv];
  }
  return c;
}

function bumpNormal(s: CpuScene, tr: Trace): Vec3 {
  if (tr.surf !== Surf.Prim) return tr.n;
  const q = s.prims[tr.prim];
  if (!q.bump) return tr.n;
  const [x, y, z] = tr.p;
  const a = q.bump * 0.6;
  const nx = fbm(x * 2.1 + 11, z * 2.1, 5, 3) - 0.5, ny = fbm(y * 2.1, x * 2.1 + 7, 6, 3) - 0.5, nz = fbm(z * 2.1 + 3, y * 2.1, 7, 3) - 0.5;
  return norm3(tr.n[0] + a * nx, tr.n[1] + a * ny, tr.n[2] + a * nz);
}

/** Direct sun + point lights + sky visibility at a diffuse surface point (illuminance, lux). */
function diffuseIrradiance(s: CpuScene, p: Vec3, n: Vec3, r1: number, r2: number): Vec3 {
  const o: Vec3 = [p[0] + n[0] * 0.02, p[1] + n[1] * 0.02, p[2] + n[2] * 0.02];
  let er = 0, eg = 0, eb = 0;
  const cosS = n[0] * s.sunDir[0] + n[1] * s.sunDir[1] + n[2] * s.sunDir[2];
  if (cosS > 0 && s.sunE > 0 && !occluded(s, o, s.sunDir)) {
    const e = s.sunE * cosS / Math.max(0.05, s.sunDir[1]); // sunE is on a horizontal plane
    er += e * s.sunColor[0]; eg += e * s.sunColor[1]; eb += e * s.sunColor[2];
  }
  // one cosine-weighted sky sample: E = pi * L_sky(dir) * visibility
  const phi = 2 * Math.PI * r1, cr = Math.sqrt(r2);
  const lx = Math.cos(phi) * cr, lz = Math.sin(phi) * cr, ly = Math.sqrt(Math.max(0, 1 - r2));
  const t = Math.abs(n[1]) < 0.9 ? norm3(n[2], 0, -n[0]) : norm3(0, -n[2], n[1]);
  const b: Vec3 = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]];
  const dir = norm3(t[0] * lx + b[0] * lz + n[0] * ly, t[1] * lx + b[1] * lz + n[1] * ly, t[2] * lx + b[2] * lz + n[2] * ly);
  if (dir[1] > -0.05 && !occluded(s, o, dir, 400)) {
    const L = skyRadiance(s, dir);
    er += Math.PI * L[0]; eg += Math.PI * L[1]; eb += Math.PI * L[2];
  }
  for (const l of s.lights) {
    const v: Vec3 = [l.pos[0] - p[0], l.pos[1] - p[1], l.pos[2] - p[2]];
    const d2 = v[0] * v[0] + v[1] * v[1] + v[2] * v[2], dl = Math.sqrt(d2);
    const c = (n[0] * v[0] + n[1] * v[1] + n[2] * v[2]) / dl;
    if (c <= 0 || occluded(s, o, [v[0] / dl, v[1] / dl, v[2] / dl], dl - 0.05)) continue;
    const e = (l.power * 12.5 * c) / (4 * Math.PI * d2); // prototype units: ~12.5 lm/W
    er += e * l.color[0]; eg += e * l.color[1]; eb += e * l.color[2];
  }
  return [er, eg, eb];
}

function shadeSurface(s: CpuScene, tr: Trace, r1: number, r2: number): Vec3 {
  const n = bumpNormal(s, tr);
  const a = albedoAt(s, tr);
  const e = diffuseIrradiance(s, tr.p, n, r1, r2);
  return [(a[0] * e[0]) / Math.PI, (a[1] * e[1]) / Math.PI, (a[2] * e[2]) / Math.PI];
}

function fog(s: CpuScene, c: Vec3, t: number, d: Vec3): Vec3 {
  if (!Number.isFinite(t)) return c;
  const f = 1 - Math.exp(-((s.fogDensity * t) ** 2)); // FogExp2 as in the viewport
  const sky = skyRadiance(s, [d[0], 0.05, d[2]]);
  return [c[0] + (sky[0] - c[0]) * f, c[1] + (sky[1] - c[1]) * f, c[2] + (sky[2] - c[2]) * f];
}

/** Radiance (lux/pi units, before exposure) along one camera ray. */
function radiance(s: CpuScene, o: Vec3, d: Vec3, r1: number, r2: number): Vec3 {
  const tr = trace(s, o, d, true);
  if (tr.surf === Surf.Sky) {
    const L = skyRadiance(s, d);
    const sd = d[0] * s.sunDir[0] + d[1] * s.sunDir[1] + d[2] * s.sunDir[2];
    if (sd > 0.99995 && s.sunE > 0) { const k = s.sunE * 2; return [L[0] + k * s.sunColor[0], L[1] + k * s.sunColor[1], L[2] + k * s.sunColor[2]]; }
    return L;
  }
  if (tr.surf !== Surf.Water) return fog(s, shadeSurface(s, tr, r1, r2), tr.t, d);
  // water: Schlick Fresnel reflection (one bounce, no further water) + attenuated bed
  const w = s.water!;
  const cosI = Math.abs(d[1]);
  const F = 0.02 + 0.98 * (1 - cosI) ** 5;
  const rd: Vec3 = [d[0], -d[1], d[2]];
  const ro: Vec3 = [tr.p[0], tr.p[1] + 1e-3, tr.p[2]];
  const rt = trace(s, ro, rd, false);
  const refl = rt.surf === Surf.Sky ? skyRadiance(s, rd) : shadeSurface(s, rt, r2, r1);
  const bt = trace(s, [tr.p[0], tr.p[1] - 1e-3, tr.p[2]], d, false);
  let bed: Vec3 = [0, 0, 0];
  if (bt.surf !== Surf.Sky) {
    const b = shadeSurface(s, bt, r1, r2);
    const depth = Math.max(0, w.level - bt.p[1]);
    const att = Math.exp(-depth * (0.25 + 1.6 * (1 - w.clarity)));
    const sc = s.skyE / Math.PI * 0.35; // in-scatter toward the water colour
    bed = [b[0] * att + w.color[0] * sc * (1 - att), b[1] * att + w.color[1] * sc * (1 - att), b[2] * att + w.color[2] * sc * (1 - att)];
  }
  const c: Vec3 = [F * refl[0] + (1 - F) * bed[0], F * refl[1] + (1 - F) * bed[1], F * refl[2] + (1 - F) * bed[2]];
  return fog(s, c, tr.t, d);
}

// ---------------------------------------------------------------- frame loop
/** Deterministic per-sample random numbers (hash of pixel, sample, frame, dimension). */
function rand(x: number, y: number, sIdx: number, frame: number, dim: number): number {
  let h = Math.imul(x, 0x8da6b343) ^ Math.imul(y, 0xd8163841) ^ Math.imul(sIdx + 1, 0xcb1ab31f) ^ Math.imul(frame + 7, 0x165667b1) ^ Math.imul(dim + 3, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

export interface CpuFrame {
  width: number;
  height: number;
  /** 8-bit sRGB RGBA, row-major from the top. */
  rgba: Uint8ClampedArray;
  /** Linear scene-referred RGB after exposure, before tone mapping (for metrics). */
  linear: Float32Array;
  frame: number;
  spp: number;
  cameraId: string | null;
  stats: { primitives: number; terrainResolution: number; ms: number; cameraBelowTerrain: boolean };
}

export function newFrame(s: CpuScene, spp: number): CpuFrame {
  return {
    width: s.width, height: s.height, rgba: new Uint8ClampedArray(s.width * s.height * 4), linear: new Float32Array(s.width * s.height * 3),
    frame: s.frame, spp, cameraId: s.cameraId, stats: { primitives: s.prims.length, terrainResolution: s.hfRes, ms: 0, cameraBelowTerrain: s.cameraBelowTerrain },
  };
}

/** Render rows [y0, y1) of a frame (lets the browser render in chunks between paints). */
export function renderRows(s: CpuScene, f: CpuFrame, y0: number, y1: number): void {
  const { width: W, height: H } = s;
  const spp = Math.max(1, Math.floor(f.spp));
  const g = s.grade;
  const expo = s.exposureScale * 2 ** g.exposure;
  for (let y = y0; y < y1; y++) {
    for (let x = 0; x < W; x++) {
      let r = 0, gg = 0, b = 0;
      for (let k = 0; k < spp; k++) {
        const jx = rand(x, y, k, s.frame, 0), jy = rand(x, y, k, s.frame, 1);
        const sx = ((x + jx) / W) * 2 - 1, sy = 1 - ((y + jy) / H) * 2;
        const px = sx * s.tanHalfV * s.aspect, py = sy * s.tanHalfV;
        let d = norm3(s.camFwd[0] + px * s.camRight[0] + py * s.camUp[0], s.camFwd[1] + px * s.camRight[1] + py * s.camUp[1], s.camFwd[2] + px * s.camRight[2] + py * s.camUp[2]);
        let o: Vec3 = s.camPos;
        if (s.aperture > 0) {
          // thin lens: focal point at the focus plane, origin on the aperture disc
          const fd = s.focus / (d[0] * s.camFwd[0] + d[1] * s.camFwd[1] + d[2] * s.camFwd[2]);
          const fp: Vec3 = [s.camPos[0] + d[0] * fd, s.camPos[1] + d[1] * fd, s.camPos[2] + d[2] * fd];
          const a = 2 * Math.PI * rand(x, y, k, s.frame, 4), rr = s.aperture * Math.sqrt(rand(x, y, k, s.frame, 5));
          o = [s.camPos[0] + s.camRight[0] * Math.cos(a) * rr + s.camUp[0] * Math.sin(a) * rr, s.camPos[1] + s.camRight[1] * Math.cos(a) * rr + s.camUp[1] * Math.sin(a) * rr, s.camPos[2] + s.camRight[2] * Math.cos(a) * rr + s.camUp[2] * Math.sin(a) * rr];
          d = norm3(fp[0] - o[0], fp[1] - o[1], fp[2] - o[2]);
        }
        const L = radiance(s, o, d, rand(x, y, k, s.frame, 2), rand(x, y, k, s.frame, 3));
        r += L[0]; gg += L[1]; b += L[2];
      }
      // exposure: radiance * pi gives the illuminance a white diffuser would need; scale by metered light
      let lr = (r / spp) * Math.PI * expo, lg = (gg / spp) * Math.PI * expo, lb = (b / spp) * Math.PI * expo;
      const i3 = (y * W + x) * 3;
      f.linear[i3] = lr; f.linear[i3 + 1] = lg; f.linear[i3 + 2] = lb;
      // grade: saturation, contrast (about 0.18), vignette
      const lum = 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
      lr = lum + (lr - lum) * g.saturation; lg = lum + (lg - lum) * g.saturation; lb = lum + (lb - lum) * g.saturation;
      const con = (v: number) => (v > 0 ? 0.18 * (v / 0.18) ** g.contrast : 0);
      const u = (x + 0.5) / W - 0.5, v = (y + 0.5) / H - 0.5;
      const vig = 1 - g.vignette * clamp((u * u + v * v) * 2.2, 0, 1);
      const i4 = (y * W + x) * 4;
      f.rgba[i4] = linToSrgb8(aces(con(lr) * vig));
      f.rgba[i4 + 1] = linToSrgb8(aces(con(lg) * vig));
      f.rgba[i4 + 2] = linToSrgb8(aces(con(lb) * vig));
      f.rgba[i4 + 3] = 255;
    }
  }
}

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

/** Render one frame synchronously. `stats.ms` is wall time on this machine (scene build + trace). */
export function renderFrame(p: Project, opts: CpuRenderOptions): CpuFrame {
  return renderFrameWith(p, opts);
}

/** Frames of the cut track whose camera is below the terrain surface (a preflight check). */
export function camerasBelowTerrain(p: Project, frames: number[]): number[] {
  const w = p.world;
  const terrain = p.order.some((id) => p.objects[id].kind === "terrain" && visibleInChain(p, id));
  if (!terrain) return [];
  return frames.filter((f) => { const v = cameraAt(p, f); return !!v && v.transform.position[1] < heightAt(w, v.transform.position[0], v.transform.position[2]); });
}

function renderFrameWith(p: Project, opts: CpuRenderOptions): CpuFrame {
  const t0 = now();
  const s = buildScene(p, opts);
  const f = newFrame(s, opts.spp ?? 1);
  renderRows(s, f, 0, s.height);
  f.stats.ms = now() - t0;
  return f;
}

// ---------------------------------------------------------------- PNG / ZIP encoding (no deps)
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
export function crc32(data: Uint8Array, crc = 0): number {
  let c = ~crc >>> 0;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 255] ^ (c >>> 8);
  return ~c >>> 0;
}
function adler32(data: Uint8Array): number {
  let a = 1, b = 0;
  for (let i = 0; i < data.length; i++) { a = (a + data[i]) % 65521; b = (b + a) % 65521; }
  return ((b << 16) | a) >>> 0;
}
function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
const u32 = (v: number) => new Uint8Array([(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]);
const le16 = (v: number) => new Uint8Array([v & 255, (v >>> 8) & 255]);
const le32 = (v: number) => new Uint8Array([v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]);

/** zlib stream with stored (uncompressed) deflate blocks — valid everywhere, no dependency. */
export function zlibStored(raw: Uint8Array): Uint8Array {
  const parts: Uint8Array[] = [new Uint8Array([0x78, 0x01])];
  for (let i = 0; i < raw.length || i === 0; i += 65535) {
    const chunk = raw.subarray(i, Math.min(raw.length, i + 65535));
    const last = i + 65535 >= raw.length ? 1 : 0;
    parts.push(new Uint8Array([last, chunk.length & 255, chunk.length >>> 8, ~chunk.length & 255, (~chunk.length >>> 8) & 255]), chunk);
    if (!raw.length) break;
  }
  parts.push(u32(adler32(raw)));
  return concat(parts);
}

/** 8-bit RGB PNG. `deflate` may be a real zlib compressor (e.g. node:zlib deflateSync). */
export function encodePNG(f: Pick<CpuFrame, "width" | "height" | "rgba">, deflate: (raw: Uint8Array) => Uint8Array = zlibStored): Uint8Array {
  const { width: W, height: H } = f;
  const raw = new Uint8Array(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0;
    for (let x = 0; x < W; x++) {
      const s = (y * W + x) * 4, d = y * (1 + W * 3) + 1 + x * 3;
      raw[d] = f.rgba[s]; raw[d + 1] = f.rgba[s + 1]; raw[d + 2] = f.rgba[s + 2];
    }
  }
  const chunk = (type: string, data: Uint8Array) => {
    const td = concat([new TextEncoder().encode(type), data]);
    return concat([u32(data.length), td, u32(crc32(td))]);
  };
  const ihdr = concat([u32(W), u32(H), new Uint8Array([8, 2, 0, 0, 0])]);
  return concat([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflate(raw)), chunk("IEND", new Uint8Array(0))]);
}

/** Minimal stored ZIP archive (for downloading a frame sequence from the browser). */
export function zipStored(files: { name: string; data: Uint8Array }[]): Uint8Array {
  const local: Uint8Array[] = [], central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const name = new TextEncoder().encode(f.name), crc = crc32(f.data);
    const head = concat([le32(0x04034b50), le16(20), le16(0), le16(0), le16(0), le16(0x21), le32(crc), le32(f.data.length), le32(f.data.length), le16(name.length), le16(0), name]);
    local.push(head, f.data);
    central.push(concat([le32(0x02014b50), le16(20), le16(20), le16(0), le16(0), le16(0), le16(0x21), le32(crc), le32(f.data.length), le32(f.data.length), le16(name.length), le16(0), le16(0), le16(0), le16(0), le32(0), le32(offset), name]));
    offset += head.length + f.data.length;
  }
  const cd = concat(central);
  return concat([...local, cd, le32(0x06054b50), le16(0), le16(0), le16(files.length), le16(files.length), le32(cd.length), le32(offset), le16(0)]);
}

/** Frame numbers to render for a shot or range: every `step`th frame plus the last one. */
export function framesToRender(start: number, end: number, step: number): number[] {
  const out: number[] = [];
  const s = Math.max(1, Math.floor(step));
  for (let f = start; f <= end; f += s) out.push(f);
  if (out[out.length - 1] !== end) out.push(end);
  return out;
}
