// Project factories and templates.
import type { Id, Material, ObjectKind, Project, SceneObject, Shot, Vec3 } from "./types.ts";
import { defaultLens } from "./lens.ts";
import { GRAPH, nodeHash } from "./deps.ts";
import { heightAt, riverCenter } from "./terrain.ts";

export const SCHEMA = "eb.project" as const;
export const VERSION = 1;
export const APP = "EB Engine 3.0 workspace prototype";

export function newId(p: Project, prefix: string): Id {
  const id = `${prefix}${p.nextId}`;
  p.nextId += 1;
  return id;
}

export function makeObject(id: Id, kind: ObjectKind, name: string, position: Vec3 = [0, 0, 0]): SceneObject {
  const o: SceneObject = {
    id, name, kind, parent: null,
    transform: { position: [...position] as Vec3, rotation: [0, 0, 0], scale: [1, 1, 1] },
    visible: true, locked: false, material: null, tags: [],
  };
  if (kind === "mesh") o.mesh = { primitive: "box", segments: 16, bevel: 0, subdivision: 0, modifiers: [] };
  if (kind === "camera") o.camera = defaultLens();
  if (kind === "light") o.light = { type: "point", power: 800, temperature: 3200, radius: 0.2, cone: 45 };
  if (kind === "scatter") o.scatter = { kind: "trees", count: 120, seed: 1, minScale: 0.7, maxScale: 1.4, slopeLimit: 32, riverClearance: 3 };
  return o;
}

export function makeMaterial(id: Id, name: string, baseColor = "#8c8f88", over: Partial<Material> = {}): Material {
  return {
    id, name, baseColor, roughness: 0.6, metallic: 0, specular: 0.5, transmission: 0, subsurface: 0,
    wetness: 0, emission: 0, displacement: 0, opacity: 1, layers: [], procedural: "none", proceduralScale: 1, ...over,
  };
}

export function emptyProject(name = "Untitled"): Project {
  const now = new Date(0).toISOString();
  return {
    schema: SCHEMA, version: VERSION,
    meta: { name, created: now, modified: now, app: APP, template: "empty" },
    objects: {}, order: [], materials: {}, materialOrder: [],
    world: {
      seed: 7,
      terrain: { size: 240, height: 34, roughness: 0.55, erosion: 0.5, resolution: 129 },
      river: { enabled: false, width: 9, depth: 2.2, meander: 0.8, flow: 1.2 },
      water: { level: 0.4, clarity: 0.7 },
      weather: { wind: 0.3, windDirection: 220, cloud: 0.25, rain: 0, fog: 0.15 },
    },
    light: {
      timeOfDay: 10.5, dayOfYear: 172, latitude: 46, northOffset: 0, sunIntensity: 1, skyIntensity: 1,
      exposure: 14, autoExposure: true, turbidity: 2.5, shadows: true, gi: "probes",
    },
    cinema: { activeCamera: null, shots: [], guides: { thirds: true, center: false, safe: false, golden: false, aspect: "16:9" }, previewInCamera: false },
    animation: { fps: 24, start: 0, end: 287, tracks: [], layers: ["Base"], loop: true },
    simulate: { caches: {}, substeps: 4, windResponse: 0.6 },
    composite: { exposure: 0, contrast: 1, saturation: 1, temperature: 0, tint: 0, lift: 0, gamma: 1, gain: 1, vignette: 0.15, grain: 0.05, bloom: 0.2, lut: "none", compare: false },
    render: {
      mode: "hybrid", viewportMode: "realtime", viewportQuality: 1, width: 3840, height: 2160, fps: 24,
      spp: { hybrid: 10, path: 256 }, denoise: true, preset: "final", format: "exr-sequence", queue: [], history: [],
    },
    nextId: 1,
  };
}

/** Add an object to a project (used by templates; commands use the reversible path). */
function put(p: Project, o: SceneObject): SceneObject {
  p.objects[o.id] = o;
  p.order.push(o.id);
  return o;
}

function putMat(p: Project, m: Material): Material {
  p.materials[m.id] = m;
  p.materialOrder.push(m.id);
  return m;
}

export function riverValleyProject(): Project {
  const p = emptyProject("River Valley");
  p.meta.template = "river-valley";
  p.world.river.enabled = true;
  const mGrass = putMat(p, makeMaterial(newId(p, "mat"), "Valley Ground", "#56683a", { roughness: 0.85, procedural: "strata", proceduralScale: 2,
    layers: [{ id: "lay1", name: "Rock on slopes", mask: "slope", amount: 0.7, color: "#7b7466", roughness: 0.75 },
             { id: "lay2", name: "Wet bank", mask: "wetness", amount: 0.5, color: "#3b3a2f", roughness: 0.3 }] }));
  const mWater = putMat(p, makeMaterial(newId(p, "mat"), "River Water", "#2d5562", { roughness: 0.05, transmission: 0.85, specular: 0.5 }));
  const mStone = putMat(p, makeMaterial(newId(p, "mat"), "Wet Stone", "#6f6b63", { roughness: 0.45, wetness: 0.6, procedural: "noise" }));
  const mBark = putMat(p, makeMaterial(newId(p, "mat"), "Conifer", "#2f4a2c", { roughness: 0.8, subsurface: 0.25, procedural: "bark" }));
  const mMoss = putMat(p, makeMaterial(newId(p, "mat"), "Moss", "#4f6a2a", { roughness: 0.95, subsurface: 0.15, procedural: "moss" }));

  const env = put(p, makeObject(newId(p, "obj"), "group", "Environment"));
  const terrain = put(p, makeObject(newId(p, "obj"), "terrain", "Terrain"));
  terrain.parent = env.id; terrain.material = mGrass.id; terrain.locked = true;
  const river = put(p, makeObject(newId(p, "obj"), "water", "River"));
  river.parent = env.id; river.material = mWater.id;
  river.sim = { type: "water", enabled: true, mass: 1, drag: 0.1 };
  const forest = put(p, makeObject(newId(p, "obj"), "scatter", "Conifer Forest"));
  forest.parent = env.id; forest.material = mBark.id;
  forest.scatter = { kind: "trees", count: 160, seed: 11, minScale: 0.7, maxScale: 1.5, slopeLimit: 30, riverClearance: 5 };
  forest.sim = { type: "wind", enabled: true, mass: 1, drag: 0.5 };
  const rocks = put(p, makeObject(newId(p, "obj"), "scatter", "Bank Rocks"));
  rocks.parent = env.id; rocks.material = mStone.id;
  rocks.scatter = { kind: "rocks", count: 70, seed: 23, minScale: 0.3, maxScale: 1.3, slopeLimit: 40, riverClearance: 0.5 };
  const meadow = put(p, makeObject(newId(p, "obj"), "scatter", "Lupine Meadow"));
  meadow.parent = env.id; meadow.material = mMoss.id;
  meadow.scatter = { kind: "meadow", count: 220, seed: 5, minScale: 0.6, maxScale: 1.1, slopeLimit: 18, riverClearance: 2 };

  // Placement follows the generated terrain (round two: the round-one cameras sat inside the
  // valley walls and the crane went underground — found by the CPU preview renderer).
  const ground = (x: number, z: number) => heightAt(p.world, x, z);
  const rc = (z: number) => riverCenter(p.world, z);
  const hero = put(p, makeObject(newId(p, "obj"), "group", "Hero Set"));
  const bx = rc(20) + 6.5, bz = 20;
  const boulder = put(p, makeObject(newId(p, "obj"), "mesh", "Boulder", [bx, ground(bx, bz) - 0.3, bz]));
  boulder.parent = hero.id; boulder.material = mStone.id;
  boulder.mesh = { primitive: "rock", segments: 24, bevel: 0, subdivision: 1, modifiers: [{ id: "mod1", type: "noise", enabled: true, amount: 0.35 }] };
  boulder.transform.scale = [2.2, 1.4, 1.8];
  const px = rc(14) + 9, pz = 14;
  const pine = put(p, makeObject(newId(p, "obj"), "mesh", "Lone Pine", [px, ground(px, pz) - 0.1, pz]));
  pine.parent = hero.id; pine.material = mBark.id;
  pine.mesh = { primitive: "tree", segments: 12, bevel: 0, subdivision: 0, modifiers: [] };
  pine.transform.scale = [1.6, 1.6, 1.6];

  const cams = put(p, makeObject(newId(p, "obj"), "group", "Cameras"));
  const mk = (name: string, pos: Vec3, rot: Vec3, focal: number, fstop: number, focus: number) => {
    const c = put(p, makeObject(newId(p, "obj"), "camera", name, pos));
    c.parent = cams.id;
    c.transform.rotation = rot;
    c.camera = { ...c.camera!, focal, fstop, focus };
    return c;
  };
  // A: high above the far end of the valley looking down its length, craning up 12 m
  const camA = mk("CAM A · Valley Wide", [rc(95), 22, 95], [-14, 0, 0], 24, 8, 60);
  // B: low over the water, aimed down the river toward the next bend, dollying 10 m
  const bz0 = 58, bAim = 40;
  const byaw = (Math.atan2(-(rc(bAim) - rc(bz0)), bz0 - bAim) * 180) / Math.PI;
  const camB = mk("CAM B · River Low", [rc(bz0), 2.2, bz0], [-3, byaw, 0], 50, 2.8, 14);
  // C: over the river 12 m from the boulder, orbiting it by 50 degrees
  const cyaw = -60, cr = 12;
  const cf: Vec3 = [-Math.sin((cyaw * Math.PI) / 180), 0, -Math.cos((cyaw * Math.PI) / 180)];
  const cpx = bx - cf[0] * cr, cpz = bz - cf[2] * cr;
  // height: 2.5 m above the highest ground the 50-degree orbit passes over, pitched at the boulder
  const orbit = -50;
  let cy = 3.5;
  for (let i = 0; i <= 20; i++) {
    const a = ((orbit * i) / 20) * (Math.PI / 180), dx = cpx - bx, dz = cpz - bz;
    cy = Math.max(cy, ground(bx + dx * Math.cos(a) + dz * Math.sin(a), bz - dx * Math.sin(a) + dz * Math.cos(a)) + 2.5);
  }
  const cpitch = (-Math.atan2(cy - (ground(bx, bz) + 0.8), cr) * 180) / Math.PI;
  const camC = mk("CAM C · Boulder Orbit", [cpx, cy, cpz], [cpitch, cyaw, 0], 35, 4, 12);
  camB.camera!.focusTarget = boulder.id;
  p.cinema.activeCamera = camA.id;
  const shot = (name: string, camera: Id, start: number, end: number, rig: Shot["rig"], amount: number, color: string): Shot => ({
    id: newId(p, "shot"), name, camera, start, end, rig, rigAmount: amount, rigRadius: cr, ease: "ease", notes: "", color,
  });
  p.cinema.shots = [
    shot("Valley reveal", camA.id, 0, 95, "crane", 12, "#5aa7d8"),
    shot("Along the river", camB.id, 96, 191, "dolly", 10, "#7fc29b"),
    shot("Boulder orbit", camC.id, 192, 287, "orbit", orbit, "#d8a15a"),
  ];
  const fx = rc(12) + 7, fz = 12;
  const sun = put(p, makeObject(newId(p, "obj"), "light", "Campfire Practical", [fx, ground(fx, fz) + 0.6, fz]));
  sun.light = { type: "point", power: 400, temperature: 1900, radius: 0.4, cone: 60 };
  sun.visible = false;
  // the template ships with its derived data marked valid, so the first edit shows what it invalidates
  const memo = new Map<string, string>();
  for (const n of GRAPH) p.simulate.caches[n.key] = { status: "valid", frames: n.frames(p), inputs: nodeHash(p, n.key, memo), builtAt: null };
  return p;
}

export const TEMPLATES: Record<string, { label: string; make: () => Project }> = {
  "river-valley": { label: "River Valley", make: riverValleyProject },
  empty: { label: "Empty project", make: () => emptyProject("Untitled") },
};

export function childrenOf(p: Project, parent: Id | null): Id[] {
  return p.order.filter((id) => p.objects[id] && p.objects[id].parent === parent);
}

export function descendants(p: Project, id: Id): Id[] {
  const out: Id[] = [];
  const walk = (x: Id) => { for (const c of childrenOf(p, x)) { out.push(c); walk(c); } };
  walk(id);
  return out;
}

export function isAncestor(p: Project, maybeAncestor: Id, id: Id): boolean {
  for (let cur = p.objects[id]?.parent ?? null; cur; cur = p.objects[cur]?.parent ?? null) {
    if (cur === maybeAncestor) return true;
  }
  return false;
}
