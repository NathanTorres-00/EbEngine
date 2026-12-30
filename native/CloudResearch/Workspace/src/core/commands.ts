// Built-in commands. Each is a named, reversible edit over the shared project; the UI,
// shortcuts, palette, Develop console and tests all go through these.
import type { Id, Key, Material, ObjectKind, Primitive, RenderJob, SceneObject, Shot, Track, Transform, Vec3 } from "./types.ts";
import type { CommandDef, Store, Tx } from "./store.ts";
import { makeMaterial, makeObject } from "./project.ts";
import { evaluateKeys, upsertKey } from "./animation.ts";
import { clampLens } from "./lens.ts";
import { estimateRender } from "./estimate.ts";

const SETTINGS_SECTIONS = ["world", "light", "cinema", "animation", "simulate", "composite", "render", "meta"] as const;
type Section = (typeof SETTINGS_SECTIONS)[number];

function need<T>(v: T | undefined | null, msg: string): T {
  if (v === undefined || v === null) throw new Error(msg);
  return v;
}

function obj(tx: Tx, id: Id): SceneObject {
  return need(tx.project.objects[id], `no object ${id}`);
}

function subtree(tx: Tx, ids: Id[]): Id[] {
  const out = new Set<Id>();
  const walk = (id: Id) => {
    if (out.has(id)) return;
    out.add(id);
    for (const c of tx.project.order) if (tx.project.objects[c]?.parent === id) walk(c);
  };
  ids.forEach(walk);
  return tx.project.order.filter((id) => out.has(id));
}

function removeObjects(tx: Tx, ids: Id[]): void {
  const p = tx.project;
  const all = new Set(subtree(tx, ids));
  // dependent data first: shots on deleted cameras, tracks on deleted objects, references
  for (let i = p.cinema.shots.length - 1; i >= 0; i--) if (all.has(p.cinema.shots[i].camera)) tx.splice(["cinema", "shots"], i, 1);
  for (let i = p.animation.tracks.length - 1; i >= 0; i--) if (all.has(p.animation.tracks[i].target)) tx.splice(["animation", "tracks"], i, 1);
  if (p.cinema.activeCamera && all.has(p.cinema.activeCamera)) tx.set(["cinema", "activeCamera"], null);
  for (const id of p.order) {
    const o = p.objects[id];
    if (!all.has(id) && o.camera?.focusTarget && all.has(o.camera.focusTarget)) tx.set(["objects", id, "camera", "focusTarget"], null);
  }
  for (let i = p.order.length - 1; i >= 0; i--) if (all.has(p.order[i])) tx.splice(["order"], i, 1);
  for (const id of all) tx.set(["objects", id], undefined);
}

const pathLabel = (path: (string | number)[]) => path.filter((x) => typeof x === "string").join(" ");

export const builtins: CommandDef[] = [
  // ------------------------------------------------------------ objects
  {
    id: "object.add", category: "Object", palette: false,
    label: (a: { kind?: ObjectKind; name?: string }) => `Add ${a?.name ?? a?.kind ?? "object"}`,
    run: (tx, a: { kind: ObjectKind; name?: string; primitive?: Primitive; position?: Vec3; rotation?: Vec3; parent?: Id | null; material?: Id | null; select?: boolean }) => {
      const id = tx.newId("obj");
      const o = makeObject(id, a.kind, a.name ?? defaultName(a.kind, a.primitive), a.position ?? [0, 0, 0]);
      if (a.rotation) o.transform.rotation = [...a.rotation] as Vec3;
      if (a.primitive && o.mesh) o.mesh.primitive = a.primitive;
      if (a.parent !== undefined) o.parent = a.parent;
      if (a.material !== undefined) o.material = a.material;
      tx.set(["objects", id], o);
      tx.push(["order"], id);
      if (a.select !== false) tx.select([id]);
      return id;
    },
  },
  {
    id: "object.delete", category: "Object", palette: true, shortcut: "Backspace",
    label: "Delete selection",
    enabled: (_p, s) => s.selection.length > 0,
    run: (tx, a: { ids?: Id[] }) => {
      const ids = a?.ids ?? tx.session.selection;
      if (!ids.length) throw new Error("nothing to delete");
      removeObjects(tx, ids);
      tx.select([]);
    },
  },
  {
    id: "object.duplicate", category: "Object", palette: true, shortcut: "Mod+D",
    label: "Duplicate selection",
    enabled: (_p, s) => s.selection.length > 0,
    run: (tx, a: { ids?: Id[]; offset?: Vec3 }) => {
      const ids = a?.ids ?? tx.session.selection;
      const off = a?.offset ?? [1, 0, 1];
      const map = new Map<Id, Id>();
      const all = subtree(tx, ids);
      for (const id of all) map.set(id, tx.newId("obj"));
      for (const id of all) {
        const src = structuredClone(tx.project.objects[id]);
        src.id = map.get(id)!;
        src.name = ids.includes(id) ? `${src.name} copy` : src.name;
        if (src.parent && map.has(src.parent)) src.parent = map.get(src.parent)!;
        if (ids.includes(id)) src.transform.position = src.transform.position.map((v, i) => v + off[i]) as Vec3;
        tx.set(["objects", src.id], src);
        tx.push(["order"], src.id);
      }
      tx.select(ids.map((i) => map.get(i)!));
      return ids.map((i) => map.get(i)!);
    },
  },
  {
    id: "object.rename", category: "Object",
    label: (a: { name?: string }) => `Rename to “${a?.name ?? ""}”`,
    run: (tx, a: { id: Id; name: string }) => {
      obj(tx, a.id);
      const name = a.name.trim();
      if (!name) throw new Error("name cannot be empty");
      tx.set(["objects", a.id, "name"], name);
    },
  },
  {
    id: "object.set", category: "Object",
    label: (a: { path?: (string | number)[] }) => `Set ${pathLabel(a?.path ?? [])}`,
    run: (tx, a: { id: Id; path: (string | number)[]; value: unknown }) => {
      const o = obj(tx, a.id);
      if (a.path[0] === "id" || a.path[0] === "parent") throw new Error("use object.reparent");
      let value = a.value;
      if (a.path[0] === "camera" && o.camera) {
        const lens = clampLens({ ...o.camera, [a.path[1] as string]: a.value } as any);
        value = (lens as any)[a.path[1] as string];
      }
      tx.set(["objects", a.id, ...a.path], value);
    },
  },
  {
    id: "object.transform", category: "Object",
    label: "Transform",
    run: (tx, a: { id: Id; transform: Partial<Transform> }) => {
      const o = obj(tx, a.id);
      if (o.locked) throw new Error(`${o.name} is locked`);
      for (const k of ["position", "rotation", "scale"] as const) {
        const v = a.transform[k];
        if (!v) continue;
        if (v.length !== 3 || !v.every(Number.isFinite)) throw new Error(`invalid ${k}`);
        tx.set(["objects", a.id, "transform", k], [...v]);
      }
    },
  },
  {
    id: "object.reparent", category: "Object",
    label: "Change parent",
    run: (tx, a: { id: Id; parent: Id | null }) => {
      obj(tx, a.id);
      if (a.parent) {
        obj(tx, a.parent);
        for (let cur: Id | null = a.parent; cur; cur = tx.project.objects[cur].parent) {
          if (cur === a.id) throw new Error("cannot parent an object to its own descendant");
        }
      }
      tx.set(["objects", a.id, "parent"], a.parent);
    },
  },
  {
    id: "object.toggleVisible", category: "Object", palette: true, shortcut: "H",
    label: "Toggle visibility",
    enabled: (_p, s) => s.selection.length > 0,
    run: (tx, a: { ids?: Id[] }) => {
      for (const id of a?.ids ?? tx.session.selection) tx.set(["objects", id, "visible"], !obj(tx, id).visible);
    },
  },
  {
    id: "object.group", category: "Object", palette: true, shortcut: "Mod+G",
    label: "Group selection",
    enabled: (_p, s) => s.selection.length > 0,
    run: (tx, a: { ids?: Id[]; name?: string }) => {
      const ids = a?.ids ?? tx.session.selection;
      const gid = tx.newId("obj");
      const parent = obj(tx, ids[0]).parent;
      tx.set(["objects", gid], makeObject(gid, "group", a?.name ?? "Group"));
      tx.set(["objects", gid, "parent"], parent);
      tx.push(["order"], gid);
      for (const id of ids) tx.set(["objects", id, "parent"], gid);
      tx.select([gid]);
      return gid;
    },
  },
  // ------------------------------------------------------------ materials
  {
    id: "material.add", category: "Material", palette: true,
    label: "New material",
    run: (tx, a: { name?: string; from?: Id; assignTo?: Id[] }) => {
      const id = tx.newId("mat");
      const base = a?.from ? need(tx.project.materials[a.from], "no material") : null;
      const m: Material = base ? { ...structuredClone(base), id, name: `${base.name} copy` } : makeMaterial(id, a?.name ?? "Material");
      if (a?.name) m.name = a.name;
      tx.set(["materials", id], m);
      tx.push(["materialOrder"], id);
      for (const o of a?.assignTo ?? []) tx.set(["objects", o, "material"], id);
      return id;
    },
  },
  {
    id: "material.set", category: "Material",
    label: (a: { key?: string }) => `Material ${a?.key ?? ""}`,
    run: (tx, a: { id: Id; key: keyof Material | (string | number)[]; value: unknown }) => {
      need(tx.project.materials[a.id], `no material ${a.id}`);
      const path = Array.isArray(a.key) ? a.key : [a.key];
      if (path[0] === "id") throw new Error("cannot change id");
      tx.set(["materials", a.id, ...path], a.value);
    },
  },
  {
    id: "material.assign", category: "Material",
    label: "Assign material",
    run: (tx, a: { ids?: Id[]; material: Id | null }) => {
      if (a.material) need(tx.project.materials[a.material], `no material ${a.material}`);
      for (const id of a.ids ?? tx.session.selection) tx.set(["objects", id, "material"], a.material);
    },
  },
  {
    id: "material.delete", category: "Material",
    label: "Delete material",
    run: (tx, a: { id: Id }) => {
      need(tx.project.materials[a.id], "no material");
      for (const id of tx.project.order) if (tx.project.objects[id].material === a.id) tx.set(["objects", id, "material"], null);
      tx.splice(["materialOrder"], tx.project.materialOrder.indexOf(a.id), 1);
      tx.set(["materials", a.id], undefined);
    },
  },
  // ------------------------------------------------------------ settings
  {
    id: "settings.set", category: "Settings",
    label: (a: { section?: string; path?: (string | number)[] }) => `${cap(a?.section ?? "")} ${pathLabel(a?.path ?? [])}`.trim(),
    run: (tx, a: { section: Section; path: (string | number)[]; value: unknown }) => {
      if (!SETTINGS_SECTIONS.includes(a.section)) throw new Error(`unknown settings section ${a.section}`);
      if (a.section === "render" && (a.path[0] === "queue" || a.path[0] === "history")) throw new Error("use render queue commands");
      if (tx.get([a.section, ...a.path.slice(0, -1)]) === undefined) throw new Error(`no setting ${a.section}.${a.path.join(".")}`);
      tx.set([a.section, ...a.path], a.value);
    },
  },
  // ------------------------------------------------------------ cinema
  {
    id: "camera.add", category: "Cinema", palette: true, shortcut: "Mod+Alt+C",
    label: "New camera from view",
    run: (tx, a: { name?: string; transform?: Transform; focal?: number }) => {
      const id = tx.newId("obj");
      const n = tx.project.order.filter((i) => tx.project.objects[i].kind === "camera").length;
      const o = makeObject(id, "camera", a?.name ?? `CAM ${String.fromCharCode(65 + (n % 26))}`, a?.transform?.position ?? [0, 2, 10]);
      if (a?.transform) o.transform = structuredClone(a.transform);
      if (a?.focal) o.camera!.focal = a.focal;
      const group = tx.project.order.find((i) => tx.project.objects[i].kind === "group" && tx.project.objects[i].name === "Cameras");
      o.parent = group ?? null;
      tx.set(["objects", id], o);
      tx.push(["order"], id);
      if (!tx.project.cinema.activeCamera) tx.set(["cinema", "activeCamera"], id);
      tx.select([id]);
      return id;
    },
  },
  {
    id: "camera.setActive", category: "Cinema",
    label: "Set active camera",
    run: (tx, a: { id: Id }) => {
      if (!obj(tx, a.id).camera) throw new Error("not a camera");
      tx.set(["cinema", "activeCamera"], a.id);
    },
  },
  {
    id: "shot.add", category: "Cinema", palette: true,
    label: "Add shot",
    run: (tx, a: { camera?: Id; start?: number; length?: number; name?: string }) => {
      const p = tx.project;
      const camera = a?.camera ?? (tx.session.selection.find((i) => p.objects[i]?.camera) ?? p.cinema.activeCamera);
      if (!camera || !p.objects[camera]?.camera) throw new Error("select a camera first");
      const last = p.cinema.shots.reduce((m, s) => Math.max(m, s.end), -1);
      const start = a?.start ?? last + 1;
      const end = start + (a?.length ?? 96) - 1;
      const palette = ["#5aa7d8", "#7fc29b", "#d8a15a", "#b48ad6", "#d8766e", "#6ec4c4"];
      const shot: Shot = { id: tx.newId("shot"), name: a?.name ?? `Shot ${p.cinema.shots.length + 1}`, camera, start, end,
        rig: "free", rigAmount: 0, rigRadius: 10, ease: "ease", notes: "", color: palette[p.cinema.shots.length % palette.length] };
      tx.push(["cinema", "shots"], shot);
      if (end > p.animation.end) tx.set(["animation", "end"], end);
      return shot.id;
    },
  },
  {
    id: "shot.set", category: "Cinema",
    label: (a: { key?: string }) => `Shot ${a?.key ?? ""}`,
    run: (tx, a: { id: Id; key: keyof Shot; value: unknown }) => {
      const i = tx.project.cinema.shots.findIndex((s) => s.id === a.id);
      if (i < 0) throw new Error("no shot");
      if (a.key === "id") throw new Error("cannot change id");
      const next = { ...tx.project.cinema.shots[i], [a.key]: a.value } as Shot;
      if (!(Number.isInteger(next.start) && Number.isInteger(next.end) && next.end >= next.start && next.start >= 0)) throw new Error("shot range must be whole frames with end >= start >= 0");
      if (a.key === "camera" && !tx.project.objects[a.value as Id]?.camera) throw new Error("not a camera");
      tx.set(["cinema", "shots", i, a.key], a.value);
      if (next.end > tx.project.animation.end) tx.set(["animation", "end"], next.end);
    },
  },
  {
    id: "shot.delete", category: "Cinema",
    label: "Delete shot",
    run: (tx, a: { id: Id }) => {
      const i = tx.project.cinema.shots.findIndex((s) => s.id === a.id);
      if (i < 0) throw new Error("no shot");
      tx.splice(["cinema", "shots"], i, 1);
    },
  },
  {
    id: "shot.ripple", category: "Cinema", palette: true,
    label: "Close gaps between shots",
    run: (tx) => {
      const shots = tx.project.cinema.shots.map((s, i) => ({ s, i })).sort((a, b) => a.s.start - b.s.start);
      let cursor = shots.length ? shots[0].s.start : 0;
      for (const { s, i } of shots) {
        const len = s.end - s.start;
        if (s.start !== cursor) { tx.set(["cinema", "shots", i, "start"], cursor); tx.set(["cinema", "shots", i, "end"], cursor + len); }
        cursor += len + 1;
      }
    },
  },
  // ------------------------------------------------------------ animation
  {
    id: "key.set", category: "Animate",
    label: (a: { path?: string }) => `Key ${a?.path ?? ""}`,
    run: (tx, a: { target: Id; path: string; frame: number; value?: number; interp?: Key["interp"]; layer?: string }) => {
      const o = obj(tx, a.target);
      const parts = a.path.split(".").map((s) => (/^\d+$/.test(s) ? Number(s) : s));
      const current = tx.get(["objects", a.target, ...parts]);
      const value = a.value ?? (typeof current === "number" ? current : NaN);
      if (!Number.isFinite(value)) throw new Error(`${o.name}.${a.path} is not numeric`);
      const tracks = tx.project.animation.tracks;
      const i = tracks.findIndex((t) => t.target === a.target && t.path === a.path);
      const key: Key = { frame: Math.round(a.frame), value, interp: a.interp ?? "ease" };
      if (i < 0) {
        const t: Track = { id: tx.newId("trk"), target: a.target, path: a.path, keys: [key], layer: a.layer ?? "Base" };
        tx.push(["animation", "tracks"], t);
      } else {
        tx.set(["animation", "tracks", i, "keys"], upsertKey(tracks[i].keys, key));
      }
    },
  },
  {
    id: "key.delete", category: "Animate",
    label: "Delete key",
    run: (tx, a: { target: Id; path: string; frame: number }) => {
      const tracks = tx.project.animation.tracks;
      const i = tracks.findIndex((t) => t.target === a.target && t.path === a.path);
      if (i < 0) throw new Error("no track");
      const keys = tracks[i].keys.filter((k) => k.frame !== Math.round(a.frame));
      if (keys.length === tracks[i].keys.length) throw new Error("no key at that frame");
      if (keys.length) tx.set(["animation", "tracks", i, "keys"], keys);
      else tx.splice(["animation", "tracks"], i, 1);
    },
  },
  {
    id: "key.transform", category: "Animate", palette: true, shortcut: "I",
    label: "Key transform of selection",
    enabled: (_p, s) => s.selection.length > 0,
    run: (tx, a: { ids?: Id[]; frame?: number }) => {
      const frame = a?.frame ?? tx.session.frame;
      for (const id of a?.ids ?? tx.session.selection) {
        const o = obj(tx, id);
        for (const k of ["position", "rotation"] as const) {
          for (let c = 0; c < 3; c++) {
            const path = `transform.${k}.${c}`;
            const tracks = tx.project.animation.tracks;
            const i = tracks.findIndex((t) => t.target === id && t.path === path);
            const key: Key = { frame: Math.round(frame), value: o.transform[k][c], interp: "ease" };
            if (i < 0) tx.push(["animation", "tracks"], { id: tx.newId("trk"), target: id, path, keys: [key], layer: "Base" } as Track);
            else tx.set(["animation", "tracks", i, "keys"], upsertKey(tracks[i].keys, key));
          }
        }
      }
    },
  },
  {
    id: "track.delete", category: "Animate",
    label: "Delete track",
    run: (tx, a: { id: Id }) => {
      const i = tx.project.animation.tracks.findIndex((t) => t.id === a.id);
      if (i < 0) throw new Error("no track");
      tx.splice(["animation", "tracks"], i, 1);
    },
  },
  {
    id: "anim.preset", category: "Animate",
    label: (a: { preset?: string }) => `Apply motion preset ${a?.preset ?? ""}`,
    run: (tx, a: { id: Id; preset: "bob" | "spin" | "drift"; start: number; length: number; amount?: number }) => {
      const o = obj(tx, a.id);
      const amt = a.amount ?? 1;
      const specs: Record<string, [string, number[]][]> = {
        bob: [["transform.position.1", [0, amt * 0.5, 0, amt * 0.5, 0].map((d) => o.transform.position[1] + d)]],
        spin: [["transform.rotation.1", [0, 90, 180, 270, 360].map((d) => o.transform.rotation[1] + d * amt)]],
        drift: [["transform.position.0", [0, 0.5, 1, 1.5, 2].map((d) => o.transform.position[0] + d * amt)]],
      };
      const spec = need(specs[a.preset], "unknown preset");
      for (const [path, values] of spec) {
        const keys: Key[] = values.map((v, i) => ({ frame: Math.round(a.start + (a.length * i) / (values.length - 1)), value: v, interp: a.preset === "spin" ? "linear" : "ease" }));
        const tracks = tx.project.animation.tracks;
        const i = tracks.findIndex((t) => t.target === a.id && t.path === path);
        if (i < 0) tx.push(["animation", "tracks"], { id: tx.newId("trk"), target: a.id, path, keys, layer: "Presets" } as Track);
        else tx.set(["animation", "tracks", i, "keys"], keys);
      }
    },
  },
  // ------------------------------------------------------------ simulate (operational state)
  {
    id: "sim.cache", category: "Simulate", undoable: false,
    label: "Update simulation cache",
    run: (tx, a: { key: string; status: "empty" | "valid" | "stale" | "building"; frames?: number; inputs?: string; builtAt?: string | null }) => {
      const prev = tx.project.simulate.caches[a.key];
      tx.set(["simulate", "caches", a.key], {
        status: a.status, frames: a.frames ?? prev?.frames ?? 0, inputs: a.inputs ?? prev?.inputs ?? "", builtAt: a.builtAt ?? prev?.builtAt ?? null,
      });
    },
  },
  // ------------------------------------------------------------ render queue (operational state)
  {
    id: "render.enqueue", category: "Render", undoable: false, palette: true,
    label: "Add render job",
    run: (tx, a: { name?: string; shot?: Id | null; start?: number; end?: number }) => {
      const p = tx.project, r = p.render;
      const shot = a?.shot ? p.cinema.shots.find((s) => s.id === a.shot) ?? null : null;
      const start = a?.start ?? shot?.start ?? p.animation.start;
      const end = a?.end ?? shot?.end ?? p.animation.end;
      const spp = r.mode === "path" ? r.spp.path : r.spp.hybrid;
      const est = estimateRender({ mode: r.mode, width: r.width, height: r.height, frames: end - start + 1, spp });
      const job: RenderJob = {
        id: tx.newId("job"), name: a?.name ?? (shot ? shot.name : p.meta.name), mode: r.mode, width: r.width, height: r.height, fps: r.fps,
        start, end, spp, shot: shot?.id ?? null, status: "queued", progress: 0, estimateSeconds: est.seconds,
        estimateBasis: `${est.label}: ${est.basis}`, createdAt: new Date().toISOString(), finishedAt: null,
      };
      tx.push(["render", "queue"], job);
      return job.id;
    },
  },
  {
    id: "render.job", category: "Render", undoable: false,
    label: "Update render job",
    run: (tx, a: { id: Id; patch: Partial<RenderJob> }) => {
      const q = tx.project.render.queue;
      const i = q.findIndex((j) => j.id === a.id);
      if (i < 0) throw new Error("no job");
      for (const [k, v] of Object.entries(a.patch)) if (k !== "id") tx.set(["render", "queue", i, k], v);
      const j = tx.project.render.queue[i];
      if (j.status === "done" || j.status === "cancelled" || j.status === "failed") {
        tx.splice(["render", "queue"], i, 1);
        tx.splice(["render", "history"], 0, 0, [j]);
      }
    },
  },
  {
    id: "render.clearHistory", category: "Render", undoable: false,
    label: "Clear export history",
    run: (tx) => { tx.set(["render", "history"], []); },
  },
  // ------------------------------------------------------------ project
  {
    id: "project.rename", category: "Project",
    label: "Rename project",
    run: (tx, a: { name: string }) => {
      if (!a.name.trim()) throw new Error("name cannot be empty");
      tx.set(["meta", "name"], a.name.trim());
    },
  },
];

function cap(s: string): string { return s ? s[0].toUpperCase() + s.slice(1) : s; }

function defaultName(kind: ObjectKind, primitive?: Primitive): string {
  if (kind === "mesh") return cap(primitive ?? "box");
  return cap(kind);
}

export function registerBuiltins(store: Store): void {
  for (const c of builtins) store.register(c);
}

/** Value of an animated numeric property at a frame, falling back to the stored value. */
export function animatedValue(store: Store, target: Id, path: string, frame: number): number | undefined {
  const t = store.project.animation.tracks.find((x) => x.target === target && x.path === path);
  return t ? evaluateKeys(t.keys, frame) : undefined;
}
