// The ten workspaces. Each is a layout of panels over the same project; workspace-specific
// panels are registered here into PANELS.
import * as THREE from "three";
import { h, clear, svg, fmtNum, toast } from "./dom.ts";
import { icon } from "./icons.ts";
import type { App } from "./app.ts";
import type { Id, Material, RenderJob, WorkspaceId } from "../core/types.ts";
import { numberField, selectField, toggleField, colorField, readout, section, badge, binder, segmented, textField, type Phase } from "./fields.ts";
import { PANELS, cameraSections, timeline, buildCache, onProject, onSel, either, meaningful } from "./panels.ts";
import { PROGRAM } from "./viewport.ts";
import { sunState, sunAngles } from "../core/sun.ts";
import { meteredEV100, timecode } from "../core/lens.ts";
import { estimateShots, formatDuration, A4, estimateModel, looCheck, lupineSlope, PIXEL_SHARE, shotSeconds } from "../core/estimate.ts";
import { report, GRAPH } from "../core/deps.ts";
import { TEMPLATES } from "../core/project.ts";
import { serialize } from "../core/serialize.ts";
import { stableHash } from "../core/math.ts";
import { buildScene, newFrame, renderRows, encodePNG, zipStored, framesToRender, camerasBelowTerrain, type CpuFrame } from "../core/cpu-render.ts";
import { sequenceRange } from "../core/animation.ts";

export interface WorkspaceDef {
  id: WorkspaceId;
  label: string;
  icon: string;
  key: string;
  left: string[];
  right: string[];
  bottom: string[];
  tabbed?: ("left" | "right")[];
  sizes?: { left?: number; right?: number; bottom?: number };
  onEnter?: (app: App) => void;
}

export const WORKSPACES: WorkspaceDef[] = [
  { id: "world", label: "World", icon: "world", key: "1", left: ["hierarchy", "assets"], right: ["worldSettings", "inspector"], bottom: ["timeline", "deps", "history"], tabbed: ["right"] },
  { id: "model", label: "Model", icon: "model", key: "2", left: ["hierarchy", "assets"], right: ["inspector", "modelStats"], bottom: ["timeline", "history"] },
  { id: "material", label: "Material", icon: "material", key: "3", left: ["materialLibrary", "hierarchy"], right: ["materialEditor"], bottom: ["nodeGraph", "timeline"], sizes: { right: 330, bottom: 250 } },
  { id: "simulate", label: "Simulate", icon: "simulate", key: "4", left: ["hierarchy"], right: ["simSettings", "inspector"], bottom: ["deps", "timeline"], tabbed: ["right"] },
  { id: "animate", label: "Animate", icon: "animate", key: "5", left: ["hierarchy"], right: ["inspector"], bottom: ["dopeSheet", "timeline"], sizes: { bottom: 260 } },
  { id: "cinema", label: "Cinema", icon: "cinema", key: "6", left: ["shotList", "monitors"], right: ["cinemaCamera", "guides"], bottom: ["sequence"], sizes: { left: 300, right: 320, bottom: 170 },
    onEnter: (app) => { if (!app.store.session.lookThrough) app.store.setSession({ lookThrough: PROGRAM }); } },
  { id: "light", label: "Light", icon: "light", key: "7", left: ["hierarchy", "lightPresets"], right: ["sunSky", "inspector"], bottom: ["timeline"], tabbed: ["right"] },
  { id: "composite", label: "Composite", icon: "composite", key: "8", left: ["renderLayers"], right: ["grade"], bottom: ["timeline"],
    onEnter: (app) => { if (!app.store.session.lookThrough && app.store.project.cinema.shots.length) app.store.setSession({ lookThrough: PROGRAM }); } },
  { id: "develop", label: "Develop", icon: "develop", key: "9", left: ["hierarchy", "commandLog"], right: ["diagnostics"], bottom: ["console", "history"] },
  { id: "render", label: "Render", icon: "render", key: "0", left: ["renderShots"], right: ["renderSettings", "estimate", "preflight"], bottom: ["cpuPreview", "queue", "exportHistory"], sizes: { right: 340, bottom: 230 } },
];

const set = (app: App, section: string, path: (string | number)[]) => {
  const b = binder(app.store, "settings.set", `${section}.${path.join(".")}`);
  return (v: unknown, ph: Phase) => b({ section, path, value: v }, ph);
};

// ---------------------------------------------------------------- WORLD

function worldSettings(app: App): HTMLElement {
  const w = app.store.project.world;
  const n = (label: string, path: (string | number)[], value: number, o: Partial<Parameters<typeof numberField>[0]> = {}) =>
    numberField({ label, value, step: 0.01, onChange: set(app, "world", path), ...o });
  return h("div", {},
    section("Start", [
      h("div", { class: "row-actions" }, ...Object.entries(TEMPLATES).map(([k, t]) => h("button", { class: "btn small", onclick: () => app.newProject(k) }, t.label))),
      h("p", { class: "note" }, "The River Valley template is procedural: terrain, river, scatter and cameras are all editable project data."),
    ], { id: "w-start", open: false }),
    section("Terrain", [
      n("Seed", ["seed"], w.seed, { step: 1, digits: 0, min: 0, max: 99999 }),
      n("Size", ["terrain", "size"], w.terrain.size, { unit: "m", step: 1, digits: 0, min: 40, max: 2000 }),
      n("Height", ["terrain", "height"], w.terrain.height, { unit: "m", step: 0.5, digits: 1, min: 0, max: 400, slider: true }),
      n("Roughness", ["terrain", "roughness"], w.terrain.roughness, { min: 0, max: 1, slider: true }),
      n("Erosion", ["terrain", "erosion"], w.terrain.erosion, { min: 0, max: 1, slider: true }),
      selectField("Resolution", String(w.terrain.resolution), [["65", "65 × 65"], ["129", "129 × 129"], ["257", "257 × 257"]], (v) => app.do("settings.set", { section: "world", path: ["terrain", "resolution"], value: Number(v) })),
    ], { id: "w-terrain", role: "geo" }),
    section("River & water", [
      toggleField("River", w.river.enabled, (v) => app.do("settings.set", { section: "world", path: ["river", "enabled"], value: v })),
      n("Width", ["river", "width"], w.river.width, { unit: "m", step: 0.1, digits: 1, min: 1, max: 60, slider: true }),
      n("Depth", ["river", "depth"], w.river.depth, { unit: "m", step: 0.05, digits: 2, min: 0.2, max: 12 }),
      n("Meander", ["river", "meander"], w.river.meander, { min: 0, max: 2, slider: true }),
      n("Flow", ["river", "flow"], w.river.flow, { unit: "m/s", step: 0.05, digits: 2, min: 0, max: 6 }),
      n("Water level", ["water", "level"], w.water.level, { unit: "m", step: 0.05, digits: 2, min: -10, max: 30 }),
    ], { id: "w-river", role: "sim" }),
    section("Weather", [
      n("Wind", ["weather", "wind"], w.weather.wind, { min: 0, max: 1, slider: true }),
      n("Wind direction", ["weather", "windDirection"], w.weather.windDirection, { unit: "°", step: 1, digits: 0, min: 0, max: 360 }),
      n("Cloud cover", ["weather", "cloud"], w.weather.cloud, { min: 0, max: 1, slider: true }),
      n("Rain", ["weather", "rain"], w.weather.rain, { min: 0, max: 1, slider: true }),
      n("Fog", ["weather", "fog"], w.weather.fog, { min: 0, max: 1, slider: true }),
      h("div", { class: "row-actions" }, badge("simulated", "PARTIAL"), h("span", { class: "dim small" }, "fog drives the preview; wind feeds the wind cache hash; cloud/rain are stored only")),
    ], { id: "w-weather" }),
    section("Large worlds", [h("p", { class: "note" }, "Streaming, tiled terrain and biome painting are planned (Documentation/NATIVE-ROADMAP.md). The prototype holds one 129² tile.")], { id: "w-stream", open: false }),
  );
}

// ---------------------------------------------------------------- MODEL

function modelStats(app: App): HTMLElement {
  const id = app.store.selected;
  const node = id ? app.viewport.nodes.get(id) : null;
  let verts = 0, tris = 0, instances = 0;
  node?.traverse((c: any) => {
    if (!c.isMesh || !c.geometry) return;
    const g = c.geometry as THREE.BufferGeometry;
    const count = c.isInstancedMesh ? c.count : 1;
    instances += c.isInstancedMesh ? c.count : 0;
    verts += g.attributes.position.count * count;
    tris += (g.index ? g.index.count / 3 : g.attributes.position.count / 3) * count;
  });
  return h("div", {},
    section("Edit mode", [
      segmented([["object", "Object"], ["vertex", "Vertex"], ["edge", "Edge"], ["face", "Face"]], "object", (v) => { if (v !== "object") toast("Component editing is planned for the native Model workspace"); }),
      h("div", { class: "row-actions" }, badge("simulated", "OBJECT MODE ONLY"), h("span", { class: "dim small" }, "extrude, bevel, booleans, sculpt and UV are planned")),
      toggleField("Snap (hold Ctrl)", false, (v) => app.viewport.setSnapping(v), "Grid 0.5 m, 15°, scale 0.1"),
    ], { id: "m-mode" }),
    section("Geometry inspection", id ? [
      readout("Vertices", Math.round(verts).toLocaleString()), readout("Triangles", Math.round(tris).toLocaleString()),
      instances ? readout("Instances", instances.toLocaleString()) : null,
      h("p", { class: "note" }, "Counts from the preview meshes (measured in this browser)."),
    ] : [h("div", { class: "empty-note" }, "Select a mesh to inspect it.")], { id: "m-geo" }),
    section("Import / export", [
      h("div", { class: "row-actions" }, h("button", { class: "btn small", onclick: () => app.saveFile() }, "Export project JSON"), h("button", { class: "btn small", onclick: () => app.openFile() }, "Import (.json / 2.0 .ebproject)")),
      h("p", { class: "note" }, "glTF/USD/OBJ geometry import is not implemented in the prototype."),
    ], { id: "m-io", open: false }),
  );
}

// ---------------------------------------------------------------- MATERIAL

function activeMaterial(app: App): Material | null {
  const p = app.store.project;
  const sel = app.store.selected;
  // follow the selection: picking an object shows its material, otherwise keep the library choice
  if (sel !== app.ui.matSel) {
    app.ui.matSel = sel;
    const m = sel ? p.objects[sel]?.material : null;
    if (m) app.ui.activeMaterial = m;
  }
  if (!app.ui.activeMaterial || !p.materials[app.ui.activeMaterial]) {
    const fromSel = sel ? p.objects[sel]?.material : null;
    app.ui.activeMaterial = fromSel ?? p.materialOrder[0] ?? null;
  }
  return app.ui.activeMaterial ? p.materials[app.ui.activeMaterial] : null;
}

function materialLibrary(app: App, ctx: { actions: HTMLElement }): HTMLElement {
  const p = app.store.project;
  const active = activeMaterial(app);
  ctx.actions.append(h("button", { class: "icon-button small", title: "New material", onclick: () => { app.ui.activeMaterial = app.do("material.add", {}) as Id; } }, svg(icon("plus"))));
  const list = h("div", { class: "mat-list" });
  for (const id of p.materialOrder) {
    const m = p.materials[id];
    const users = p.order.filter((o) => p.objects[o].material === id).length;
    list.append(h("button", { class: `mat-row${active?.id === id ? " selected" : ""}`, onclick: () => { app.ui.activeMaterial = id; app.refresh("materialLibrary"); app.refresh("materialEditor"); app.refresh("nodeGraph"); } },
      h("span", { class: "swatch", style: { background: swatchCss(m) } }), h("span", { class: "mat-name" }, m.name), h("span", { class: "spacer" }), h("span", { class: "dim small" }, `${users}`)));
  }
  return h("div", {}, list, h("p", { class: "note" }, "Materials are shared assets: editing one updates every object that uses it."));
}

const swatchCss = (m: Material) => `radial-gradient(circle at 32% 28%, rgba(255,255,255,${0.15 + (1 - m.roughness) * 0.55}), ${m.baseColor} 42%, #000 125%)`;

let preview: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; mesh: THREE.Mesh } | null = null;
function materialPreview(m: Material): HTMLElement {
  const wrap = h("div", { class: "mat-preview" });
  try {
    if (!preview) {
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      renderer.setSize(176, 176);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
      camera.position.set(0, 0.4, 3.4);
      camera.lookAt(0, 0, 0);
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.85, 64, 48), new THREE.MeshPhysicalMaterial());
      const key = new THREE.DirectionalLight(0xfff1dc, 3); key.position.set(2, 3, 2);
      const rim = new THREE.DirectionalLight(0x9fc3ff, 1.4); rim.position.set(-3, 1, -2);
      scene.add(mesh, key, rim, new THREE.HemisphereLight(0x8fa6c0, 0x2a2620, 0.7));
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshStandardMaterial({ color: 0x24262a, roughness: 0.9 }));
      floor.rotation.x = -Math.PI / 2; floor.position.y = -0.86;
      scene.add(floor);
      preview = { renderer, scene, camera, mesh };
    }
    const mat = preview.mesh.material as THREE.MeshPhysicalMaterial;
    mat.color.set(m.baseColor); mat.roughness = m.roughness; mat.metalness = m.metallic; mat.specularIntensity = m.specular;
    mat.transmission = m.transmission; mat.thickness = 0.6; mat.ior = 1.33; mat.sheen = m.subsurface; mat.sheenColor.set(m.baseColor);
    mat.clearcoat = m.wetness * 0.8; mat.emissive.set(m.baseColor); mat.emissiveIntensity = m.emission; mat.opacity = m.opacity; mat.transparent = m.opacity < 1;
    mat.needsUpdate = true;
    preview.renderer.render(preview.scene, preview.camera);
    const img = h("img", { src: preview.renderer.domElement.toDataURL(), alt: `${m.name} preview`, width: 176, height: 176 });
    wrap.append(img);
  } catch {
    wrap.append(h("span", { class: "swatch big", style: { background: swatchCss(m) } }));
  }
  return wrap;
}

function compatWarnings(m: Material): { mode: string; text: string }[] {
  const out: { mode: string; text: string }[] = [];
  if (m.transmission > 0) out.push({ mode: "Realtime", text: "Transmission is approximated by alpha blending (no refraction)." });
  if (m.subsurface > 0) out.push({ mode: "Realtime", text: "Subsurface falls back to wrapped diffuse/sheen." });
  if (m.displacement > 0) out.push({ mode: "Realtime", text: "Displacement needs Hybrid or Path (no tessellation in Realtime)." });
  if (m.layers.length > 3) out.push({ mode: "Hybrid", text: "More than three layers costs an extra material pass." });
  if (m.emission > 4) out.push({ mode: "Path", text: "Strong emitters increase noise; consider a light instead." });
  return out;
}

function materialEditor(app: App): HTMLElement {
  const m = activeMaterial(app);
  if (!m) return h("div", { class: "empty-note" }, "No materials. Create one with +.");
  const id = m.id;
  const b = (key: string) => (v: unknown, ph: Phase) => binder(app.store, "material.set", `${id}.${key}`)({ id, key, value: v }, ph);
  const n = (label: string, key: keyof Material, o: Partial<Parameters<typeof numberField>[0]> = {}) =>
    numberField({ label, value: m[key] as number, step: 0.01, min: 0, max: 1, slider: true, onChange: b(key as string), ...o });
  const warns = compatWarnings(m);
  const users = app.store.project.order.filter((o) => app.store.project.objects[o].material === id);
  return h("div", { class: "mat-editor" },
    h("div", { class: "mat-head" }, materialPreview(m), h("div", { class: "mat-meta" },
      textField("Name", m.name, (v) => app.do("material.set", { id, key: "name", value: v })),
      readout("Used by", users.length ? users.map((u) => app.store.project.objects[u].name).slice(0, 3).join(", ") + (users.length > 3 ? ` +${users.length - 3}` : "") : "nothing"),
      h("div", { class: "row-actions" },
        h("button", { class: "btn small", disabled: !app.store.session.selection.length, onclick: () => app.do("material.assign", { material: id }) }, "Assign to selection"),
        h("button", { class: "btn small", onclick: () => { app.ui.activeMaterial = app.do("material.add", { from: id }); } }, "Duplicate"),
        h("button", { class: "btn small danger", onclick: () => { app.do("material.delete", { id }); app.ui.activeMaterial = null; } }, "Delete")))),
    section("Surface", [
      colorField("Base colour", m.baseColor, b("baseColor")),
      n("Roughness", "roughness"), n("Metallic", "metallic"), n("Specular", "specular"),
      n("Transmission", "transmission"), n("Subsurface", "subsurface"), n("Wetness", "wetness"),
      n("Emission", "emission", { max: 20, step: 0.05 }), n("Opacity", "opacity"), n("Displacement", "displacement", { unit: "m", max: 0.5, step: 0.005 }),
    ], { id: "mat-surface", role: "material" }),
    section("Procedural", [
      selectField("Pattern", m.procedural, ["none", "noise", "strata", "bark", "moss"], (v) => app.do("material.set", { id, key: "procedural", value: v })),
      n("Scale", "proceduralScale", { min: 0.05, max: 20, step: 0.05, slider: false }),
    ], { id: "mat-proc" }),
    section("Layers", [
      ...m.layers.map((l, i) => h("div", { class: "layer-row" },
        h("span", { class: "swatch small", style: { background: l.color } }), h("span", {}, l.name), h("span", { class: "dim small" }, l.mask),
        numberField({ label: "Amt", value: l.amount, step: 0.01, min: 0, max: 1, onChange: (v, ph) => binder(app.store, "material.set", `${id}.layer${i}`)({ id, key: ["layers", i, "amount"], value: v }, ph) }),
        h("button", { class: "icon-button small", title: "Remove layer", onclick: () => app.do("material.set", { id, key: "layers", value: m.layers.filter((_, j) => j !== i) }) }, svg(icon("close"))))),
      selectField("Add layer", "", [["", "Add…"], ["slope", "Rock on slopes"], ["height", "Snow by height"], ["noise", "Noise breakup"], ["wetness", "Wet bank"]] as any, (v) => {
        if (!v) return;
        app.do("material.set", { id, key: "layers", value: [...m.layers, { id: `lay${Date.now() % 100000}`, name: v === "slope" ? "Rock on slopes" : v === "height" ? "Snow" : v === "wetness" ? "Wet bank" : "Breakup", mask: v, amount: 0.5, color: v === "height" ? "#eef2f5" : v === "wetness" ? "#3b3a2f" : "#7b7466", roughness: 0.6 }] });
      }),
    ], { id: "mat-layers" }),
    section("Renderer compatibility", warns.length ? warns.map((w) => h("div", { class: "warn-row" }, svg(icon("warn"), "icon warn"), h("strong", {}, `EB ${w.mode}: `), w.text)) : [h("div", { class: "ok-row" }, svg(icon("check"), "icon ok"), "No known limitations in any mode.")], { id: "mat-compat", extra: badge("hypothesized", "RULES HYPOTHESIZED") }),
  );
}

function nodeGraph(app: App): HTMLElement {
  const m = activeMaterial(app);
  if (!m) return h("div", { class: "empty-note" }, "No material selected.");
  const nodes: { id: string; title: string; x: number; y: number; rows: string[]; role: string }[] = [];
  const pos = (app.ui.nodePos ??= {}) as Record<string, [number, number]>;
  const put = (id: string, title: string, x: number, y: number, rows: string[], role = "") => nodes.push({ id, title, x: pos[`${m.id}:${id}`]?.[0] ?? x, y: pos[`${m.id}:${id}`]?.[1] ?? y, rows, role });
  put("tex", m.procedural === "none" ? "Constant" : `${m.procedural[0].toUpperCase()}${m.procedural.slice(1)} texture`, 20, 30, [`scale ${fmtNum(m.proceduralScale, 2)}`, "→ colour", "→ height"]);
  m.layers.forEach((l, i) => put(`layer${i}`, `Layer · ${l.name}`, 230, 20 + i * 92, [`mask ${l.mask}`, `amount ${fmtNum(l.amount, 2)}`, `colour ${l.color}`]));
  put("bsdf", "EB Surface BSDF", 450, 30, [`base ${m.baseColor}`, `rough ${fmtNum(m.roughness, 2)}  metal ${fmtNum(m.metallic, 2)}`, `trans ${fmtNum(m.transmission, 2)}  sss ${fmtNum(m.subsurface, 2)}`, `wet ${fmtNum(m.wetness, 2)}  emit ${fmtNum(m.emission, 2)}`], "material");
  put("out", "Material output", 680, 60, ["surface", `displace ${fmtNum(m.displacement, 3)} m`]);
  const W = 900, H = Math.max(220, 40 + m.layers.length * 92);
  const svgEl = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svgEl.setAttribute("class", "node-graph");
  svgEl.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const NW = 180;
  const nodeH = (n: { rows: string[] }) => 26 + n.rows.length * 16;
  const link = (a: string, b: string) => {
    const A = nodes.find((n) => n.id === a)!, B = nodes.find((n) => n.id === b)!;
    const x1 = A.x + NW, y1 = A.y + 34, x2 = B.x, y2 = B.y + 34;
    const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p.setAttribute("d", `M${x1} ${y1} C${x1 + 60} ${y1} ${x2 - 60} ${y2} ${x2} ${y2}`);
    p.setAttribute("class", "edge");
    svgEl.appendChild(p);
  };
  const prev = m.layers.length ? m.layers.map((_, i) => `layer${i}`) : [];
  for (const l of prev) link("tex", l);
  for (const l of prev) link(l, "bsdf");
  if (!prev.length) link("tex", "bsdf");
  link("bsdf", "out");
  for (const n of nodes) {
    const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
    g.setAttribute("class", `node ${n.role}`);
    g.setAttribute("transform", `translate(${n.x} ${n.y})`);
    g.innerHTML = `<rect width="${NW}" height="${nodeH(n)}" rx="4"/><rect class="node-head" width="${NW}" height="20" rx="4"/><text class="node-title" x="8" y="14">${esc(n.title)}</text>` +
      n.rows.map((r, i) => `<text x="8" y="${38 + i * 16}">${esc(r)}</text>`).join("") +
      `<circle class="port" cx="0" cy="34" r="4"/><circle class="port" cx="${NW}" cy="34" r="4"/>`;
    g.addEventListener("pointerdown", (e) => {
      const pt0 = { x: e.clientX, y: e.clientY, nx: n.x, ny: n.y };
      const scale = W / (svgEl.getBoundingClientRect().width || W);
      (g as any).setPointerCapture?.(e.pointerId);
      const move = (ev: PointerEvent) => { n.x = pt0.nx + (ev.clientX - pt0.x) * scale; n.y = pt0.ny + (ev.clientY - pt0.y) * scale; g.setAttribute("transform", `translate(${n.x} ${n.y})`); pos[`${m.id}:${n.id}`] = [n.x, n.y]; };
      const up = () => { g.removeEventListener("pointermove", move as any); g.removeEventListener("pointerup", up); app.refresh("nodeGraph"); };
      g.addEventListener("pointermove", move as any);
      g.addEventListener("pointerup", up);
    });
    svgEl.appendChild(g);
  }
  return h("div", { class: "node-wrap" }, h("div", { class: "row-actions" }, badge("simulated", "VIEW OF LAYERED MATERIAL"), h("span", { class: "dim small" }, "nodes are generated from the shared material; drag to arrange; graph authoring is planned")), svgEl as unknown as HTMLElement);
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

// ---------------------------------------------------------------- SIMULATE

function simSettings(app: App): HTMLElement {
  const p = app.store.project;
  const sims = report(p).filter((r) => r.kind === "simulation");
  return h("div", {},
    section("Solver", [
      numberField({ label: "Substeps", value: p.simulate.substeps, step: 1, min: 1, max: 32, digits: 0, onChange: set(app, "simulate", ["substeps"]) }),
      numberField({ label: "Wind response", value: p.simulate.windResponse, step: 0.01, min: 0, max: 2, slider: true, onChange: set(app, "simulate", ["windResponse"]) }),
      readout("Simulated range", `${p.animation.start}–${p.animation.end} (${p.animation.end - p.animation.start + 1} frames)`),
    ], { id: "s-solver", role: "sim" }),
    section("Caches", sims.map((r) => h("div", { class: "dep-row" },
      h("span", { class: `status-dot ${r.status === "valid" ? "ok" : r.status === "stale" ? "warn" : r.status === "building" ? "sim" : "dim"}` }),
      h("span", { class: "dep-label" }, r.label), h("span", { class: "dim small" }, `${r.frames} f`), h("span", { class: "spacer" }),
      h("button", { class: "btn small", disabled: r.status === "valid" || r.status === "building", onclick: () => buildCache(app, r.key) }, r.status === "building" ? "Baking…" : "Bake"))), { id: "s-caches", extra: badge("simulated") }),
    section("Diagnostics", [
      h("p", { class: "note" }, "Water, rigid bodies, particles, cloth, hair and destruction solvers are not run in the browser prototype. Cache state, invalidation by dependency and timeline-range coupling are real project logic; the Simulate workspace shares the animation clock with Animate and Cinema."),
    ], { id: "s-diag", open: false }),
  );
}

// ---------------------------------------------------------------- ANIMATE

function dopeSheet(app: App, ctx: { actions: HTMLElement }): HTMLElement {
  const s = app.store, p = s.project;
  const sel = new Set(s.session.selection);
  const tracks = p.animation.tracks.filter((t) => !sel.size || sel.has(t.target));
  const frame = s.session.frame;
  const start = p.animation.start, end = Math.max(p.animation.end, ...tracks.flatMap((t) => t.keys.map((k) => k.frame)));
  const id = s.selected;
  ctx.actions.append(
    h("button", { class: "btn small", disabled: !id, title: "Key transform (I)", onclick: () => app.do("key.transform") }, svg(icon("key")), "Key"),
    ...(["bob", "spin", "drift"] as const).map((preset) => h("button", { class: "btn small", disabled: !id, title: `Reusable motion preset over 48 frames from the playhead`, onclick: () => app.do("anim.preset", { id, preset, start: frame, length: 48 }) }, preset)));
  if (!tracks.length) return h("div", { class: "empty-note" }, sel.size ? "No animation on the selection. Press I to key its transform or use a motion preset." : "No animation tracks. Select an object and press I.");
  const active = tracks.find((t) => t.id === app.ui.activeTrack) ?? tracks[0];
  const rows = h("div", { class: "dope" });
  const W = 100;
  const fx = (f: number) => ((f - start) / Math.max(1, end - start)) * W;
  for (const t of tracks) {
    const o = p.objects[t.target];
    const lane = h("div", { class: "dope-lane" }, h("div", { class: "dope-playhead", style: { left: `${fx(frame)}%` } }),
      ...t.keys.map((k) => h("button", { class: `dope-key${k.frame === Math.round(frame) ? " now" : ""}`, style: { left: `${fx(k.frame)}%` }, title: `frame ${k.frame} = ${fmtNum(k.value, 3)} (${k.interp}) · click to go, Alt-click to delete`,
        onclick: (e: MouseEvent) => { if (e.altKey) app.do("key.delete", { target: t.target, path: t.path, frame: k.frame }); else app.setFrame(k.frame); } })));
    rows.append(h("div", { class: `dope-row${t.id === active.id ? " selected" : ""}`, onclick: () => { app.ui.activeTrack = t.id; app.refresh("dopeSheet"); } },
      h("span", { class: "dope-name" }, h("span", {}, o?.name ?? t.target), h("span", { class: "dim mono small" }, ` ${t.path.replace("transform.", "").replace(/\.(\d)$/, (_, c) => "." + "xyz"[Number(c)])}`)), lane,
      h("button", { class: "icon-button small", title: "Delete track", onclick: (e: MouseEvent) => { e.stopPropagation(); app.do("track.delete", { id: t.id }); } }, svg(icon("close")))));
  }
  // curve editor for the active track
  const ks = active.keys;
  const vmin = Math.min(...ks.map((k) => k.value)), vmax = Math.max(...ks.map((k) => k.value));
  const span = vmax - vmin || 1;
  const pts: string[] = [];
  for (let i = 0; i <= 120; i++) {
    const f = start + ((end - start) * i) / 120;
    let v = ks[0].value;
    if (f >= ks[ks.length - 1].frame) v = ks[ks.length - 1].value;
    else if (f > ks[0].frame) {
      let j = 0; while (j < ks.length - 2 && ks[j + 1].frame <= f) j++;
      const a = ks[j], b = ks[j + 1], u = (f - a.frame) / (b.frame - a.frame);
      const e = a.interp === "step" ? 0 : a.interp === "linear" ? u : u * u * (3 - 2 * u);
      v = a.value + (b.value - a.value) * e;
    }
    pts.push(`${(i / 120) * 600},${110 - ((v - vmin) / span) * 100}`);
  }
  const curve = h("div", { class: "curve-editor" },
    h("div", { class: "row-actions" }, h("strong", {}, "Curve · "), h("span", { class: "mono" }, `${p.objects[active.target]?.name} ${active.path}`), h("span", { class: "spacer" }),
      selectField("Interpolation", ks[0].interp, ["ease", "linear", "step", "bezier"], (v) => {
        const i = p.animation.tracks.findIndex((t) => t.id === active.id);
        app.do("settings.set", { section: "animation", path: ["tracks", i, "keys"], value: active.keys.map((k) => ({ ...k, interp: v })) });
      })),
    h("div", { class: "curve-svg", html: `<svg viewBox="-4 -6 608 124" preserveAspectRatio="none"><path class="curve-grid" d="M0 10H600M0 60H600M0 110H600"/><polyline class="curve-line" points="${pts.join(" ")}"/>${ks.map((k) => `<rect class="curve-key" x="${(fx(k.frame) / 100) * 600 - 3}" y="${110 - ((k.value - vmin) / span) * 100 - 3}" width="6" height="6" transform="rotate(45 ${(fx(k.frame) / 100) * 600} ${110 - ((k.value - vmin) / span) * 100})"/>`).join("")}<line class="curve-playhead" x1="${(fx(frame) / 100) * 600}" x2="${(fx(frame) / 100) * 600}" y1="-6" y2="118"/></svg>` }),
    h("div", { class: "dim small mono" }, `${fmtNum(vmin, 3)} … ${fmtNum(vmax, 3)} · frames ${start}–${end}`));
  return h("div", { class: "animate" }, rows, curve);
}

// ---------------------------------------------------------------- CINEMA

function shotList(app: App, ctx: { actions: HTMLElement }): HTMLElement {
  const s = app.store, p = s.project, fps = p.animation.fps;
  const cams = p.order.filter((id) => p.objects[id].kind === "camera");
  ctx.actions.append(
    h("button", { class: "icon-button small", title: "Add shot for the selected or active camera", onclick: () => app.do("shot.add", {}) }, svg(icon("plus"))),
    h("button", { class: "btn small", title: "Close gaps between shots", onclick: () => app.do("shot.ripple") }, "Ripple"));
  const list = h("div", { class: "shot-list" });
  const current = p.cinema.shots.find((sh) => s.session.frame >= sh.start && s.session.frame <= sh.end);
  p.cinema.shots.slice().sort((a, b) => a.start - b.start).forEach((sh, n) => {
    const on = current?.id === sh.id;
    const dur = sh.end - sh.start + 1;
    const setShot = (key: string) => (v: unknown, ph: Phase) => binder(s, "shot.set", `${sh.id}.${key}`)({ id: sh.id, key, value: v }, ph);
    const card = h("div", { class: `shot${on ? " current" : ""}`, style: { "--shot": sh.color } as any },
      h("div", { class: "shot-head", onclick: () => { app.setFrame(sh.start); if (p.objects[sh.camera]) s.select([sh.camera]); } },
        h("span", { class: "shot-num mono" }, String(n + 1).padStart(2, "0")), h("span", { class: "shot-name" }, sh.name), h("span", { class: "spacer" }),
        h("span", { class: "mono dim small" }, `${timecode(sh.start, fps).slice(3)} · ${(dur / fps).toFixed(2)} s`)),
      h("div", { class: "shot-body" },
        textField("Name", sh.name, (v) => app.do("shot.set", { id: sh.id, key: "name", value: v })),
        selectField("Camera", sh.camera, cams.map((c) => [c, p.objects[c].name] as [string, string]), (v) => app.do("shot.set", { id: sh.id, key: "camera", value: v })),
        h("div", { class: "pair" },
          numberField({ label: "In", value: sh.start, step: 1, min: 0, digits: 0, onChange: setShot("start") }),
          numberField({ label: "Out", value: sh.end, step: 1, min: 0, digits: 0, onChange: setShot("end") })),
        h("div", { class: "pair" },
          selectField("Move", sh.rig, [["free", "Free / keyed"], ["dolly", "Dolly"], ["crane", "Crane"], ["orbit", "Orbit"]], (v) => app.do("shot.set", { id: sh.id, key: "rig", value: v })),
          selectField("Ease", sh.ease, ["linear", "ease", "ease-in", "ease-out"], (v) => app.do("shot.set", { id: sh.id, key: "ease", value: v }))),
        sh.rig !== "free" ? numberField({ label: sh.rig === "orbit" ? "Orbit" : "Travel", value: sh.rigAmount, unit: sh.rig === "orbit" ? "°" : "m", step: sh.rig === "orbit" ? 1 : 0.1, digits: 1, onChange: setShot("rigAmount") }) : null,
        sh.rig === "orbit" ? numberField({ label: "Radius", value: sh.rigRadius, unit: "m", step: 0.1, min: 0.5, max: 200, digits: 1, onChange: setShot("rigRadius") }) : null,
        h("div", { class: "row-actions" },
          h("button", { class: "btn small", onclick: () => s.setSession({ lookThrough: sh.camera }) }, "Pilot camera"),
          h("button", { class: "btn small", onclick: () => app.do("render.enqueue", { shot: sh.id }) && toast(`Queued “${sh.name}” for render`) }, "Queue render"),
          h("span", { class: "spacer" }),
          h("button", { class: "icon-button small danger", title: "Delete shot", onclick: () => app.do("shot.delete", { id: sh.id }) }, svg(icon("close"))))));
    list.append(card);
  });
  if (!p.cinema.shots.length) list.append(h("div", { class: "empty-note" }, cams.length ? "No shots yet. Select a camera and press + to add a shot." : "Create a camera from the current view (⌘⌥C), then add a shot."));
  const total = p.cinema.shots.reduce((a, sh) => a + sh.end - sh.start + 1, 0);
  return h("div", {}, h("div", { class: "seq-summary mono small" }, `${p.cinema.shots.length} shots · ${total} frames · ${(total / fps).toFixed(2)} s @ ${fps} fps`), list);
}

function monitors(app: App): HTMLElement {
  const s = app.store, p = s.project;
  const cams = p.order.filter((id) => p.objects[id].kind === "camera");
  const grid = h("div", { class: "monitors" });
  const canvases: [Id, HTMLCanvasElement][] = [];
  const programCam = (() => { const sh = p.cinema.shots.find((x) => s.session.frame >= x.start && s.session.frame <= x.end); return sh?.camera ?? p.cinema.activeCamera; })();
  for (const id of cams) {
    const c = h("canvas", { width: 192, height: 108, class: "monitor-canvas" }) as HTMLCanvasElement;
    canvases.push([id, c]);
    grid.append(h("button", { class: `monitor${programCam === id ? " program" : ""}${s.session.lookThrough === id ? " looking" : ""}`, title: "Click to look through", onclick: () => s.setSession({ lookThrough: id }) },
      c, h("span", { class: "monitor-label" }, programCam === id ? h("span", { class: "tally" }, "PGM") : null, p.objects[id].name)));
  }
  const paint = () => {
    try { for (const [id, c] of canvases) { const ctx = c.getContext("2d"); if (ctx) app.viewport.thumbnailTo(id, ctx, 192, 108); } }
    catch (e) { console.warn("monitor", e); }
  };
  setTimeout(paint, 30);
  const timer = setInterval(() => { if (!grid.isConnected) { clearInterval(timer); return; } if (!s.session.playing) paint(); }, 1500);
  if (!cams.length) grid.append(h("div", { class: "empty-note" }, "No cameras."));
  return h("div", {}, grid, h("p", { class: "note" }, "Camera monitors render each camera at the playhead (WebGL preview)."));
}

function cinemaCamera(app: App): HTMLElement {
  const s = app.store, p = s.project;
  const look = s.session.lookThrough;
  const pick = s.selected && p.objects[s.selected]?.camera ? s.selected : look && look !== PROGRAM ? look : (p.cinema.shots.find((x) => s.session.frame >= x.start && s.session.frame <= x.end)?.camera ?? p.cinema.activeCamera);
  if (!pick || !p.objects[pick]) return h("div", { class: "empty-note" }, "No camera. Press ⌘⌥C to create one from the current view.");
  return h("div", {}, h("div", { class: "cam-title" }, svg(icon("camera"), "icon role-camera"), h("strong", {}, p.objects[pick].name),
    h("span", { class: "spacer" }), h("span", { class: "dim small" }, s.selected === pick ? "selected" : "on the cut track")), ...cameraSections(app, p.objects[pick]));
}

function guides(app: App): HTMLElement {
  const g = app.store.project.cinema.guides;
  const t = (k: keyof typeof g, label: string) => toggleField(label, g[k] as boolean, (v) => app.do("settings.set", { section: "cinema", path: ["guides", k], value: v }));
  return h("div", {},
    section("Composition", [
      selectField("Aspect", g.aspect, ["16:9", "2.39:1", "1.85:1", "4:3", "1:1"], (v) => app.do("settings.set", { section: "cinema", path: ["guides", "aspect"], value: v })),
      t("thirds", "Rule of thirds"), t("golden", "Golden section"), t("center", "Centre mark"), t("safe", "Action / title safe"),
      h("p", { class: "note" }, "Guides draw when the viewport looks through a camera (C on a selected camera, ⇧C for the cut track)."),
    ], { id: "c-guides" }),
    section("Audio", [h("div", { class: "row-actions" }, badge("simulated", "PLANNED")), h("p", { class: "note" }, "Audio tracks and sync are planned; the prototype timeline has no audio lane.")], { id: "c-audio", open: false }));
}

function sequence(app: App, ctx: { actions: HTMLElement; body: HTMLElement }): HTMLElement {
  return timeline(app, ctx, { tall: true });
}

// ---------------------------------------------------------------- LIGHT

function sunSky(app: App): HTMLElement {
  const p = app.store.project, L = p.light;
  const st = sunState(L);
  const ev = app.viewport.currentEV();
  const hhmm = (t: number) => `${String(Math.floor(t)).padStart(2, "0")}:${String(Math.round((t % 1) * 60) % 60).padStart(2, "0")}`;
  return h("div", {},
    section("Sun & sky", [
      numberField({ label: "Time of day", value: L.timeOfDay, unit: hhmm(L.timeOfDay), step: 0.05, min: 0, max: 24, digits: 2, slider: true, onChange: set(app, "light", ["timeOfDay"]) }),
      numberField({ label: "Day of year", value: L.dayOfYear, step: 1, min: 1, max: 365, digits: 0, slider: true, onChange: set(app, "light", ["dayOfYear"]) }),
      numberField({ label: "Latitude", value: L.latitude, unit: "°", step: 0.1, min: -89, max: 89, digits: 1, onChange: set(app, "light", ["latitude"]) }),
      numberField({ label: "North offset", value: L.northOffset, unit: "°", step: 1, min: -180, max: 180, digits: 0, onChange: set(app, "light", ["northOffset"]) }),
      sunDiagram(L),
      readout("Sun", `${fmtNum(st.elevation, 1)}° elev · ${fmtNum(st.azimuth, 0)}° az`),
      readout("Illuminance", `${Math.round(st.illuminance).toLocaleString()} lx (clear-sky approx.)`),
      readout("Sun colour", `${Math.round(st.temperature)} K`),
      numberField({ label: "Sun intensity", value: L.sunIntensity, step: 0.01, min: 0, max: 4, slider: true, onChange: set(app, "light", ["sunIntensity"]) }),
      numberField({ label: "Sky intensity", value: L.skyIntensity, step: 0.01, min: 0, max: 4, slider: true, onChange: set(app, "light", ["skyIntensity"]) }),
      numberField({ label: "Turbidity", value: L.turbidity, step: 0.05, min: 1, max: 10, digits: 2, onChange: set(app, "light", ["turbidity"]) }),
    ], { id: "l-sun", role: "light" }),
    section("Exposure", [
      toggleField("Auto exposure", L.autoExposure, (v) => app.do("settings.set", { section: "light", path: ["autoExposure"], value: v }), "Incident-meter EV100 from scene illuminance"),
      numberField({ label: "EV100", value: ev, step: 0.05, min: -6, max: 20, digits: 2, disabled: L.autoExposure, onChange: set(app, "light", ["exposure"]) }),
      readout("Metered", `EV ${fmtNum(meteredEV100(Math.max(1, st.illuminance)), 2)}`),
      h("p", { class: "note" }, "Lights in the preview are scaled so that EV 13.3 maps to unit exposure; auto exposure keeps dawn and noon comparable, manual EV shows the true change."),
    ], { id: "l-exp" }),
    section("Shadows & GI", [
      toggleField("Sun shadows", L.shadows, (v) => app.do("settings.set", { section: "light", path: ["shadows"], value: v })),
      selectField("Global illumination", L.gi, [["off", "Off"], ["probes", "Probes (Realtime)"], ["hybrid", "Hybrid cache"], ["path", "Path traced"]], (v) => app.do("settings.set", { section: "light", path: ["gi"], value: v })),
      h("div", { class: "row-actions" }, badge("simulated"), h("span", { class: "dim small" }, "GI mode is stored and hashed into the probe cache; the WebGL preview uses a hemisphere light")),
    ], { id: "l-gi", open: false }),
    section("Compare", [
      h("div", { class: "row-actions" },
        h("button", { class: "btn small", onclick: () => { app.ui.lightA = structuredClone(app.store.project.light); toast("Stored lighting A"); app.refresh("sunSky"); } }, "Store A"),
        h("button", { class: "btn small", onclick: () => { app.ui.lightB = structuredClone(app.store.project.light); toast("Stored lighting B"); app.refresh("sunSky"); } }, "Store B"),
        h("button", { class: "btn small", disabled: !app.ui.lightA, onclick: () => applyLight(app, app.ui.lightA) }, "Show A"),
        h("button", { class: "btn small", disabled: !app.ui.lightB, onclick: () => applyLight(app, app.ui.lightB) }, "Show B")),
      h("p", { class: "note" }, "A/B states are undoable lighting changes over the same scene and cameras."),
    ], { id: "l-cmp", open: false }),
  );
}

function applyLight(app: App, L: any): void {
  app.store.beginInteraction("light-ab");
  for (const [k, v] of Object.entries(L)) app.store.dispatch("settings.set", { section: "light", path: [k], value: v }, { merge: "ab" });
  app.store.endInteraction();
}

function sunDiagram(L: { dayOfYear: number; latitude: number; timeOfDay: number; northOffset: number }): HTMLElement {
  const R = 56, cx = 70, cy = 66;
  const pt = (az: number, el: number) => {
    const r = R * (1 - Math.max(0, el) / 90);
    const a = ((az + L.northOffset) * Math.PI) / 180;
    return [cx + r * Math.sin(a), cy - r * Math.cos(a)];
  };
  const path: string[] = [];
  for (let t = 0; t <= 24; t += 0.25) {
    const s = sunAngles(L.dayOfYear, t, L.latitude);
    if (s.elevation >= 0) path.push(pt(s.azimuth, s.elevation).map((v) => v.toFixed(1)).join(","));
  }
  const now = sunAngles(L.dayOfYear, L.timeOfDay, L.latitude);
  const [sx, sy] = pt(now.azimuth, now.elevation);
  const html = `<svg viewBox="0 0 140 132" class="sun-diagram" role="img" aria-label="Sun path: elevation rings, azimuth with north up">
    <circle cx="${cx}" cy="${cy}" r="${R}" class="ring"/><circle cx="${cx}" cy="${cy}" r="${R * 2 / 3}" class="ring dim"/><circle cx="${cx}" cy="${cy}" r="${R / 3}" class="ring dim"/>
    <text x="${cx}" y="8" class="lbl">N</text><text x="${cx + R + 6}" y="${cy + 3}" class="lbl">E</text><text x="${cx}" y="${cy + R + 10}" class="lbl">S</text><text x="${cx - R - 8}" y="${cy + 3}" class="lbl">W</text>
    <polyline points="${path.join(" ")}" class="sun-path"/>
    ${now.elevation >= 0 ? `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="5" class="sun-dot"/>` : `<text x="${cx}" y="${cy + 3}" class="lbl">below horizon</text>`}
  </svg>`;
  return h("div", { class: "sun-wrap", html });
}

function lightPresets(app: App): HTMLElement {
  const presets: [string, number, number, number][] = [["First light", 6.2, 172, 0.15], ["Morning", 9.5, 172, 0.1], ["High noon", 12.5, 172, 0.05], ["Golden hour", 19.6, 172, 0.2], ["Dusk", 21.2, 172, 0.35], ["Winter noon", 12.2, 355, 0.25]];
  return h("div", { class: "presets" }, ...presets.map(([name, t, d, fog]) => h("button", { class: "preset", onclick: () => {
    app.store.beginInteraction("preset");
    app.store.dispatch("settings.set", { section: "light", path: ["timeOfDay"], value: t }, { merge: "p" });
    app.store.dispatch("settings.set", { section: "light", path: ["dayOfYear"], value: d }, { merge: "p" });
    app.store.dispatch("settings.set", { section: "world", path: ["weather", "fog"], value: fog }, { merge: "p" });
    app.store.endInteraction();
  } }, svg(icon("sun"), "icon role-light"), h("span", {}, name), h("span", { class: "dim mono small" }, `${String(Math.floor(t)).padStart(2, "0")}:${String(Math.round((t % 1) * 60)).padStart(2, "0")}`))),
  h("p", { class: "note" }, "Presets change time, day and fog as one undo step. Artificial lights are objects (add from + or Assets)."));
}

// ---------------------------------------------------------------- COMPOSITE

function grade(app: App): HTMLElement {
  const c = app.store.project.composite;
  const n = (label: string, key: keyof typeof c, min: number, max: number, step = 0.01) => numberField({ label, value: c[key] as number, step, min, max, slider: true, onChange: set(app, "composite", [key]) });
  return h("div", {},
    h("div", { class: "row-actions pad" }, toggleField("Before / after", c.compare, (v) => app.do("settings.set", { section: "composite", path: ["compare"], value: v })), badge("simulated", "CSS PREVIEW")),
    section("Primary", [n("Exposure", "exposure", -4, 4), n("Contrast", "contrast", 0.5, 1.6), n("Saturation", "saturation", 0, 2), n("Temperature", "temperature", -1, 1), n("Tint", "tint", -1, 1)], { id: "g-primary" }),
    section("Lift / gamma / gain", [n("Lift", "lift", -0.5, 0.5), n("Gamma", "gamma", 0.5, 2), n("Gain", "gain", 0.5, 2)], { id: "g-lgg" }),
    section("Lens & film", [n("Vignette", "vignette", 0, 1), n("Grain", "grain", 0, 1), n("Bloom", "bloom", 0, 1),
      selectField("LUT", c.lut, [["none", "None (ACES display)"], ["eb-film", "EB Film"], ["eb-bleach", "Bleach bypass"], ["eb-cool", "Cool night"]], (v) => app.do("settings.set", { section: "composite", path: ["lut"], value: v }))], { id: "g-lens" }),
    h("p", { class: "note" }, "The preview grades the display image with CSS filters. The native pipeline grades scene-linear EXR with an ACES output transform; bloom, gamma and LUTs are stored but not previewed."));
}

function renderLayers(app: App): HTMLElement {
  const passes = ["Beauty", "Diffuse", "Specular", "Transmission", "Volume", "Depth", "Motion vectors", "Cryptomatte"];
  return h("div", {}, h("div", { class: "row-actions pad" }, badge("simulated", "PLANNED PASSES")),
    ...passes.map((name, i) => h("div", { class: `layer-row${i === 0 ? " selected" : ""}` }, svg(icon("stack")), h("span", {}, name), h("span", { class: "spacer" }), h("span", { class: "dim small" }, i === 0 ? "preview" : "native only"))),
    h("p", { class: "note" }, "Linear render layers come from EB Hybrid/Path output in the native app. The browser shows the beauty preview only."),
    void app);
}

// ---------------------------------------------------------------- RENDER

const PRESETS: Record<string, { w: number; h: number; hybrid: number; path: number; denoise: boolean }> = {
  draft: { w: 1280, h: 720, hybrid: 4, path: 32, denoise: true },
  review: { w: 1920, h: 1080, hybrid: 8, path: 128, denoise: true },
  final: { w: 3840, h: 2160, hybrid: 10, path: 256, denoise: true },
};

function renderSettings(app: App): HTMLElement {
  const r = app.store.project.render;
  const applyPreset = (k: string) => {
    const pr = PRESETS[k];
    app.store.beginInteraction("preset");
    const d = (path: (string | number)[], value: unknown) => app.store.dispatch("settings.set", { section: "render", path, value }, { merge: "preset" });
    d(["preset"], k);
    if (pr) { d(["width"], pr.w); d(["height"], pr.h); d(["spp", "hybrid"], pr.hybrid); d(["spp", "path"], pr.path); d(["denoise"], pr.denoise); }
    app.store.endInteraction();
  };
  return h("div", {},
    section("Mode", [
      segmented([["realtime", "EB Realtime"], ["hybrid", "EB Hybrid"], ["path", "EB Path"]], r.mode, (v) => app.do("settings.set", { section: "render", path: ["mode"], value: v }), "wide"),
      h("p", { class: "note" }, r.mode === "realtime" ? "Rasterised, interactive quality; for previews and dailies." : r.mode === "hybrid" ? "Raster visibility with selective rays and temporal reuse; the primary film mode." : "Progressive path tracing for reference and final validation."),
      selectField("Preset", r.preset, [["draft", "Draft · 720p"], ["review", "Review · 1080p"], ["final", "Final · 4K"], ["custom", "Custom"]], (v) => applyPreset(v)),
    ], { id: "r-mode" }),
    section("Output", [
      h("div", { class: "pair" },
        numberField({ label: "Width", value: r.width, unit: "px", step: 2, min: 64, max: 8192, digits: 0, onChange: set(app, "render", ["width"]) }),
        numberField({ label: "Height", value: r.height, unit: "px", step: 2, min: 64, max: 8192, digits: 0, onChange: set(app, "render", ["height"]) })),
      selectField("Frame rate", String(r.fps), [["24", "24 fps"], ["25", "25 fps"], ["30", "30 fps"], ["60", "60 fps"]], (v) => app.do("settings.set", { section: "render", path: ["fps"], value: Number(v) })),
      numberField({ label: "Hybrid spp", value: r.spp.hybrid, step: 1, min: 1, max: 128, digits: 0, onChange: set(app, "render", ["spp", "hybrid"]) }),
      numberField({ label: "Path spp", value: r.spp.path, step: 1, min: 1, max: 8192, digits: 0, onChange: set(app, "render", ["spp", "path"]) }),
      toggleField("Denoise", r.denoise, (v) => app.do("settings.set", { section: "render", path: ["denoise"], value: v })),
      selectField("Format", r.format, [["exr-sequence", "OpenEXR sequence (linear)"], ["png-sequence", "PNG sequence"], ["prores-4444", "ProRes 4444"], ["h264", "H.264 review"]], (v) => app.do("settings.set", { section: "render", path: ["format"], value: v })),
    ], { id: "r-out" }),
    section("Viewport (independent)", [
      selectField("Viewport mode", r.viewportMode, [["realtime", "Realtime"], ["hybrid", "Hybrid"], ["path", "Path"]], (v) => app.do("settings.set", { section: "render", path: ["viewportMode"], value: v })),
      numberField({ label: "Viewport scale", value: r.viewportQuality, step: 0.05, min: 0.25, max: 1, slider: true, onChange: (v, ph) => { set(app, "render", ["viewportQuality"])(v, ph); if (ph !== "drag") app.viewport.resize(); } }),
      h("p", { class: "note" }, "Viewport quality never changes final export settings."),
    ], { id: "r-vp", open: false }),
  );
}

export function shotFrames(app: App): { frames: number; spp: number; name: string }[] {
  const p = app.store.project, r = p.render;
  const spp = r.mode === "path" ? r.spp.path : r.spp.hybrid;
  if (!p.cinema.shots.length) return [{ frames: p.animation.end - p.animation.start + 1, spp, name: "Range" }];
  return p.cinema.shots.map((s) => ({ frames: s.end - s.start + 1, spp, name: s.name }));
}

function estimate(app: App): HTMLElement {
  const p = app.store.project, r = p.render;
  const shots = shotFrames(app);
  const e = estimateShots(shots, r.mode, r.width, r.height);
  const frames = shots.reduce((a, s) => a + s.frames, 0);
  const m = estimateModel(), loo = looCheck(), lup = lupineSlope();
  const budget = 900; // 15-minute production ceiling for the 60 s film (docs/Phase-6.7.md)
  const scaledBudget = (budget * frames) / 1440;
  const sceneWarn = e.warnings.find((w) => w.startsWith("Scene content"));
  return h("div", { class: "estimate" },
    h("div", { class: "est-big" }, h("span", { class: "mono" }, formatDuration(e.seconds)), badge(e.label === "estimated" ? "estimated" : "hypothesized")),
    h("div", { class: "est-range mono dim" }, `range ${formatDuration(e.low)} – ${formatDuration(e.high)} · ${frames} frames · ${fmtNum(e.perFrameMs, 0)} ms/frame`),
    e.looMapePct !== undefined ? h("div", { class: "est-error small", title: "Each historical A4 shot predicted from the other seven" },
      `Model error (leave-one-shot-out on 8 historical shots): ${e.looMapePct.toFixed(1)}% frames-weighted, worst ${e.looRangePct![0].toFixed(0)}% / +${e.looRangePct![1].toFixed(0)}%`) : null,
    sceneWarn ? h("p", { class: "warn small est-scene" }, `⚠ ${sceneWarn}`) : null,
    h("div", { class: "est-bar" }, h("div", { class: "est-fill", style: { width: `${Math.min(100, (e.seconds / Math.max(1, scaledBudget * 2)) * 100)}%` } }), h("div", { class: "est-budget", style: { left: "50%" }, title: "15-minute production ceiling scaled to this frame count" })),
    h("div", { class: "dim small" }, `Budget line: 15 min per 1,440 frames (Phase 6.7 ceiling) → ${formatDuration(scaledBudget)} for this range`),
    h("details", { class: "est-basis" }, h("summary", {}, "Basis and caveats"),
      h("p", {}, e.basis),
      h("p", {}, `Per-sample slope ${lup.perSampleMs.toFixed(2)} ms/spp: least squares over the historical lupine clips at 22/32/32/44 spp (the two 32 spp repeats differ by ${lup.repeatSpreadPct.toFixed(1)}%). Per-frame base ${m.baseMs.toFixed(0)} ms is the frames-weighted mean of the eight shots after removing that slope; per shot it ranged ${Math.min(...m.shotBaseMs.map((s) => s.baseMs)).toFixed(0)}–${Math.max(...m.shotBaseMs.map((s) => s.baseMs)).toFixed(0)} ms, which is the scene-content effect this model cannot see.`),
      h("p", {}, `Historical A4 (M1 Pro): ${A4.wallSeconds.toFixed(2)} s for 1,440 frames at 3840×2160 with shot budgets 8/8/10/44/10/10/12/9 spp; the same build also ran ${A4.spreadRuns[1].toFixed(2)} s and ${A4.spreadRuns[2].toFixed(2)} s, so the high end includes that ${((100 * A4.spreadRuns[2]) / A4.spreadRuns[0] - 100).toFixed(0)}% spread. Round-one fit for comparison: leave-one-shot-out ${loo.legacy.weightedMapePct.toFixed(1)}%, worst ${loo.legacy.maxAbsPct.toFixed(0)}% (lupine held out).`),
      h("p", {}, `Resolution: only ${PIXEL_SHARE.sample.mid * 100}% of per-sample and ${PIXEL_SHARE.base.mid * 100}% of per-frame GPU work is assumed to grow with pixel count (hypothesized; no resolution sweep exists). Setup, the first-shot build (${m.firstShotBuildSeconds.toFixed(1)} s), shot transitions and the CPU–GPU gap stay fixed.`),
      ...e.warnings.filter((w) => w !== sceneWarn).map((w) => h("p", { class: "warn" }, `⚠ ${w}`)),
      h("p", {}, "This is not a measurement of this project. The CPU preview frames in the Render panel are measured on this machine and are not comparable to the M1 Pro film renderer.")),
    h("table", { class: "est-table" }, h("thead", {}, h("tr", {}, h("th", {}, "Shot"), h("th", {}, "Frames"), h("th", {}, "spp"), h("th", {}, "Estimate"))),
      h("tbody", {}, ...shots.map((s) => h("tr", {}, h("td", {}, s.name), h("td", { class: "mono" }, String(s.frames)), h("td", { class: "mono" }, String(s.spp)), h("td", { class: "mono" }, formatDuration(shotSeconds(s, r.mode, r.width, r.height))))))));
}

function preflight(app: App): HTMLElement {
  const p = app.store.project, r = p.render;
  const checks: { ok: boolean | "warn"; text: string }[] = [];
  const cams = p.order.filter((id) => p.objects[id].kind === "camera");
  checks.push({ ok: cams.length > 0, text: cams.length ? `${cams.length} camera(s)` : "No cameras in the project" });
  checks.push({ ok: p.cinema.shots.length > 0 ? true : "warn", text: p.cinema.shots.length ? `${p.cinema.shots.length} shot(s) on the cut track` : "No shots: the animation range renders through the active camera" });
  const sorted = [...p.cinema.shots].sort((a, b) => a.start - b.start);
  const overlaps = sorted.some((s, i) => i > 0 && s.start <= sorted[i - 1].end);
  const gaps = sorted.some((s, i) => i > 0 && s.start > sorted[i - 1].end + 1);
  if (overlaps) checks.push({ ok: false, text: "Shots overlap on the cut track" });
  if (gaps) checks.push({ ok: "warn", text: "Gaps between shots (Cinema → Ripple)" });
  const stale = report(p).filter((x) => x.status !== "valid");
  checks.push({ ok: stale.length ? "warn" : true, text: stale.length ? `${stale.length} cache(s) not valid: ${stale.map((s) => s.key).join(", ")}` : "All caches valid" });
  const seq = sequenceRange(p);
  const under = camerasBelowTerrain(p, framesToRender(seq.start, seq.end, 4));
  if (under.length) checks.push({ ok: "warn", text: `Camera below the terrain at frame${under.length > 1 ? "s" : ""} ${under.slice(0, 4).join(", ")}${under.length > 4 ? ` … (${under.length} sampled)` : ""}` });
  checks.push({ ok: r.width % 2 === 0 && r.height % 2 === 0, text: `Resolution ${r.width}×${r.height}${r.width % 2 || r.height % 2 ? " (must be even)" : ""}` });
  if (r.mode === "path" && r.spp.path > 44) checks.push({ ok: "warn", text: `Path spp ${r.spp.path} is far outside the historical range; estimate is extrapolated` });
  checks.push({ ok: app.store.dirty ? "warn" : true, text: app.store.dirty ? "Unsaved changes (the job uses the current project state)" : "Project saved" });
  const hidden = p.order.filter((id) => !p.objects[id].visible && p.objects[id].kind !== "camera");
  if (hidden.length) checks.push({ ok: "warn", text: `${hidden.length} hidden object(s) will not render` });
  return h("div", { class: "preflight" }, ...checks.map((c) => h("div", { class: `check ${c.ok === true ? "ok" : c.ok === "warn" ? "warn" : "err"}` },
    svg(icon(c.ok === true ? "check" : "warn"), "icon"), h("span", {}, c.text))),
    h("div", { class: "row-actions" }, ...GRAPH.length ? [h("button", { class: "btn small", disabled: !stale.length, onclick: () => { for (const s of stale) buildCache(app, s.key); } }, "Build caches")] : []));
}

function renderShots(app: App): HTMLElement {
  const p = app.store.project;
  return h("div", { class: "render-shots" },
    h("div", { class: "row-actions pad" }, h("button", { class: "btn primary small", onclick: () => { app.do("render.enqueue", { name: `${p.meta.name} · full sequence` }); toast("Queued full sequence"); } }, svg(icon("render")), "Queue full sequence")),
    ...p.cinema.shots.map((s) => h("div", { class: "rs-row" }, h("span", { class: "shot-swatch", style: { background: s.color } }), h("span", {}, s.name), h("span", { class: "dim mono small" }, `${s.start}–${s.end}`), h("span", { class: "spacer" }),
      h("button", { class: "btn small", onclick: () => { app.do("render.enqueue", { shot: s.id }); toast(`Queued ${s.name}`); } }, "Queue"))),
    p.cinema.shots.length ? null : h("div", { class: "empty-note" }, "No shots; the full range will be queued."));
}

// simulated queue runner: one job at a time, 60x faster than its estimate, capped to 4..40 s
let runner: ReturnType<typeof setInterval> | null = null;
export function startQueueRunner(app: App): void {
  if (runner) return;
  runner = setInterval(() => {
    const s = app.store, q = s.project.render.queue;
    const job = q.find((j) => j.status === "running") ?? q.find((j) => j.status === "queued");
    if (!job || app.ui.queuePaused) return;
    const dur = Math.min(40, Math.max(4, job.estimateSeconds / 60));
    const progress = Math.min(1, job.progress + 0.25 / dur);
    if (progress >= 1) {
      s.dispatch("render.job", { id: job.id, patch: { status: "done", progress: 1, finishedAt: new Date().toISOString() } });
      toast(`Render “${job.name}” finished (simulated)`, "ok");
    } else s.dispatch("render.job", { id: job.id, patch: { status: "running", progress } });
  }, 250);
}

function queue(app: App, ctx: { actions: HTMLElement }): HTMLElement {
  const s = app.store, q = s.project.render.queue;
  ctx.actions.append(h("button", { class: "btn small", onclick: () => { app.ui.queuePaused = !app.ui.queuePaused; app.refresh("queue"); } }, app.ui.queuePaused ? "Resume queue" : "Pause queue"));
  const rows = q.map((j) => h("div", { class: `job ${j.status}` },
    h("div", { class: "job-head" }, h("strong", {}, j.name), h("span", { class: "dim small" }, ` · EB ${j.mode} · ${j.width}×${j.height} · ${j.end - j.start + 1} f · ${j.spp} spp`), h("span", { class: "spacer" }),
      h("span", { class: "mono small" }, `${Math.round(j.progress * 100)}%`),
      h("button", { class: "icon-button small", title: "Cancel", onclick: () => s.dispatch("render.job", { id: j.id, patch: { status: "cancelled", finishedAt: new Date().toISOString() } }) }, svg(icon("close")))),
    h("div", { class: "job-bar" }, h("div", { class: "job-fill", style: { width: `${j.progress * 100}%` } })),
    h("div", { class: "dim small" }, `${j.status} · estimate ${formatDuration(j.estimateSeconds)} (${j.estimateBasis.split(":")[0]}) · frame ${Math.round(j.start + j.progress * (j.end - j.start))}`)));
  return h("div", { class: "queue" }, h("div", { class: "row-actions pad" }, badge("simulated", "SIMULATED QUEUE"), h("span", { class: "dim small" }, "jobs advance at ~60× their estimate; no frames are produced. Queue state is saved with the project.")),
    ...rows, q.length ? null : h("div", { class: "empty-note" }, "Queue is empty. Queue a shot or the full sequence."));
}

function exportHistory(app: App, ctx: { actions: HTMLElement }): HTMLElement {
  const s = app.store, hist = s.project.render.history;
  ctx.actions.append(h("button", { class: "btn small", disabled: !hist.length, onclick: () => s.dispatch("render.clearHistory") }, "Clear"));
  return h("div", { class: "history-jobs" }, ...hist.map((j) => h("div", { class: `job ${j.status}` },
    h("div", { class: "job-head" }, h("strong", {}, j.name), h("span", { class: "dim small" }, ` · ${j.status} · ${j.finishedAt ? new Date(j.finishedAt).toLocaleString() : ""}`), h("span", { class: "spacer" }),
      j.status === "done" ? h("button", { class: "btn small", onclick: () => deliveryReport(app, j) }, "Delivery report") : null))),
    hist.length ? null : h("div", { class: "empty-note" }, "No finished jobs yet."));
}

function deliveryReport(app: App, j: RenderJob): void {
  const p = app.store.project;
  const rep = {
    kind: "eb.delivery-report", simulated: true, note: "Prototype report: no frames were rendered; times are the estimate, not a measurement.",
    job: j, projectName: p.meta.name, projectHash: stableHash(JSON.parse(serialize(p))), render: { ...p.render, queue: undefined, history: undefined },
    shots: p.cinema.shots.map((s) => ({ name: s.name, start: s.start, end: s.end, camera: p.objects[s.camera]?.name, lens: p.objects[s.camera]?.camera })),
    caches: report(p), generated: new Date().toISOString(),
  };
  const a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify(rep, null, 2)], { type: "application/json" })), download: `${j.name.replace(/[^\w.-]+/g, "-")}-delivery.json` });
  document.body.append(a); a.click(); setTimeout(() => a.remove(), 0);
}


// ---------------------------------------------------------------- CPU preview render (real frames)
// Renders actual low-resolution frames of the project with the CPU ray tracer in core/cpu-render.ts,
// in row chunks between paints. Times are wall time in this browser on this machine (measured), not
// EB Engine or M1 Pro numbers.  State is per app and survives panel re-renders.
interface CpuJob { frames: number[]; done: { frame: number; ms: number; png: Uint8Array; img: CpuFrame; below: boolean }[]; running: boolean; cancel: boolean; current: number; rows: number; total: number; width: number; height: number; spp: number }
const cpuJobs = new WeakMap<App, CpuJob>();
const cpuOpts = new WeakMap<App, { scale: string; spp: number; step: number }>();
const cpuPaint = new WeakMap<App, () => void>(); // the mounted panel's painter (panels re-render)
const CPU_SIZES: [string, string][] = [["160x90", "160×90"], ["320x180", "320×180"], ["480x270", "480×270"]];

function download(name: string, data: Uint8Array, type: string): void {
  const a = h("a", { href: URL.createObjectURL(new Blob([data as BlobPart], { type })), download: name });
  document.body.append(a); a.click(); setTimeout(() => a.remove(), 0);
}

export function runCpuPreview(app: App, frames: number[], width: number, height: number, spp: number, onUpdate: () => void, chunkRows = 6): Promise<CpuJob> {
  const prev = cpuJobs.get(app);
  if (prev?.running) prev.cancel = true;
  const job: CpuJob = { frames, done: [], running: true, cancel: false, current: 0, rows: 0, total: height, width, height, spp };
  cpuJobs.set(app, job);
  return new Promise((resolve) => {
    let i = 0;
    let scene: ReturnType<typeof buildScene> | null = null, img: CpuFrame | null = null, t0 = 0, y = 0;
    const step = () => {
      if (job.cancel) { job.running = false; onUpdate(); resolve(job); return; }
      if (!scene) {
        if (i >= frames.length) { job.running = false; onUpdate(); resolve(job); return; }
        t0 = performance.now();
        job.current = frames[i];
        scene = buildScene(app.store.project, { width, height, spp, frame: frames[i] });
        img = newFrame(scene, spp); y = 0;
      }
      const y1 = Math.min(height, y + chunkRows);
      renderRows(scene, img!, y, y1);
      y = y1; job.rows = y;
      if (y >= height) {
        const ms = performance.now() - t0; // includes the idle gaps between chunks (<1 ms each)
        img!.stats.ms = ms;
        job.done.push({ frame: frames[i], ms, png: encodePNG(img!), img: img!, below: scene.cameraBelowTerrain });
        scene = null; i++;
      }
      onUpdate();
      setTimeout(step, 0);
    };
    setTimeout(step, 0);
  });
}

function cpuPreview(app: App, ctx: { actions: HTMLElement }): HTMLElement {
  const p = app.store.project;
  const o = cpuOpts.get(app) ?? { scale: "320x180", spp: 2, step: 24 };
  cpuOpts.set(app, o);
  const [w, hgt] = o.scale.split("x").map(Number);
  const root = h("div", { class: "cpu-preview" });
  const canvas = h("canvas", { class: "cpu-canvas", width: w, height: hgt }) as HTMLCanvasElement;
  const status = h("div", { class: "dim small mono" });
  const list = h("div", { class: "cpu-frames" });
  const paint = () => {
    const job = cpuJobs.get(app);
    clear(list);
    if (!job) { status.textContent = "No CPU frames yet. Renders real pixels of this project on this machine's CPU (prototype ray tracer, not EB Engine)."; return; }
    const last = job.done[job.done.length - 1];
    const ms = job.done.map((d) => d.ms).sort((a, b) => a - b);
    status.textContent = job.running
      ? `rendering frame ${job.current} (${job.done.length + 1}/${job.frames.length}) · row ${job.rows}/${job.total}`
      : `${job.done.length}/${job.frames.length} frame(s) at ${job.width}×${job.height}, ${job.spp} spp${ms.length ? ` · median ${ms[Math.floor(ms.length / 2)].toFixed(0)} ms/frame (measured, this browser's CPU)` : ""}${job.cancel ? " · cancelled" : ""}`;
    const g = canvas.getContext ? canvas.getContext("2d") : null;
    if (last && g) {
      canvas.width = last.img.width; canvas.height = last.img.height;
      g.putImageData(new ImageData(new Uint8ClampedArray(last.img.rgba), last.img.width, last.img.height), 0, 0);
    }
    for (const d of job.done) list.append(h("div", { class: `cpu-row${d.below ? " warn" : ""}` },
      h("span", { class: "mono" }, `#${d.frame}`), h("span", { class: "mono dim" }, `${d.ms.toFixed(0)} ms`), badge("measured", "MEASURED · CPU"),
      d.below ? h("span", { class: "warn small" }, "camera below terrain") : null, h("span", { class: "spacer" }),
      h("button", { class: "btn small", onclick: () => download(`${p.meta.name.replace(/[^\w.-]+/g, "-")}-f${String(d.frame).padStart(4, "0")}.png`, d.png, "image/png") }, "PNG")));
  };
  const frameNow = () => [app.store.session.frame];
  const shotFramesList = () => {
    const ranges = p.cinema.shots.length ? p.cinema.shots.map((s) => [s.start, s.end]) : [[p.animation.start, p.animation.end]];
    return [...new Set(ranges.flatMap(([a, b]) => framesToRender(a, b, o.step)))];
  };
  cpuPaint.set(app, paint);
  const start = (frames: number[]) => { void runCpuPreview(app, frames, w, hgt, o.spp, () => cpuPaint.get(app)?.()); paint(); };
  const job = cpuJobs.get(app);
  ctx.actions.append(
    h("button", { class: "btn small", disabled: !job?.running, onclick: () => { const j = cpuJobs.get(app); if (j) j.cancel = true; } }, "Cancel"),
    h("button", { class: "btn small", disabled: !job?.done.length, onclick: () => { const j = cpuJobs.get(app)!; download(`${p.meta.name.replace(/[^\w.-]+/g, "-")}-cpu-frames.zip`, zipStored(j.done.map((d) => ({ name: `frame-${String(d.frame).padStart(4, "0")}.png`, data: d.png }))), "application/zip"); } }, "Download ZIP"));
  root.append(
    h("div", { class: "row-actions pad" },
      segmented(CPU_SIZES, o.scale, (v) => { o.scale = v; app.refresh("cpuPreview"); }),
      selectField("spp", String(o.spp), ["1", "2", "4", "8", "16"], (v) => { o.spp = Number(v); }),
      selectField("every", String(o.step), ["1", "6", "12", "24", "48"], (v) => { o.step = Number(v); }),
      h("button", { class: "btn small primary", onclick: () => start(frameNow()) }, svg(icon("render")), "Render current frame"),
      h("button", { class: "btn small", onclick: () => start(shotFramesList()) }, "Render shot frames")),
    h("div", { class: "cpu-body" }, canvas, h("div", { class: "cpu-side" }, status, list)),
    h("p", { class: "note" }, "CPU preview: sun, sky visibility, water reflection, fog and the Composite grade on the procedural scene. Times are measured on this machine and do not predict EB Engine or M1 Pro cost; see Estimate."));
  paint();
  return root;
}

Object.assign(PANELS, {
  worldSettings: { title: "World", flex: 3, render: (a: App) => worldSettings(a), when: onProject("world") },
  modelStats: { title: "Model", flex: 2, render: (a: App) => modelStats(a), when: either(onSel, onProject("objects")) },
  materialLibrary: { title: "Materials", flex: 2, render: (a: App, c: any) => materialLibrary(a, c), when: either(onProject("materials", "materialOrder", "objects"), onSel) },
  materialEditor: { title: "Material", flex: 4, render: (a: App) => materialEditor(a), when: either(onProject("materials", "materialOrder", "objects"), onSel) },
  nodeGraph: { title: "Node graph", render: (a: App) => nodeGraph(a), when: onProject("materials") },
  simSettings: { title: "Simulation", render: (a: App) => simSettings(a), when: onProject("simulate", "world", "objects", "animation") },
  dopeSheet: { title: "Dope sheet & curves", render: (a: App, c: any) => dopeSheet(a, c), when: (e: any, a: App) => onProject("animation", "objects")(e) || onSel(e) || (e.type === "session" && e.keys.includes("frame") && !a.store.session.playing) },
  shotList: { title: "Shot list", flex: 3, render: (a: App, c: any) => shotList(a, c), when: (e: any, a: App) => onProject("cinema", "objects", "order")(e) || (e.type === "session" && e.keys.includes("frame") && !a.store.session.playing) },
  monitors: { title: "Camera monitors", flex: 2, render: (a: App) => monitors(a), when: onProject("order", "cinema") },
  cinemaCamera: { title: "Camera & lens", flex: 4, render: (a: App) => cinemaCamera(a), when: (e: any, a: App) => meaningful(e) || onSel(e) || (e.type === "session" && (e.keys.includes("lookThrough") || (e.keys.includes("frame") && !a.store.session.playing))) },
  guides: { title: "Guides", flex: 1, render: (a: App) => guides(a), when: onProject("cinema.guides") },
  sequence: { title: "Sequence", render: (a: App, c: any) => sequence(a, c), when: onProject("cinema", "animation", "objects") },
  sunSky: { title: "Light", flex: 3, render: (a: App) => sunSky(a), when: onProject("light") },
  lightPresets: { title: "Lighting presets", flex: 1, render: (a: App) => lightPresets(a), when: () => false },
  grade: { title: "Grade", render: (a: App) => grade(a), when: onProject("composite") },
  renderLayers: { title: "Render layers", render: (a: App) => renderLayers(a), when: () => false },
  renderSettings: { title: "Render settings", flex: 3, render: (a: App) => renderSettings(a), when: onProject("render.mode", "render.width", "render.height", "render.fps", "render.spp", "render.preset", "render.denoise", "render.format", "render.viewport") },
  estimate: { title: "Estimate", flex: 2, render: (a: App) => estimate(a), when: onProject("render.mode", "render.width", "render.height", "render.spp", "cinema", "animation") },
  preflight: { title: "Preflight", flex: 2, render: (a: App) => preflight(a), when: (e: any) => meaningful(e) || onProject("simulate.caches")(e) },
  renderShots: { title: "Render selection", render: (a: App) => renderShots(a), when: onProject("cinema") },
  cpuPreview: { title: "CPU preview frames", render: (a: App, c: any) => cpuPreview(a, c), when: onProject("render.width") },
  queue: { title: "Render queue", render: (a: App, c: any) => queue(a, c), when: onProject("render.queue", "render.history") },
  exportHistory: { title: "Export history", render: (a: App, c: any) => exportHistory(a, c), when: onProject("render.history") },
});
void clear;
