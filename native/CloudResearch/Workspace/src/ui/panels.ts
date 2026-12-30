// Shared panels: hierarchy, assets, inspector, history, timeline, dependencies, console,
// diagnostics. Workspace-specific panels are registered in workspaces.ts.
import { h, clear, svg, fmtNum, toast } from "./dom.ts";
import { icon } from "./icons.ts";
import type { App } from "./app.ts";
import type { StoreEvent } from "../core/store.ts";
import type { Id, SceneObject, Vec3 } from "../core/types.ts";
import { numberField, vec3Field, selectField, toggleField, colorField, textField, readout, section, badge, binder, segmented, type Phase } from "./fields.ts";
import { childrenOf } from "../core/project.ts";
import { FILMBACKS, FOCAL_PRESETS, FSTOP_STOPS, depthOfField, hyperfocal, verticalFov, horizontalFov, cameraEV100, exposureTime, timecode } from "../core/lens.ts";
import { evaluateKeys, sequenceRange } from "../core/animation.ts";
import { report, GRAPH, nodeHash } from "../core/deps.ts";
import { PROGRAM } from "./viewport.ts";

export interface PanelCtx { actions: HTMLElement; body: HTMLElement }
export interface PanelSpec {
  title: string;
  flex?: number;
  render: (app: App, ctx: PanelCtx) => HTMLElement | null;
  when?: (e: StoreEvent, app: App) => boolean;
}

const onProject = (...prefixes: string[]) => (e: StoreEvent) => e.type === "project" && (e.reason === "load" || e.paths.some((p) => p === "" || prefixes.some((x) => p.startsWith(x))));
/** A project event that changed more than operational state (render queue, cache status). */
const meaningful = (e: StoreEvent) => e.type === "project" && (e.reason !== "do" || e.paths.some((p) => !p.startsWith("render.queue") && !p.startsWith("render.history") && !p.startsWith("simulate.caches")));
const onSel = (e: StoreEvent) => e.type === "session" && (e.keys.includes("selection") || !e.keys.length);
const either = (...fs: ((e: StoreEvent) => boolean)[]) => (e: StoreEvent) => fs.some((f) => f(e));

export const KIND_ROLE: Record<string, string> = { camera: "role-camera", light: "role-light", scatter: "role-sim", water: "role-sim", terrain: "role-geo", mesh: "role-geo", group: "", empty: "" };

// ---------------------------------------------------------------- hierarchy

const collapsed = new Set<Id>();
let filter = "";

function hierarchy(app: App, ctx: PanelCtx): HTMLElement {
  const s = app.store, p = s.project;
  ctx.actions.append(
    h("button", { class: "icon-button small", title: "Add object", onclick: (e: MouseEvent) => addMenu(app, e.currentTarget as HTMLElement) }, svg(icon("plus"))));
  const search = h("input", { class: "filter-input", placeholder: "Filter", value: filter, spellcheck: "false", "aria-label": "Filter hierarchy" });
  search.addEventListener("input", () => { filter = search.value.toLowerCase(); drawRows(); });
  search.addEventListener("keydown", (e) => e.stopPropagation());
  const list = h("div", { class: "tree", role: "tree", "aria-label": "Scene hierarchy" });
  const drawRows = () => {
    clear(list);
    const sel = new Set(s.session.selection);
    const row = (id: Id, depth: number) => {
      const o = p.objects[id];
      const kids = childrenOf(p, id);
      const match = !filter || o.name.toLowerCase().includes(filter);
      if (match) {
        const r = h("div", { class: `tree-row${sel.has(id) ? " selected" : ""}${o.visible ? "" : " hidden-obj"}`, role: "treeitem", "aria-selected": sel.has(id) ? "true" : "false", draggable: "true",
          style: { paddingLeft: `${6 + depth * 14}px` }, dataset: { id },
          onclick: (e: MouseEvent) => s.select([id], e.shiftKey || e.metaKey || e.ctrlKey ? "toggle" : "replace"),
          ondblclick: () => rename(app, id) },
          kids.length ? h("button", { class: `disclose${collapsed.has(id) ? "" : " open"}`, "aria-label": collapsed.has(id) ? "Expand" : "Collapse", onclick: (e: MouseEvent) => { e.stopPropagation(); collapsed.has(id) ? collapsed.delete(id) : collapsed.add(id); drawRows(); } }, svg(icon("chevron"))) : h("span", { class: "disclose-pad" }),
          svg(icon(o.kind), `icon ${KIND_ROLE[o.kind] ?? ""}`),
          h("span", { class: "tree-name" }, o.name),
          s.project.cinema.activeCamera === id ? h("span", { class: "tag", title: "Active camera" }, "ACTIVE") : null,
          s.project.animation.tracks.some((t) => t.target === id) ? svg(icon("keyFilled"), "icon tiny role-key") : null,
          h("span", { class: "spacer" }),
          h("button", { class: `row-toggle${o.locked ? " on" : ""}`, title: o.locked ? "Unlock" : "Lock", onclick: (e: MouseEvent) => { e.stopPropagation(); app.do("object.set", { id, path: ["locked"], value: !o.locked }); } }, svg(icon(o.locked ? "lock" : "unlock"))),
          h("button", { class: `row-toggle${o.visible ? "" : " on"}`, title: o.visible ? "Hide (H)" : "Show (H)", onclick: (e: MouseEvent) => { e.stopPropagation(); app.do("object.toggleVisible", { ids: [id] }); } }, svg(icon(o.visible ? "eye" : "eyeOff"))));
        r.addEventListener("dragstart", (e) => { e.dataTransfer?.setData("application/x-eb-object", id); });
        r.addEventListener("dragover", (e) => { if (e.dataTransfer?.types.includes("application/x-eb-object")) { e.preventDefault(); r.classList.add("drop"); } });
        r.addEventListener("dragleave", () => r.classList.remove("drop"));
        r.addEventListener("drop", (e) => {
          e.preventDefault(); r.classList.remove("drop");
          const src = e.dataTransfer?.getData("application/x-eb-object");
          if (src && src !== id) app.do("object.reparent", { id: src, parent: p.objects[id].kind === "group" ? id : p.objects[id].parent });
        });
        list.append(r);
      }
      if (!collapsed.has(id) || filter) for (const c of kids) row(c, match ? depth + 1 : depth);
    };
    for (const id of childrenOf(p, null)) row(id, 0);
    if (!p.order.length) list.append(h("div", { class: "empty-note" }, "Empty project. Add objects with +, drag assets in, or press ", h("kbd", {}, "⌘K"), "."));
  };
  drawRows();
  const root = h("div", { class: "tree-wrap" }, search, list);
  root.addEventListener("dragover", (e) => e.preventDefault());
  root.addEventListener("drop", (e) => { const src = e.dataTransfer?.getData("application/x-eb-object"); if (src && e.target === list) app.do("object.reparent", { id: src, parent: null }); });
  return root;
}

function rename(app: App, id: Id): void {
  const o = app.store.project.objects[id];
  const n = prompt("Rename", o.name);
  if (n && n.trim()) app.do("object.rename", { id, name: n });
}

export function addMenu(app: App, anchor: HTMLElement): void {
  const items: [string, () => void][] = [
    ["Box", () => app.runPaletteEntry("add.mesh.box")], ["Sphere", () => app.runPaletteEntry("add.mesh.sphere")],
    ["Cylinder", () => app.runPaletteEntry("add.mesh.cylinder")], ["Rock", () => app.runPaletteEntry("add.mesh.rock")],
    ["Tree", () => app.runPaletteEntry("add.mesh.tree")], ["Point light", () => app.runPaletteEntry("add.light.point")],
    ["Spot light", () => app.runPaletteEntry("add.light.spot")], ["Camera from view", () => app.run("app.cameraFromView")],
    ["Group", () => app.do("object.add", { kind: "group", name: "Group" })], ["Empty", () => app.runPaletteEntry("add.empty")],
  ];
  import("./app.ts").then((m) => m.popupMenu(anchor, items));
}

// ---------------------------------------------------------------- assets

export const ASSETS = [
  { group: "Primitives", items: ["box", "sphere", "cylinder", "cone", "torus", "plane"].map((p) => ({ type: "mesh", primitive: p, name: p[0].toUpperCase() + p.slice(1), ic: "mesh" })) },
  { group: "Nature", items: [
    { type: "mesh", primitive: "rock", name: "Boulder", ic: "mesh" }, { type: "mesh", primitive: "tree", name: "Conifer", ic: "scatter" },
    { type: "scatter", scatter: "trees", count: 80, name: "Forest patch", ic: "scatter" }, { type: "scatter", scatter: "rocks", count: 40, name: "Rock field", ic: "scatter" },
    { type: "scatter", scatter: "meadow", count: 160, name: "Wildflower meadow", ic: "scatter" }] },
  { group: "Lights & cameras", items: [
    { type: "light", light: "point", name: "Point light", ic: "light" }, { type: "light", light: "spot", name: "Spot light", ic: "light" },
    { type: "camera", name: "Camera", ic: "camera" }] },
];

function assets(app: App): HTMLElement {
  const s = app.store;
  const wrap = h("div", { class: "assets" });
  for (const g of ASSETS) {
    wrap.append(h("div", { class: "asset-group" }, g.group));
    const grid = h("div", { class: "asset-grid" });
    for (const a of g.items as any[]) {
      const tile = h("button", { class: "asset", draggable: "true", title: `Drag into the viewport, or click to add at the view target`,
        onclick: () => { const t = app.viewport.orbit.target; app.dropAsset(a, [t.x, t.y, t.z]); } },
        svg(icon(a.ic), `icon ${a.ic === "camera" ? "role-camera" : a.ic === "light" ? "role-light" : ""}`), h("span", {}, a.name));
      tile.addEventListener("dragstart", (e) => e.dataTransfer?.setData("application/x-eb-asset", JSON.stringify(a)));
      grid.append(tile);
    }
    wrap.append(grid);
  }
  wrap.append(h("div", { class: "asset-group" }, "Materials"));
  const mats = h("div", { class: "asset-grid" });
  for (const id of s.project.materialOrder) {
    const m = s.project.materials[id];
    const tile = h("button", { class: "asset", draggable: "true", title: "Drag onto an object, or click to assign to the selection",
      onclick: () => { if (s.session.selection.length) app.do("material.assign", { material: id }); else toast("Select objects to assign a material"); } },
      h("span", { class: "swatch", style: { background: `radial-gradient(circle at 35% 30%, #ffffff55, ${m.baseColor} 45%, #000 120%)` } }), h("span", {}, m.name));
    tile.addEventListener("dragstart", (e) => e.dataTransfer?.setData("application/x-eb-asset", JSON.stringify({ type: "material", id })));
    mats.append(tile);
  }
  wrap.append(mats);
  wrap.append(h("p", { class: "note" }, "Imported scans, HDRIs and USD/glTF import are not wired in the prototype."));
  return wrap;
}

// ---------------------------------------------------------------- inspector

function keyState(app: App, id: Id, path: string): "none" | "animated" | "key" {
  const t = app.store.project.animation.tracks.find((x) => x.target === id && x.path === path);
  if (!t) return "none";
  return t.keys.some((k) => k.frame === Math.round(app.store.session.frame)) ? "key" : "animated";
}

function keyBtn(app: App, id: Id, path: string) {
  return { state: keyState(app, id, path), onKey: () => app.do("key.set", { target: id, path, frame: app.store.session.frame }) };
}

/** Value shown for an animated property: evaluated at the playhead if it has keys. */
function shown(app: App, id: Id, path: string, stored: number): number {
  const t = app.store.project.animation.tracks.find((x) => x.target === id && x.path === path);
  return t ? evaluateKeys(t.keys, app.store.session.frame) ?? stored : stored;
}

export function objectSections(app: App, o: SceneObject, focus: string[] = []): HTMLElement[] {
  const s = app.store, p = s.project, id = o.id;
  const set = (path: (string | number)[]) => binder(s, "object.set", `${id}.${path.join(".")}`);
  const setv = (path: (string | number)[]) => { const b = set(path); return (v: unknown, ph: Phase) => b({ id, path, value: v }, ph); };
  const out: HTMLElement[] = [];
  const parents = p.order.filter((x) => x !== id && (p.objects[x].kind === "group" || p.objects[x].kind === "empty"));
  out.push(section("Object", [
    textField("Name", o.name, (v) => app.do("object.rename", { id, name: v })),
    readout("Kind", o.kind + (o.mesh ? ` · ${o.mesh.primitive}` : "")),
    selectField("Parent", o.parent ?? "", [["", "— none —"], ...parents.map((x) => [x, p.objects[x].name] as [string, string])], (v) => app.do("object.reparent", { id, parent: v || null })),
    toggleField("Visible", o.visible, (v) => app.do("object.set", { id, path: ["visible"], value: v })),
    toggleField("Locked", o.locked, (v) => app.do("object.set", { id, path: ["locked"], value: v })),
  ], { id: "obj" }));
  const tr = binder(s, "object.transform", id);
  const tf = (k: "position" | "rotation" | "scale") => (v: Vec3, ph: Phase) => tr({ id, transform: { [k]: v } }, ph);
  const pos = [0, 1, 2].map((c) => shown(app, id, `transform.position.${c}`, o.transform.position[c]));
  const rot = [0, 1, 2].map((c) => shown(app, id, `transform.rotation.${c}`, o.transform.rotation[c]));
  const animated = p.animation.tracks.some((t) => t.target === id && t.path.startsWith("transform"));
  out.push(section("Transform", [
    vec3Field("Position", pos, tf("position"), { step: 0.05, unit: "m", disabled: o.locked }),
    vec3Field("Rotation", rot, tf("rotation"), { step: 0.5, unit: "°", digits: 2, disabled: o.locked }),
    vec3Field("Scale", o.transform.scale, tf("scale"), { step: 0.01, disabled: o.locked }),
    h("div", { class: "row-actions" },
      h("button", { class: "btn small", title: "Key position and rotation at the playhead (I)", onclick: () => app.do("key.transform", { ids: [id] }) }, svg(icon("key")), "Key transform"),
      animated ? h("span", { class: "dim small" }, "animated · values shown at the playhead") : null),
  ], { id: "transform", extra: o.locked ? h("span", { class: "tag" }, "LOCKED") : null }));

  if (o.camera) out.push(...cameraSections(app, o));
  if (o.mesh) {
    const m = o.mesh;
    out.push(section("Geometry", [
      selectField("Primitive", m.primitive, ["box", "sphere", "cylinder", "cone", "plane", "torus", "rock", "tree"], (v) => app.do("object.set", { id, path: ["mesh", "primitive"], value: v })),
      numberField({ label: "Segments", value: m.segments, step: 1, min: 3, max: 96, digits: 0, onChange: setv(["mesh", "segments"]) }),
      numberField({ label: "Subdivision", value: m.subdivision, step: 1, min: 0, max: 3, digits: 0, onChange: setv(["mesh", "subdivision"]) }),
      modifierStack(app, o),
    ], { id: "geo", open: focus.includes("geo") || true }));
  }
  if (o.kind === "light" && o.light) {
    const L = o.light;
    out.push(section("Light", [
      selectField("Type", L.type, ["point", "spot", "area"], (v) => app.do("object.set", { id, path: ["light", "type"], value: v })),
      numberField({ label: "Power", value: L.power, unit: "W", step: 5, min: 0, max: 20000, digits: 0, slider: true, onChange: setv(["light", "power"]) }),
      numberField({ label: "Temperature", value: L.temperature, unit: "K", step: 25, min: 1000, max: 12000, digits: 0, slider: true, onChange: setv(["light", "temperature"]) }),
      numberField({ label: "Radius", value: L.radius, unit: "m", step: 0.01, min: 0, max: 5, onChange: setv(["light", "radius"]) }),
      L.type === "spot" ? numberField({ label: "Cone", value: L.cone, unit: "°", step: 0.5, min: 1, max: 170, digits: 1, onChange: setv(["light", "cone"]) }) : null,
    ], { id: "light", role: "light" }));
  }
  if (o.scatter) {
    const c = o.scatter;
    out.push(section("Scatter", [
      selectField("Population", c.kind, [["trees", "Conifers"], ["rocks", "Rocks"], ["meadow", "Lupine meadow"]], (v) => app.do("object.set", { id, path: ["scatter", "kind"], value: v })),
      numberField({ label: "Count", value: c.count, step: 1, min: 0, max: 2000, digits: 0, slider: true, onChange: setv(["scatter", "count"]) }),
      numberField({ label: "Seed", value: c.seed, step: 1, min: 0, max: 99999, digits: 0, onChange: setv(["scatter", "seed"]) }),
      numberField({ label: "Min scale", value: c.minScale, step: 0.01, min: 0.05, max: 5, onChange: setv(["scatter", "minScale"]) }),
      numberField({ label: "Max scale", value: c.maxScale, step: 0.01, min: 0.05, max: 5, onChange: setv(["scatter", "maxScale"]) }),
      numberField({ label: "Slope limit", value: c.slopeLimit, unit: "°", step: 0.5, min: 0, max: 90, digits: 1, slider: true, onChange: setv(["scatter", "slopeLimit"]) }),
      numberField({ label: "River clearance", value: c.riverClearance, unit: "m", step: 0.1, min: 0, max: 40, digits: 1, onChange: setv(["scatter", "riverClearance"]) }),
      h("p", { class: "note" }, "Placement is deterministic for a seed and re-runs when terrain, river or these values change."),
    ], { id: "scatter", role: "sim" }));
  }
  if (o.kind === "mesh" || o.kind === "scatter" || o.kind === "terrain" || o.kind === "water") {
    const mat = o.material ? p.materials[o.material] : null;
    out.push(section("Material", [
      selectField("Material", o.material ?? "", [["", "— default —"], ...p.materialOrder.map((m) => [m, p.materials[m].name] as [string, string])], (v) => app.do("material.assign", { ids: [id], material: v || null })),
      mat ? colorField("Base colour", mat.baseColor, (v, ph) => binder(s, "material.set", `${mat.id}.baseColor`)({ id: mat.id, key: "baseColor", value: v }, ph)) : null,
      mat ? numberField({ label: "Roughness", value: mat.roughness, step: 0.01, min: 0, max: 1, slider: true, onChange: (v, ph) => binder(s, "material.set", `${mat.id}.roughness`)({ id: mat.id, key: "roughness", value: v }, ph) }) : null,
      h("div", { class: "row-actions" },
        h("button", { class: "btn small", onclick: () => app.do("material.add", { assignTo: [id], from: o.material ?? undefined }) }, "New material"),
        mat ? h("button", { class: "btn small", onclick: () => app.switchWorkspace("material") }, "Edit in Material") : null,
        mat ? h("span", { class: "dim small" }, `shared by ${p.order.filter((x) => p.objects[x].material === mat.id).length}`) : null),
    ], { id: "material", role: "material" }));
  }
  if (o.sim || o.kind === "mesh") {
    const sim = o.sim;
    out.push(section("Simulation", [
      sim ? selectField("Type", sim.type, ["rigid", "particles", "wind", "water"], (v) => app.do("object.set", { id, path: ["sim", "type"], value: v })) : null,
      sim ? toggleField("Enabled", sim.enabled, (v) => app.do("object.set", { id, path: ["sim", "enabled"], value: v })) : null,
      sim ? numberField({ label: "Mass", value: sim.mass, unit: "kg", step: 0.1, min: 0, max: 10000, onChange: setv(["sim", "mass"]) }) : null,
      sim ? numberField({ label: "Drag", value: sim.drag, step: 0.01, min: 0, max: 5, onChange: setv(["sim", "drag"]) }) : null,
      !sim ? h("button", { class: "btn small", onclick: () => app.do("object.set", { id, path: ["sim"], value: { type: "rigid", enabled: true, mass: 1, drag: 0.1 } }) }, "Add rigid body") : null,
      h("div", { class: "row-actions" }, badge("simulated"), h("span", { class: "dim small" }, "settings are stored; no solver runs in the prototype")),
    ], { id: "sim", role: "sim", open: false }));
  }
  return out;
}

function modifierStack(app: App, o: SceneObject): HTMLElement {
  const m = o.mesh!;
  const id = o.id;
  const rows = m.modifiers.map((mod, i) => h("div", { class: "modifier" },
    h("input", { type: "checkbox", class: "switch small", checked: mod.enabled, title: "Enable", onchange: (e: Event) => app.do("object.set", { id, path: ["mesh", "modifiers", i, "enabled"], value: (e.target as HTMLInputElement).checked }) }),
    h("span", { class: "mod-name" }, mod.type),
    numberField({ label: "Amt", value: mod.amount, step: 0.01, min: 0, max: 10, onChange: (v, ph) => binder(app.store, "object.set", `${id}.mod${i}`)({ id, path: ["mesh", "modifiers", i, "amount"], value: v }, ph) }),
    h("button", { class: "icon-button small", title: "Remove modifier", onclick: () => app.do("object.set", { id, path: ["mesh", "modifiers"], value: m.modifiers.filter((_, j) => j !== i) }) }, svg(icon("close")))));
  const add = selectField("Add modifier", "", [["", "Add…"], "bevel", "subdivide", "array", "mirror", "noise"] as any, (v) => {
    if (!v) return;
    app.do("object.set", { id, path: ["mesh", "modifiers"], value: [...m.modifiers, { id: `mod${Date.now() % 100000}`, type: v, enabled: true, amount: v === "noise" ? 0.3 : 1 }] });
  });
  return h("div", { class: "modifiers" }, h("div", { class: "sub-head" }, "Modifier stack ", badge("simulated", "PARTIAL")), ...rows, add,
    h("p", { class: "note" }, "Noise and subdivision change the preview mesh; bevel, array and mirror are recorded but not evaluated."));
}

export function cameraSections(app: App, o: SceneObject): HTMLElement[] {
  const s = app.store, p = s.project, id = o.id, L = o.camera!;
  const fps = p.animation.fps;
  const focal = shown(app, id, "camera.focal", L.focal), fstop = shown(app, id, "camera.fstop", L.fstop), focus = shown(app, id, "camera.focus", L.focus);
  const lens = { ...L, focal, fstop, focus };
  const dof = depthOfField(lens);
  const setLens = (k: string) => (v: number, ph: Phase) => binder(s, "object.set", `${id}.camera.${k}`)({ id, path: ["camera", k], value: v }, ph);
  const filmback = Object.entries(FILMBACKS).find(([, v]) => Math.abs(v - L.sensor) < 0.01)?.[0] ?? "custom";
  const looking = s.session.lookThrough === id;
  return [
    section("Camera", [
      h("div", { class: "row-actions" },
        h("button", { class: `btn small${looking ? " on" : ""}`, onclick: () => s.setSession({ lookThrough: looking ? null : id }) }, svg(icon("camera")), looking ? "Exit camera (C)" : "Look through (C)"),
        h("button", { class: "btn small", disabled: p.cinema.activeCamera === id, onclick: () => app.do("camera.setActive", { id }) }, p.cinema.activeCamera === id ? "Active camera" : "Set active"),
        h("button", { class: "btn small", onclick: () => app.do("shot.add", { camera: id }) }, svg(icon("plus")), "Shot")),
      h("button", { class: "btn small full", title: "Move this camera to the free viewport's position and orientation", onclick: () => { const v = app.viewport.freeViewTransform(); app.do("object.transform", { id, transform: { position: v.position, rotation: v.rotation } }); } }, "Align camera to free view"),
    ], { id: "camera", role: "camera" }),
    section("Lens", [
      selectField("Filmback", filmback, [...Object.keys(FILMBACKS), ["custom", `Custom ${fmtNum(L.sensor, 2)} mm`]] as any, (v) => { if (v !== "custom") app.do("object.set", { id, path: ["camera", "sensor"], value: FILMBACKS[v] }); }),
      numberField({ label: "Focal length", value: focal, unit: "mm", step: 0.5, min: 8, max: 300, digits: 1, slider: true, key: keyBtn(app, id, "camera.focal"), onChange: setLens("focal") }),
      h("div", { class: "chips" }, ...FOCAL_PRESETS.map((f) => h("button", { class: `chip${Math.abs(f - focal) < 0.05 ? " on" : ""}`, onclick: () => app.do("object.set", { id, path: ["camera", "focal"], value: f }) }, `${f}`))),
      numberField({ label: "Aperture", value: fstop, unit: "ƒ", step: 0.1, min: 0.95, max: 32, digits: 1, key: keyBtn(app, id, "camera.fstop"), onChange: setLens("fstop") }),
      h("div", { class: "chips" }, ...FSTOP_STOPS.map((f) => h("button", { class: `chip${Math.abs(f - fstop) < 0.05 ? " on" : ""}`, onclick: () => app.do("object.set", { id, path: ["camera", "fstop"], value: f }) }, `ƒ/${f}`))),
      numberField({ label: "Focus distance", value: focus, unit: "m", step: 0.05, min: 0.1, max: 10000, digits: 2, key: keyBtn(app, id, "camera.focus"), onChange: setLens("focus") }),
      selectField("Focus target", L.focusTarget ?? "", [["", "— manual —"], ...p.order.filter((x) => x !== id && p.objects[x].kind !== "group").map((x) => [x, p.objects[x].name] as [string, string])], (v) => {
        app.do("object.set", { id, path: ["camera", "focusTarget"], value: v || null });
        if (v) { const t = p.objects[v].transform.position, c = o.transform.position; app.do("object.set", { id, path: ["camera", "focus"], value: Math.max(0.1, Math.hypot(t[0] - c[0], t[1] - c[1], t[2] - c[2])) }); }
      }),
      numberField({ label: "Shutter angle", value: L.shutter, unit: "°", step: 1, min: 1, max: 360, digits: 0, onChange: setLens("shutter") }),
      toggleField("Depth of field", L.dof, (v) => app.do("object.set", { id, path: ["camera", "dof"], value: v }), "Depth of field is shown as numbers; the WebGL preview does not blur"),
    ], { id: "lens", role: "camera" }),
    section("Optics readout", [
      readout("Field of view", `${fmtNum(horizontalFov(lens), 1)}° H · ${fmtNum(verticalFov(lens), 1)}° V`),
      readout("Near / far focus", `${fmtNum(dof.near, 2)} m – ${dof.far === Infinity ? "∞" : fmtNum(dof.far, 2) + " m"}`),
      readout("Hyperfocal", `${fmtNum(hyperfocal(lens), 2)} m`),
      readout("Exposure time", `1/${fmtNum(1 / exposureTime(L.shutter, fps), 0)} s at ${fps} fps`),
      readout("Camera EV100", fmtNum(cameraEV100(fstop, exposureTime(L.shutter, fps)), 2)),
      h("p", { class: "note" }, "Circle of confusion 0.030 mm × filmback/36 mm. Thin-lens formulas; the preview renders pinhole."),
    ], { id: "optics", open: true }),
  ];
}

function inspector(app: App): HTMLElement {
  const s = app.store, p = s.project;
  const id = s.selected;
  const wrap = h("div", { class: "inspector" });
  if (!id || !p.objects[id]) {
    wrap.append(h("div", { class: "empty-note" }, "Select an object in the viewport or hierarchy. ", h("br"), "Workspace settings are in the panel above."));
    return wrap;
  }
  const o = p.objects[id];
  if (s.session.selection.length > 1) wrap.append(h("div", { class: "multi-note" }, `${s.session.selection.length} selected · editing ${o.name}`));
  wrap.append(...objectSections(app, o));
  return wrap;
}

// ---------------------------------------------------------------- history

function history(app: App): HTMLElement {
  const s = app.store;
  const list = h("div", { class: "history-list" });
  list.append(h("button", { class: `history-row${s.undoStack.length === 0 ? " current" : ""}`, onclick: () => s.jumpTo(0) }, h("span", { class: "dim" }, "—"), h("span", {}, "Opened project")));
  for (const e of s.undoStack) list.append(h("button", { class: `history-row${e === s.undoStack[s.undoStack.length - 1] ? " current" : ""}`, onclick: () => s.jumpTo(e.seq), title: `${e.command} · ${e.ops.length} ops` },
    h("span", { class: "dim mono" }, String(e.seq)), h("span", {}, e.label), h("span", { class: "spacer" }), h("span", { class: "dim mono small" }, new Date(e.time).toLocaleTimeString())));
  for (const e of [...s.redoStack].reverse()) list.append(h("button", { class: "history-row redo", onclick: () => s.jumpTo(e.seq) }, h("span", { class: "dim mono" }, String(e.seq)), h("span", {}, e.label)));
  return h("div", {}, list, h("p", { class: "note" }, "Every entry is a named command with its inverse; click to jump. Drags are merged into one step."));
}

// ---------------------------------------------------------------- timeline

export function timeline(app: App, ctx: PanelCtx, opts: { showKeys?: boolean; tall?: boolean } = {}): HTMLElement {
  const s = app.store, p = s.project;
  const fps = p.animation.fps;
  const range = sequenceRange(p);
  const start = Math.min(range.start, p.animation.start), end = Math.max(range.end, p.animation.end);
  const tc = h("span", { class: "timecode mono", title: "Timecode (non-drop) · frame" }, timecode(s.session.frame, fps));
  const fr = h("input", { class: "num-input frame-input mono", value: String(s.session.frame), "aria-label": "Frame" });
  fr.addEventListener("keydown", (e) => { if (e.key === "Enter") { app.setFrame(Number(fr.value) || 0); fr.blur(); } e.stopPropagation(); });
  const play = h("button", { class: "icon-button", title: "Play / pause (Space)", onclick: () => app.togglePlay() }, svg(icon(s.session.playing ? "pause" : "play")));
  const keysOf = () => {
    const sel = new Set(s.session.selection);
    const frames = new Set<number>();
    for (const t of p.animation.tracks) if (sel.has(t.target)) for (const k of t.keys) frames.add(k.frame);
    return [...frames].sort((a, b) => a - b);
  };
  const jumpKey = (dir: 1 | -1) => {
    const ks = keysOf(); const f = s.session.frame;
    const k = dir > 0 ? ks.find((x) => x > f) : [...ks].reverse().find((x) => x < f);
    if (k !== undefined) app.setFrame(k);
  };
  ctx.actions.append(
    h("button", { class: "icon-button small", title: "Start (Home)", onclick: () => app.run("app.toStart") }, svg(icon("toStart"))),
    h("button", { class: "icon-button small", title: "Previous key", onclick: () => jumpKey(-1) }, svg(icon("prevKey"))),
    play,
    h("button", { class: "icon-button small", title: "Next key", onclick: () => jumpKey(1) }, svg(icon("nextKey"))),
    h("button", { class: "icon-button small", title: "End (End)", onclick: () => app.run("app.toEnd") }, svg(icon("toEnd"))),
    h("button", { class: `icon-button small${p.animation.loop ? " on" : ""}`, title: "Loop", onclick: () => app.do("settings.set", { section: "animation", path: ["loop"], value: !p.animation.loop }) }, svg(icon("loop"))),
    tc, fr, h("span", { class: "dim small" }, `${fps} fps`));
  const canvas = h("canvas", { class: "timeline-canvas", "aria-label": "Timeline: drag to scrub, drag shot edges to trim" }) as HTMLCanvasElement;
  const box = h("div", { class: `timeline${opts.tall ? " tall" : ""}` }, canvas);
  const LANES = { ruler: 22, shots: 30, keys: 18 };
  let hover: { kind: "edge" | "shot" | "ruler"; shot?: number; edge?: "start" | "end" } | null = null;
  const geom = () => {
    const w = canvas.clientWidth, x0 = 8, x1 = w - 8;
    const fx = (f: number) => x0 + ((f - start) / Math.max(1, end - start)) * (x1 - x0);
    const xf = (x: number) => start + ((x - x0) / (x1 - x0)) * (end - start);
    return { w, fx, xf };
  };
  const draw = () => {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth, H = canvas.clientHeight;
    if (!w || !H) return;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(H * dpr);
    const g = canvas.getContext("2d");
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, H);
    const { fx } = geom();
    const css = getComputedStyle(document.documentElement);
    const col = (v: string, f: string) => css.getPropertyValue(v).trim() || f;
    // ruler
    g.fillStyle = col("--g-3", "#1c1e22"); g.fillRect(0, 0, w, LANES.ruler);
    g.font = "10px " + (col("--font-mono", "monospace"));
    g.textBaseline = "middle";
    const span = end - start;
    const stepSec = [1, 2, 5, 10, 30, 60].find((st) => (st * fps * (w / Math.max(1, span))) > 70) ?? 60;
    for (let f = Math.ceil(start / fps) * fps; f <= end; f += fps) {
      const x = fx(f);
      const major = (f / fps) % stepSec === 0;
      g.strokeStyle = major ? col("--g-6", "#3a3f46") : col("--g-5", "#2c3036");
      g.beginPath(); g.moveTo(x + 0.5, major ? 6 : 14); g.lineTo(x + 0.5, LANES.ruler); g.stroke();
      if (major) { g.fillStyle = col("--t-3", "#737a83"); g.fillText(timecode(f, fps).slice(3), x + 3, 9); }
    }
    // shots lane
    const y = LANES.ruler + 4;
    p.cinema.shots.forEach((sh, i) => {
      const a = fx(sh.start), b = fx(sh.end + 1);
      g.fillStyle = sh.color + "33"; g.fillRect(a, y, b - a - 1, LANES.shots - 6);
      g.fillStyle = sh.color; g.fillRect(a, y, b - a - 1, 2);
      g.fillRect(a, y, 2, LANES.shots - 6);
      g.fillStyle = col("--t-1", "#e9ebee"); g.font = "11px " + col("--font-ui", "sans-serif");
      const cam = p.objects[sh.camera]?.name ?? "?";
      g.save(); g.beginPath(); g.rect(a, y, b - a - 4, LANES.shots); g.clip();
      g.fillText(`${sh.name}`, a + 6, y + 10);
      g.fillStyle = col("--t-3", "#737a83"); g.font = "10px " + col("--font-ui", "sans-serif");
      g.fillText(`${cam} · ${sh.rig}`, a + 6, y + 20);
      g.restore();
      if (hover?.shot === i && hover.kind === "edge") { g.fillStyle = col("--accent", "#e9a23b"); g.fillRect(hover.edge === "start" ? a - 1 : b - 3, y, 3, LANES.shots - 6); }
    });
    if (!p.cinema.shots.length) { g.fillStyle = col("--t-3", "#737a83"); g.font = "11px " + col("--font-ui", "sans-serif"); g.fillText("No shots: add one in Cinema or with ⌘K → Add shot", 12, y + 12); }
    // key lane for the selection
    const ky = LANES.ruler + LANES.shots + 6;
    g.fillStyle = col("--g-2", "#17191c"); g.fillRect(0, ky, w, LANES.keys);
    const kc = col("--role-key", "#e8c547");
    for (const f of keysOf()) {
      const x = fx(f);
      g.fillStyle = kc;
      g.beginPath(); g.moveTo(x, ky + 3); g.lineTo(x + 5, ky + 9); g.lineTo(x, ky + 15); g.lineTo(x - 5, ky + 9); g.closePath(); g.fill();
    }
    // animation range
    g.fillStyle = "rgba(0,0,0,0.35)";
    if (p.animation.start > start) g.fillRect(0, LANES.ruler, fx(p.animation.start), H);
    // playhead
    const px = fx(s.session.frame);
    const ph = col("--playhead", "#f2564b");
    g.strokeStyle = ph; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(px, 0); g.lineTo(px, H); g.stroke();
    g.fillStyle = ph; g.beginPath(); g.moveTo(px - 5, 0); g.lineTo(px + 5, 0); g.lineTo(px, 7); g.closePath(); g.fill();
  };
  const hit = (x: number, yy: number) => {
    const { fx } = geom();
    if (yy > LANES.ruler && yy < LANES.ruler + LANES.shots) {
      for (let i = 0; i < p.cinema.shots.length; i++) {
        const sh = p.cinema.shots[i];
        const a = fx(sh.start), b = fx(sh.end + 1);
        if (Math.abs(x - a) < 5) return { kind: "edge" as const, shot: i, edge: "start" as const };
        if (Math.abs(x - b) < 5) return { kind: "edge" as const, shot: i, edge: "end" as const };
        if (x > a && x < b) return { kind: "shot" as const, shot: i };
      }
    }
    return { kind: "ruler" as const };
  };
  canvas.addEventListener("pointermove", (e) => {
    if (canvas.hasPointerCapture(e.pointerId)) return;
    const r = canvas.getBoundingClientRect();
    hover = hit(e.clientX - r.left, e.clientY - r.top);
    canvas.style.cursor = hover.kind === "edge" ? "ew-resize" : "default";
    draw();
  });
  canvas.addEventListener("pointerdown", (e) => {
    const r = canvas.getBoundingClientRect();
    const target = hit(e.clientX - r.left, e.clientY - r.top);
    canvas.setPointerCapture(e.pointerId);
    const { xf } = geom();
    if (target.kind === "edge") {
      const sh = p.cinema.shots[target.shot!];
      s.beginInteraction("trim");
      const move = (ev: PointerEvent) => {
        const f = Math.round(xf(ev.clientX - r.left));
        const v = target.edge === "start" ? Math.min(f, sh.end) : Math.max(f, sh.start);
        try { s.dispatch("shot.set", { id: sh.id, key: target.edge, value: Math.max(0, v) }, { merge: sh.id + target.edge }); } catch { /* invalid */ }
        draw();
      };
      const up = () => { canvas.removeEventListener("pointermove", move); canvas.removeEventListener("pointerup", up); s.endInteraction(); };
      canvas.addEventListener("pointermove", move);
      canvas.addEventListener("pointerup", up);
      return;
    }
    if (target.kind === "shot") {
      const sh = p.cinema.shots[target.shot!];
      if (p.objects[sh.camera]) s.select([sh.camera]);
    }
    const scrub = (ev: PointerEvent) => app.setFrame(xf(ev.clientX - r.left));
    scrub(e);
    const up = () => { canvas.removeEventListener("pointermove", scrub); canvas.removeEventListener("pointerup", up); };
    canvas.addEventListener("pointermove", scrub);
    canvas.addEventListener("pointerup", up);
  });
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => draw()).observe(canvas);
  const off = s.subscribe((e) => {
    if (!canvas.isConnected) { off(); return; }
    if (e.type === "session" && (e.keys.includes("frame") || e.keys.includes("selection"))) {
      draw();
      tc.textContent = timecode(s.session.frame, fps);
      if (document.activeElement !== fr) fr.value = String(s.session.frame);
    }
    if (e.type === "session" && e.keys.includes("playing")) { clear(play); play.append(svg(icon(s.session.playing ? "pause" : "play"))); }
  });
  requestAnimationFrame(draw);
  return box;
}

// ---------------------------------------------------------------- dependencies

function deps(app: App): HTMLElement {
  const s = app.store, p = s.project;
  const rows = report(p);
  const t = h("div", { class: "deps" });
  const color: Record<string, string> = { valid: "ok", stale: "warn", empty: "dim", building: "sim" };
  for (const r of rows) {
    t.append(h("div", { class: "dep-row" },
      h("span", { class: `status-dot ${color[r.status]}` }), h("span", { class: "dep-label" }, r.label),
      h("span", { class: `dep-status ${color[r.status]}` }, r.status), h("span", { class: "dim mono small" }, r.hash),
      h("span", { class: "dim small" }, r.dependsOn.length ? `← ${r.dependsOn.join(", ")}` : "source"),
      h("span", { class: "spacer" }),
      h("button", { class: "btn small", disabled: r.status === "valid" || r.status === "building", onclick: () => buildCache(app, r.key) }, r.status === "empty" ? "Build" : "Rebuild")));
  }
  return h("div", {}, h("div", { class: "row-actions" }, badge("simulated", "SIMULATED BUILDS"),
    h("button", { class: "btn small", onclick: () => { for (const r of report(app.store.project)) if (r.status !== "valid") buildCache(app, r.key); } }, "Build all stale")),
    t, h("p", { class: "note" }, "Invalidation is real: each cache stores the hash of its inputs and dependencies, so moving terrain marks river, scatter, water, wind and probes stale. Building only simulates a delay."));
}

export function buildCache(app: App, key: string): void {
  const s = app.store;
  const frames = GRAPH.find((g) => g.key === key)!.frames(s.project);
  s.dispatch("sim.cache", { key, status: "building", frames });
  const dur = 600 + frames * 2;
  setTimeout(() => {
    s.dispatch("sim.cache", { key, status: "valid", frames, inputs: nodeHash(s.project, key), builtAt: new Date().toISOString() });
    toast(`Built ${GRAPH.find((g) => g.key === key)!.label} (simulated)`);
  }, dur);
}

// ---------------------------------------------------------------- console (develop)

const consoleLines: { kind: "in" | "out" | "err"; text: string }[] = [
  { kind: "out", text: "EB Develop console (JavaScript stands in for the planned Python API)." },
  { kind: "out", text: "Try: eb.commands() · eb.run('object.add', {kind:'mesh', primitive:'sphere'}) · eb.find('Boulder') · eb.undo()" },
];

function consolePanel(app: App): HTMLElement {
  const s = app.store;
  const out = h("div", { class: "console-out mono" }, ...consoleLines.map((l) => h("div", { class: `cl cl-${l.kind}` }, l.text)));
  const input = h("input", { class: "console-in mono", placeholder: "eb.run('settings.set', {section:'light', path:['timeOfDay'], value: 18})", spellcheck: "false", "aria-label": "Console input" });
  const api = {
    project: () => s.project, session: () => s.session, run: (id: string, args?: unknown) => s.dispatch(id, args ?? {}),
    undo: () => s.undo()?.label, redo: () => s.redo()?.label, select: (...ids: string[]) => s.select(ids),
    find: (name: string) => s.project.order.find((id) => s.project.objects[id].name.toLowerCase().includes(name.toLowerCase())),
    commands: () => [...s.registry.values()].map((d) => d.id).join(", "), log: () => s.log.slice(-10),
  };
  (window as any).eb = api;
  const history: string[] = [];
  let hi = 0;
  input.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "ArrowUp" && history.length) { hi = Math.max(0, hi - 1); input.value = history[hi]; e.preventDefault(); }
    if (e.key !== "Enter") return;
    const code = input.value.trim();
    if (!code) return;
    history.push(code); hi = history.length;
    consoleLines.push({ kind: "in", text: `› ${code}` });
    try {
      // The user's own typed code, evaluated in their browser like a dev console.
      const v = Function("eb", `"use strict"; return (${code});`)(api);
      consoleLines.push({ kind: "out", text: typeof v === "string" ? v : JSON.stringify(v, null, 1)?.slice(0, 2000) ?? String(v) });
    } catch (err) { consoleLines.push({ kind: "err", text: String((err as Error).message) }); }
    input.value = "";
    app.refresh("console");
  });
  setTimeout(() => { out.scrollTop = out.scrollHeight; input.focus(); }, 0);
  return h("div", { class: "console" }, out, input);
}

function commandLog(app: App): HTMLElement {
  const s = app.store;
  const rows = s.log.slice(-60).reverse().map((l) => h("div", { class: "log-row mono small" },
    h("span", { class: "dim" }, String(l.seq)), h("span", { class: l.undoable ? "" : "dim" }, l.command), h("span", { class: "dim log-args" }, JSON.stringify(l.args).slice(0, 120))));
  return h("div", { class: "command-log" }, h("p", { class: "note" }, `${s.registry.size} registered commands. The same calls are available to scripts and agents.`), ...rows,
    rows.length ? null : h("div", { class: "empty-note" }, "No commands yet."));
}

function diagnostics(app: App): HTMLElement {
  const vp = app.viewport, s = app.store, p = s.project;
  const canvas = h("canvas", { class: "perf-graph", width: 300, height: 80 }) as HTMLCanvasElement;
  const info = vp.renderer.info;
  const mem = (performance as any).memory;
  const drawGraph = () => {
    const g = canvas.getContext("2d"); if (!g) return;
    const w = canvas.width, H = canvas.height;
    g.clearRect(0, 0, w, H);
    g.strokeStyle = "#30343a"; for (const ms of [16.7, 33.3]) { const y = H - (ms / 50) * H; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.strokeStyle = "#e9a23b"; g.beginPath();
    vp.stats.history.forEach((ms, i) => { const x = (i / 119) * w, y = H - Math.min(1, ms / 50) * H; i ? g.lineTo(x, y) : g.moveTo(x, y); });
    g.stroke();
  };
  drawGraph();
  const id = setInterval(() => { if (!canvas.isConnected) clearInterval(id); else drawGraph(); }, 500);
  const counts: Record<string, number> = {};
  for (const o of Object.values(p.objects)) counts[o.kind] = (counts[o.kind] ?? 0) + 1;
  return h("div", { class: "diagnostics" },
    section("Viewport performance", [canvas, h("div", { class: "row-actions" }, badge("measured", "MEASURED · THIS BROWSER"), h("span", { class: "dim small" }, "frame interval (ms) while redrawing; lines at 16.7 / 33.3 ms")),
      readout("Draw calls", String(info.render.calls)), readout("Triangles", info.render.triangles.toLocaleString()),
      readout("Geometries / textures", `${info.memory.geometries} / ${info.memory.textures}`),
      readout("JS heap", mem ? `${(mem.usedJSHeapSize / 1048576).toFixed(0)} MiB` : "not exposed by this browser")], { id: "perf" }),
    section("Scene graph", [readout("Objects", String(p.order.length)), ...Object.entries(counts).map(([k, v]) => readout(k, String(v))),
      readout("Materials", String(p.materialOrder.length)), readout("Tracks / keys", `${p.animation.tracks.length} / ${p.animation.tracks.reduce((a, t) => a + t.keys.length, 0)}`),
      readout("Shots", String(p.cinema.shots.length)), readout("Project JSON", `${(JSON.stringify(p).length / 1024).toFixed(1)} KiB`)], { id: "graph" }),
    section("Engine", [h("div", { class: "row-actions" }, badge("simulated", "NOT CONNECTED")),
      h("p", { class: "note" }, "GPU profiling, Metal pass timings, shader inspection and memory pressure require the native EB Engine core (see Documentation/NATIVE-ROADMAP.md). Values above are measured from this WebGL prototype only.")], { id: "engine" }));
}

export const PANELS: Record<string, PanelSpec> = {
  hierarchy: { title: "Scene", flex: 3, render: (a, c) => hierarchy(a, c), when: either(onProject("objects", "order", "cinema.activeCamera", "animation.tracks"), onSel) },
  assets: { title: "Assets", flex: 2, render: (a) => assets(a), when: onProject("materials", "materialOrder") },
  inspector: { title: "Inspector", flex: 4, render: (a) => inspector(a), when: (e, a) => meaningful(e) || onSel(e) || (e.type === "session" && (e.keys.includes("lookThrough") || (e.keys.includes("frame") && !a.store.session.playing))) },
  history: { title: "History", render: (a) => history(a), when: meaningful },
  timeline: { title: "Timeline", render: (a, c) => timeline(a, c), when: onProject("cinema", "animation", "objects") },
  deps: { title: "Dependencies", render: (a) => deps(a), when: onProject("world", "simulate", "objects", "light", "animation") },
  console: { title: "Console", render: (a) => consolePanel(a), when: () => false },
  commandLog: { title: "Command log", render: (a) => commandLog(a), when: meaningful },
  diagnostics: { title: "Diagnostics", render: (a) => diagnostics(a), when: onProject("objects", "order", "materials") },
};

export { PROGRAM, segmented, onProject, onSel, either, meaningful };
