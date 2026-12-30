// Keyframe evaluation, camera rigs and shot lookup. Pure functions over the project.
import type { Interp, Key, Lens, Project, SceneObject, Shot, Track, Transform, Vec3 } from "./types.ts";
import { clamp, lerp, rad, smooth } from "./math.ts";
import { getPath } from "./ops.ts";

export function ease(t: number, mode: Shot["ease"] | Interp): number {
  t = clamp(t, 0, 1);
  switch (mode) {
    case "ease": case "bezier": return smooth(t);
    case "ease-in": return t * t;
    case "ease-out": return t * (2 - t);
    case "step": return t >= 1 ? 1 : 0;
    default: return t;
  }
}

/** Value of a key list at a (fractional) frame; holds the first/last key outside the range. */
export function evaluateKeys(keys: Key[], frame: number): number | undefined {
  if (!keys.length) return undefined;
  if (frame <= keys[0].frame) return keys[0].value;
  const last = keys[keys.length - 1];
  if (frame >= last.frame) return last.value;
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1].frame <= frame) i++;
  const a = keys[i], b = keys[i + 1];
  const t = (frame - a.frame) / (b.frame - a.frame);
  return lerp(a.value, b.value, ease(t, a.interp));
}

/** Insert or replace a key, keeping the list sorted by frame. Returns a new list. */
export function upsertKey(keys: Key[], key: Key): Key[] {
  const out = keys.filter((k) => k.frame !== key.frame);
  out.push(key);
  out.sort((a, b) => a.frame - b.frame);
  return out;
}

export function tracksFor(p: Project, target: string): Track[] {
  return p.animation.tracks.filter((t) => t.target === target);
}

/** Object with animation tracks applied at `frame` (a deep copy; the project is untouched). */
export function evaluateObject(p: Project, id: string, frame: number): SceneObject {
  const o = structuredClone(p.objects[id]);
  for (const t of tracksFor(p, id)) {
    const v = evaluateKeys(t.keys, frame);
    if (v === undefined) continue;
    const parts = t.path.split(".").map((s) => (/^\d+$/.test(s) ? Number(s) : s));
    const parent = getPath(o, parts.slice(0, -1)) as any;
    if (parent && typeof parent === "object") parent[parts[parts.length - 1] as any] = v;
  }
  return o;
}

export function shotAt(p: Project, frame: number): Shot | null {
  return p.cinema.shots.find((s) => frame >= s.start && frame <= s.end) ?? null;
}

export function sequenceRange(p: Project): { start: number; end: number } {
  if (!p.cinema.shots.length) return { start: p.animation.start, end: p.animation.end };
  return { start: Math.min(...p.cinema.shots.map((s) => s.start)), end: Math.max(...p.cinema.shots.map((s) => s.end)) };
}

export const forward = (rotDeg: Vec3): Vec3 => {
  const yaw = rad(rotDeg[1]), pitch = rad(rotDeg[0]);
  return [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
};

/** Apply a shot's procedural rig to an evaluated camera transform. */
export function applyRig(t: Transform, shot: Shot, frame: number): Transform {
  const span = Math.max(1, shot.end - shot.start);
  const u = ease((frame - shot.start) / span, shot.ease);
  const out: Transform = { position: [...t.position] as Vec3, rotation: [...t.rotation] as Vec3, scale: [...t.scale] as Vec3 };
  if (shot.rig === "dolly") {
    const f = forward(t.rotation);
    const d = shot.rigAmount * u;
    out.position = [t.position[0] + f[0] * d, t.position[1] + f[1] * d, t.position[2] + f[2] * d];
  } else if (shot.rig === "crane") {
    out.position[1] += shot.rigAmount * u;
  } else if (shot.rig === "orbit") {
    const f = forward([0, t.rotation[1], 0]);
    const pivot: Vec3 = [t.position[0] + f[0] * shot.rigRadius, t.position[1], t.position[2] + f[2] * shot.rigRadius];
    const a = rad(shot.rigAmount * u);
    const dx = t.position[0] - pivot[0], dz = t.position[2] - pivot[2];
    out.position = [pivot[0] + dx * Math.cos(a) + dz * Math.sin(a), t.position[1], pivot[2] - dx * Math.sin(a) + dz * Math.cos(a)];
    out.rotation[1] = t.rotation[1] + shot.rigAmount * u;
  }
  return out;
}

export interface CameraView {
  camera: string;
  transform: Transform;
  lens: Lens;
  shot: Shot | null;
}

/** The camera the cut track shows at `frame` (or a named camera), with tracks and its shot rig. */
export function cameraAt(p: Project, frame: number, cameraId?: string): CameraView | null {
  let shot: Shot | null;
  let id: string | null;
  if (cameraId) {
    id = cameraId;
    shot = p.cinema.shots.find((s) => s.camera === cameraId && frame >= s.start && frame <= s.end) ?? null;
  } else {
    shot = shotAt(p, frame);
    id = shot?.camera ?? p.cinema.activeCamera;
  }
  if (!id || !p.objects[id] || !p.objects[id].camera) return null;
  const o = evaluateObject(p, id, frame);
  return { camera: id, transform: shot ? applyRig(o.transform, shot, frame) : o.transform, lens: o.camera!, shot };
}

/** Sampled camera positions over a shot, for drawing the camera path. */
export function cameraPath(p: Project, shot: Shot, samples = 48): Vec3[] {
  const pts: Vec3[] = [];
  for (let i = 0; i <= samples; i++) {
    const f = shot.start + ((shot.end - shot.start) * i) / samples;
    const o = evaluateObject(p, shot.camera, f);
    pts.push(applyRig(o.transform, shot, f).position);
  }
  return pts;
}
