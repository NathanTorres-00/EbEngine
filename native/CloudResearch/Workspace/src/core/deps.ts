// Derived-data dependency graph. Each node hashes exactly the project inputs it depends on;
// a cache is valid only while its stored input hash matches. This is the real invalidation
// logic of the prototype; building a cache is simulated (no solver runs).
import type { Project } from "./types.ts";
import { stableHash } from "./math.ts";

export interface DepNode {
  key: string;
  label: string;
  kind: "geometry" | "simulation" | "lighting";
  dependsOn: string[];
  inputs: (p: Project) => unknown;
  frames: (p: Project) => number; // 0 = not time dependent
  simulated: true;
}

const scatters = (p: Project, kind?: string) =>
  p.order.map((id) => p.objects[id]).filter((o) => o.kind === "scatter" && o.scatter && (!kind || o.scatter.kind === kind))
    .map((o) => ({ id: o.id, s: o.scatter, visible: o.visible }));

export const GRAPH: DepNode[] = [
  { key: "terrain", label: "Terrain heightfield", kind: "geometry", dependsOn: [], simulated: true,
    inputs: (p) => ({ seed: p.world.seed, t: p.world.terrain }), frames: () => 0 },
  { key: "river", label: "River channel + flow field", kind: "geometry", dependsOn: ["terrain"], simulated: true,
    inputs: (p) => ({ r: p.world.river, w: p.world.water }), frames: () => 0 },
  { key: "scatter", label: "Vegetation & rock placement", kind: "geometry", dependsOn: ["terrain", "river"], simulated: true,
    inputs: (p) => scatters(p), frames: () => 0 },
  { key: "water", label: "Water simulation cache", kind: "simulation", dependsOn: ["river"], simulated: true,
    inputs: (p) => ({ flow: p.world.river.flow, wind: p.world.weather.wind, dir: p.world.weather.windDirection, sub: p.simulate.substeps, range: [p.animation.start, p.animation.end] }),
    frames: (p) => p.animation.end - p.animation.start + 1 },
  { key: "wind", label: "Vegetation wind cache", kind: "simulation", dependsOn: ["scatter"], simulated: true,
    inputs: (p) => ({ wind: p.world.weather.wind, dir: p.world.weather.windDirection, resp: p.simulate.windResponse, range: [p.animation.start, p.animation.end] }),
    frames: (p) => p.animation.end - p.animation.start + 1 },
  { key: "probes", label: "Lighting probes", kind: "lighting", dependsOn: ["terrain", "scatter"], simulated: true,
    inputs: (p) => ({ l: p.light, gi: p.light.gi }), frames: () => 0 },
];

export function nodeHash(p: Project, key: string, memo = new Map<string, string>()): string {
  if (memo.has(key)) return memo.get(key)!;
  const n = GRAPH.find((g) => g.key === key);
  if (!n) throw new Error(`unknown dependency ${key}`);
  const h = stableHash([n.inputs(p), n.dependsOn.map((d) => nodeHash(p, d, memo))]);
  memo.set(key, h);
  return h;
}

export type DepStatus = "valid" | "stale" | "empty" | "building";

export function status(p: Project, key: string, memo = new Map<string, string>()): DepStatus {
  const c = p.simulate.caches[key];
  if (!c || c.status === "empty") return "empty";
  if (c.status === "building") return "building";
  return c.inputs === nodeHash(p, key, memo) ? "valid" : "stale";
}

export function report(p: Project): { key: string; label: string; kind: string; status: DepStatus; hash: string; dependsOn: string[]; frames: number }[] {
  const memo = new Map<string, string>();
  return GRAPH.map((n) => ({ key: n.key, label: n.label, kind: n.kind, status: status(p, n.key, memo), hash: nodeHash(p, n.key, memo), dependsOn: n.dependsOn, frames: n.frames(p) }));
}

/** Keys whose caches change status when `key` is rebuilt or invalidated (transitive dependants). */
export function dependants(key: string): string[] {
  const out = new Set<string>();
  const walk = (k: string) => { for (const n of GRAPH) if (n.dependsOn.includes(k) && !out.has(n.key)) { out.add(n.key); walk(n.key); } };
  walk(key);
  return [...out];
}
