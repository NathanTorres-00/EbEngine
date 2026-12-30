// Deterministic procedural River Valley terrain shared by the viewport, scatter and tests.
// This is a prototype generator (value-noise fBm, a carved meandering channel and a cheap
// slope-based erosion term); it is not the EB Engine terrain system.
import type { ScatterComponent, WorldSettings } from "./types.ts";
import { clamp, deg, fbm, rng, smooth } from "./math.ts";

/** x coordinate of the river centreline at depth z (river runs along z). */
export function riverCenter(w: WorldSettings, z: number): number {
  const s = w.terrain.size;
  const m = w.river.meander;
  return m * (0.16 * s) * Math.sin((z / s) * Math.PI * 1.6 + w.seed * 0.37) * 0.5
    + m * (0.05 * s) * Math.sin((z / s) * Math.PI * 4.1 + 1.3);
}

export function distanceToRiver(w: WorldSettings, x: number, z: number): number {
  return Math.abs(x - riverCenter(w, z));
}

/** Terrain height in metres at world (x, z). */
export function heightAt(w: WorldSettings, x: number, z: number): number {
  const s = w.terrain.size;
  const u = x / s + 0.5, v = z / s + 0.5;
  const n = fbm(u * 4, v * 4, w.seed, 6, 0.48 + 0.1 * w.terrain.roughness);
  const ridge = 1 - Math.abs(2 * fbm(u * 2.2 + 7, v * 2.2 + 3, w.seed + 101, 4) - 1);
  const d = distanceToRiver(w, x, z);
  const valleyWidth = s * 0.18;
  const profile = smooth(clamp(d / valleyWidth, 0, 1)); // 0 at river, 1 on the valley walls
  const walls = w.terrain.height * (0.25 + 0.75 * profile) * (0.55 * n + 0.45 * ridge);
  // erosion softens high-frequency relief near the floor
  const eroded = walls * (1 - 0.35 * w.terrain.erosion * (1 - profile));
  let h = eroded + 1.5;
  if (w.river.enabled) {
    const half = w.river.width / 2;
    if (d < half * 2.2) {
      const t = clamp(d / (half * 2.2), 0, 1);
      const bed = w.water.level - w.river.depth * (1 - t * t);
      h = Math.min(h, bed + (h - bed) * smooth(t));
    }
  }
  return h;
}

/** Surface slope in degrees from central differences. */
export function slopeAt(w: WorldSettings, x: number, z: number, e = 0.5): number {
  const dx = (heightAt(w, x + e, z) - heightAt(w, x - e, z)) / (2 * e);
  const dz = (heightAt(w, x, z + e) - heightAt(w, x, z - e)) / (2 * e);
  return deg(Math.atan(Math.hypot(dx, dz)));
}

/** Heights on a res x res grid covering [-size/2, size/2]^2, row-major in z then x. */
export function heightfield(w: WorldSettings, res = w.terrain.resolution): Float32Array {
  const out = new Float32Array(res * res);
  const s = w.terrain.size;
  for (let j = 0; j < res; j++) {
    const z = -s / 2 + (s * j) / (res - 1);
    for (let i = 0; i < res; i++) out[j * res + i] = heightAt(w, -s / 2 + (s * i) / (res - 1), z);
  }
  return out;
}

export interface Instance {
  x: number;
  y: number;
  z: number;
  scale: number;
  yaw: number; // degrees
}

/** Deterministic scatter honoring slope limit and river clearance (rejection sampling). */
export function scatter(w: WorldSettings, c: ScatterComponent): Instance[] {
  const r = rng((c.seed * 2654435761) ^ (w.seed * 40503));
  const s = w.terrain.size * 0.92;
  const out: Instance[] = [];
  let attempts = 0;
  while (out.length < c.count && attempts < c.count * 30) {
    attempts++;
    const x = (r() - 0.5) * s, z = (r() - 0.5) * s;
    const d = distanceToRiver(w, x, z);
    if (w.river.enabled && d < w.river.width / 2 + c.riverClearance) continue;
    if (slopeAt(w, x, z) > c.slopeLimit) continue;
    const y = heightAt(w, x, z);
    if (y < w.water.level + 0.05) continue;
    // clustering: accept more often where low-frequency noise is high (forest patches)
    if (c.kind === "trees" && fbm(x / 40, z / 40, w.seed + 7, 3) < 0.42) continue;
    out.push({ x, y, z, scale: c.minScale + (c.maxScale - c.minScale) * r(), yaw: r() * 360 });
  }
  return out;
}
