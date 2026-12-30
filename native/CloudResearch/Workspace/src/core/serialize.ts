// Project serialization: versioned JSON, validation with referential integrity, migration
// hook and a read-only importer for EB 2.0 .ebproject files (objects and camera bookmarks).
import type { Project, SceneObject, Vec3 } from "./types.ts";
import { APP, SCHEMA, VERSION, emptyProject, makeMaterial, makeObject } from "./project.ts";

export function serialize(p: Project, now: Date = new Date()): string {
  const out = structuredClone(p);
  out.meta.modified = now.toISOString();
  out.meta.app = APP;
  return JSON.stringify(out, null, 1);
}

export class ProjectError extends Error {}

const isVec3 = (v: unknown): v is Vec3 => Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === "number" && Number.isFinite(x));

/** Validate a parsed project. Throws ProjectError listing every problem found. */
export function validate(doc: any): Project {
  const errs: string[] = [];
  if (!doc || typeof doc !== "object") throw new ProjectError("not a JSON object");
  if (doc.schema !== SCHEMA) errs.push(`schema must be "${SCHEMA}"`);
  if (typeof doc.version !== "number") errs.push("missing version");
  else if (doc.version > VERSION) errs.push(`project version ${doc.version} is newer than this prototype (${VERSION})`);
  for (const k of ["meta", "objects", "materials", "world", "light", "cinema", "animation", "simulate", "composite", "render"]) {
    if (!doc[k] || typeof doc[k] !== "object") errs.push(`missing section ${k}`);
  }
  if (!Array.isArray(doc.order)) errs.push("missing order");
  if (errs.length) throw new ProjectError(errs.join("; "));
  const ids = new Set(Object.keys(doc.objects));
  const seen = new Set<string>();
  for (const id of doc.order) {
    if (!ids.has(id)) errs.push(`order lists missing object ${id}`);
    if (seen.has(id)) errs.push(`order lists ${id} twice`);
    seen.add(id);
  }
  for (const id of ids) if (!seen.has(id)) errs.push(`object ${id} missing from order`);
  for (const [id, o] of Object.entries<any>(doc.objects)) {
    if (o.id !== id) errs.push(`object key ${id} has id ${o.id}`);
    if (typeof o.name !== "string") errs.push(`${id}: name`);
    if (!o.transform || !isVec3(o.transform.position) || !isVec3(o.transform.rotation) || !isVec3(o.transform.scale)) errs.push(`${id}: invalid transform`);
    if (o.parent !== null && !ids.has(o.parent)) errs.push(`${id}: parent ${o.parent} does not exist`);
    if (o.material !== null && !doc.materials[o.material]) errs.push(`${id}: material ${o.material} does not exist`);
    if (o.kind === "camera" && (!o.camera || !(o.camera.focal > 0) || !(o.camera.sensor > 0))) errs.push(`${id}: invalid camera lens`);
    // cycles
    const path = new Set([id]);
    for (let cur = o.parent; cur; cur = doc.objects[cur]?.parent) {
      if (path.has(cur)) { errs.push(`${id}: parent cycle`); break; }
      path.add(cur);
    }
  }
  if (!Array.isArray(doc.materialOrder)) errs.push("missing materialOrder");
  else for (const m of doc.materialOrder) if (!doc.materials[m]) errs.push(`materialOrder lists missing material ${m}`);
  const shotIds = new Set<string>();
  for (const s of doc.cinema.shots ?? []) {
    if (shotIds.has(s.id)) errs.push(`duplicate shot id ${s.id}`);
    shotIds.add(s.id);
    if (!doc.objects[s.camera]?.camera) errs.push(`shot ${s.id}: camera ${s.camera} is not a camera`);
    if (!(Number.isInteger(s.start) && Number.isInteger(s.end) && s.end >= s.start)) errs.push(`shot ${s.id}: bad range`);
  }
  if (doc.cinema.activeCamera !== null && !doc.objects[doc.cinema.activeCamera]?.camera) errs.push("activeCamera is not a camera");
  for (const t of doc.animation.tracks ?? []) {
    if (!ids.has(t.target)) errs.push(`track ${t.id}: target ${t.target} missing`);
    if (!Array.isArray(t.keys) || !t.keys.every((k: any) => Number.isFinite(k.frame) && Number.isFinite(k.value))) errs.push(`track ${t.id}: bad keys`);
  }
  if (!Number.isInteger(doc.nextId) || doc.nextId < 1) errs.push("nextId must be a positive integer");
  if (errs.length) throw new ProjectError(errs.slice(0, 20).join("; ") + (errs.length > 20 ? `; … ${errs.length - 20} more` : ""));
  return doc as Project;
}

/** Bring older documents to the current version. Version 1 is the first; nothing to do yet. */
export function migrate(doc: any): any {
  if (doc && doc.schema === SCHEMA && doc.version === 0) {
    doc.version = 1; // placeholder for the first real migration
  }
  return doc;
}

export function deserialize(text: string): Project {
  let doc: unknown;
  try { doc = JSON.parse(text); } catch (e) { throw new ProjectError(`not JSON: ${(e as Error).message}`); }
  const d = doc as any;
  if (d && d.version === 1 && Array.isArray(d.scene?.items) && Array.isArray(d.assets)) return importEB2(d);
  return validate(migrate(doc));
}

/** Import an EB 2.0 .ebproject (objects, transforms, simple materials, camera bookmarks).
 * Returns a new 3.0 project and records skipped fields in meta.template. Read-only on input. */
export function importEB2(doc: any): Project {
  const p = emptyProject(String(doc.scene?.name ?? "Imported 2.0 project"));
  p.meta.template = "imported-eb2";
  const kindMap: Record<string, { kind: SceneObject["kind"]; primitive?: any; light?: "point" | "spot" | "area" }> = {
    Box: { kind: "mesh", primitive: "box" }, Sphere: { kind: "mesh", primitive: "sphere" }, Cylinder: { kind: "mesh", primitive: "cylinder" },
    Plane: { kind: "mesh", primitive: "plane" }, Tree: { kind: "mesh", primitive: "tree" }, Group: { kind: "group" },
    Point: { kind: "light", light: "point" }, Spot: { kind: "light", light: "spot" }, Area: { kind: "light", light: "area" },
    Grass: { kind: "scatter" }, Flowers: { kind: "scatter" }, Scatter: { kind: "scatter" }, Model: { kind: "empty" }, Sculpt: { kind: "empty" },
  };
  const idMap = new Map<number, string>();
  const skipped = new Set<string>();
  for (const it of doc.scene.items) idMap.set(it.id, `obj${p.nextId++}`);
  for (const it of doc.scene.items) {
    const m = kindMap[it.kind] ?? { kind: "empty" as const };
    if (!kindMap[it.kind] || it.kind === "Model" || it.kind === "Sculpt") skipped.add(`${it.kind} geometry`);
    const o = makeObject(idMap.get(it.id)!, m.kind, String(it.name ?? it.kind), isVec3(it.position) ? it.position : [0, 0, 0]);
    if (isVec3(it.rotation)) o.transform.rotation = it.rotation.map((r: number) => (r * 180) / Math.PI) as Vec3;
    if (isVec3(it.scale)) o.transform.scale = it.scale;
    o.parent = it.parent != null && idMap.has(it.parent) ? idMap.get(it.parent)! : null;
    o.visible = it.visible !== false;
    if (o.mesh && m.primitive) o.mesh.primitive = m.primitive;
    if (o.light && m.light) o.light = { ...o.light, type: m.light, power: Number(it.power) || 35, temperature: Number(it.temperature) || 6500, cone: Number(it.angle) || 45 };
    if (m.kind === "mesh" || m.kind === "scatter") {
      const mid = `mat${p.nextId++}`;
      p.materials[mid] = makeMaterial(mid, `${o.name} material`, typeof it.color === "string" ? it.color : "#b1c2af",
        { roughness: Number(it.rough ?? 0.58), metallic: Number(it.metal ?? 0), transmission: Number(it.transmit ?? 0) });
      p.materialOrder.push(mid);
      o.material = mid;
      if (it.maps && Object.keys(it.maps).length) skipped.add("texture maps");
    }
    p.objects[o.id] = o;
    p.order.push(o.id);
  }
  (doc.bookmarks ?? []).forEach((b: any, i: number) => {
    // 2.0 pose: [x, y, z, yaw(rad), pitch(deg), fov(deg), ?, ?]
    const pose = b.pose ?? [];
    const id = `obj${p.nextId++}`;
    const c = makeObject(id, "camera", `Bookmark ${i + 1} · ${b.name ?? ""}`.trim(), [pose[0] ?? 0, pose[1] ?? 2, pose[2] ?? 10]);
    c.transform.rotation = [Number(pose[4]) || 0, -((Number(pose[3]) || 0) * 180) / Math.PI, 0];
    if (pose[5] > 0) c.camera!.focal = Math.round((36 * 9) / 32 / Math.tan((pose[5] * Math.PI) / 360) * 10) / 10;
    p.objects[id] = c;
    p.order.push(id);
    if (!p.cinema.activeCamera) p.cinema.activeCamera = id;
  });
  // 2.0 film: each shot becomes a camera (first key pose) + a shot with the same rig, and the
  // last key becomes keyframes at the shot's end. Pose = [x, y, z, yaw rad, pitch deg, ...];
  // rotation mapping (-pitch, -yaw) is an approximation recorded in the import note.
  const fps = 24;
  let cursor = 0;
  const rigMap: Record<string, "free" | "dolly" | "crane" | "orbit"> = { Free: "free", Dolly: "dolly", Crane: "crane", Orbit: "orbit" };
  for (const [i, sh] of (doc.film?.shots ?? []).entries()) {
    const keys = Array.isArray(sh.keys) ? sh.keys : [];
    if (!keys.length) continue;
    const first = keys[0], last = keys[keys.length - 1];
    const id = `obj${p.nextId++}`;
    const pose = first.pose ?? [];
    const c = makeObject(id, "camera", `${String(sh.name ?? "Shot " + (i + 1))} camera`, [pose[0] ?? 0, pose[1] ?? 2, pose[2] ?? 0]);
    c.transform.rotation = [-(Number(pose[4]) || 0), -((Number(pose[3]) || 0) * 180) / Math.PI, 0];
    const lens = first.lens ?? {};
    c.camera = { ...c.camera!, sensor: Number(lens.sensor) || 36, focal: Number(lens.mm) || 24, fstop: Number(lens.fstop) || 4, focus: Number(lens.focus) || 10, shutter: Number(lens.shutter) || 180 };
    p.objects[id] = c;
    p.order.push(id);
    const frames = Math.max(1, Math.round((Number(sh.duration) || 4) * fps));
    const shot = { id: `shot${p.nextId++}`, name: String(sh.name ?? `Shot ${i + 1}`), camera: id, start: cursor, end: cursor + frames - 1,
      rig: rigMap[sh.rig] ?? "free", rigAmount: Number(sh.amount) || 0, rigRadius: Number(sh.radius) || 10,
      ease: sh.ease === "Ease" ? "ease" : sh.ease === "Ease in" ? "ease-in" : sh.ease === "Ease out" ? "ease-out" : "linear",
      notes: "Imported from EB 2.0", color: ["#5aa7d8", "#7fc29b", "#d8a15a", "#b48ad6"][i % 4] } as const;
    p.cinema.shots.push({ ...shot });
    if (last !== first) {
      const lp = last.pose ?? [];
      const add = (path: string, a: number, b: number) => {
        if (a === b) return;
        p.animation.tracks.push({ id: `trk${p.nextId++}`, target: id, path, layer: "Imported",
          keys: [{ frame: shot.start, value: a, interp: "ease" }, { frame: shot.end, value: b, interp: "ease" }] });
      };
      for (let k = 0; k < 3; k++) add(`transform.position.${k}`, Number(pose[k]) || 0, Number(lp[k]) || 0);
      add("transform.rotation.1", c.transform.rotation[1], -((Number(lp[3]) || 0) * 180) / Math.PI);
      add("transform.rotation.0", c.transform.rotation[0], -(Number(lp[4]) || 0));
      add("camera.focal", c.camera.focal, Number(last.lens?.mm) || c.camera.focal);
      add("camera.focus", c.camera.focus, Number(last.lens?.focus) || c.camera.focus);
    }
    if (keys.length > 2) skipped.add("intermediate shot keys");
    cursor += frames;
    if (!p.cinema.activeCamera) p.cinema.activeCamera = id;
  }
  if (cursor > 0) p.animation.end = Math.max(p.animation.end, cursor - 1);
  if (doc.film?.shots?.length) skipped.add("2.0 colour timing and rotation sign conventions (approximated)");
  if ((doc.assets ?? []).length) skipped.add("embedded assets (not converted by the prototype)");
  p.meta.template = `imported-eb2; skipped: ${[...skipped].join(", ") || "nothing"}`;
  return validate(p);
}
