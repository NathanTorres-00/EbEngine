// Application shell: title bar, docked resizable panels, workspace switching, command palette,
// keyboard shortcuts, file handling, autosave/recovery, status bar.
import { h, clear, svg, toast, debounce, append } from "./dom.ts";
import { icon } from "./icons.ts";
import { Viewport, PROGRAM } from "./viewport.ts";
import type { Store, StoreEvent } from "../core/store.ts";
import { autosave, readAutosave, AUTOSAVE_KEY, PROJECTS_KEY } from "../core/store.ts";
import type { WorkspaceId } from "../core/types.ts";
import { serialize, deserialize } from "../core/serialize.ts";
import { TEMPLATES } from "../core/project.ts";
import { sequenceRange } from "../core/animation.ts";
import { timecode } from "../core/lens.ts";
import { PANELS } from "./panels.ts";
import { WORKSPACES, type WorkspaceDef } from "./workspaces.ts";
import { mountOverlays } from "./overlays.ts";

export interface UIAction {
  id: string;
  label: string;
  category: string;
  shortcut?: string;
  run: () => void;
  enabled?: () => boolean;
}

export interface Layout { left: number; right: number; bottom: number; leftOpen: boolean; rightOpen: boolean; bottomOpen: boolean }

const LAYOUT_KEY = "eb3.workspace.layout";
const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
export const modKey = isMac ? "⌘" : "Ctrl+";

export function prettyShortcut(s?: string): string {
  if (!s) return "";
  return s.replace("Mod+", modKey).replace("Shift+", isMac ? "⇧" : "Shift+").replace("Alt+", isMac ? "⌥" : "Alt+").replace("Backspace", "⌫");
}

export class App {
  store: Store;
  root: HTMLElement;
  viewport!: Viewport;
  actions = new Map<string, UIAction>();
  layouts: Record<string, Layout>;
  fullscreen = false;
  stopAutosave: () => void = () => {};
  flushAutosave: () => void = () => {};
  autosaved: () => string | null = () => null;
  activeTab: Record<string, string> = {};
  private cols!: { left: HTMLElement; right: HTMLElement; bottom: HTMLElement; body: HTMLElement; center: HTMLElement; viewportHost: HTMLElement };
  private panelRefreshers: { el: HTMLElement; id: string; render: () => void; when: (e: StoreEvent, app: App) => boolean }[] = [];
  /** Transient UI state shared by panels (not saved in the project). */
  ui: Record<string, any> = {};
  private pendingRefresh = new Set<string>();
  private playStart = 0;
  private playFrame0 = 0;

  private rendererOverride: any;

  constructor(store: Store, root: HTMLElement, opts: { renderer?: any } = {}) {
    this.store = store;
    this.root = root;
    this.rendererOverride = opts.renderer;
    this.layouts = JSON.parse(localStorage.getItem(LAYOUT_KEY) || "{}");
    this.registerActions();
    this.build();
    store.subscribe((e) => this.onStore(e));
    const a = autosave(store, localStorage, {});
    this.stopAutosave = a.stop;
    this.flushAutosave = a.flush;
    this.autosaved = () => a.savedAt;
    store.subscribe((e) => { if (e.type === "session" && !e.keys.length) this.updateStatus(); });
    window.addEventListener("keydown", (e) => this.onKey(e));
    window.addEventListener("keyup", (e) => { if (e.key === "Control" || e.key === "Meta") this.viewport.setSnapping(false); });
    window.addEventListener("beforeunload", () => this.flushAutosave());
    requestAnimationFrame(this.tick);
  }

  // ---------------------------------------------------------------- layout

  layout(ws: WorkspaceId = this.store.session.workspace): Layout {
    const def = WORKSPACES.find((w) => w.id === ws)!;
    return this.layouts[ws] ?? { left: def.sizes?.left ?? 264, right: def.sizes?.right ?? 312, bottom: def.sizes?.bottom ?? 220, leftOpen: true, rightOpen: true, bottomOpen: true };
  }

  saveLayout(patch: Partial<Layout>): void {
    const ws = this.store.session.workspace;
    this.layouts[ws] = { ...this.layout(ws), ...patch };
    localStorage.setItem(LAYOUT_KEY, JSON.stringify(this.layouts));
    this.applyLayout();
  }

  private applyLayout(): void {
    const l = this.layout();
    const b = this.cols.body;
    const full = this.fullscreen;
    b.style.setProperty("--left", `${full || !l.leftOpen ? 0 : l.left}px`);
    b.style.setProperty("--right", `${full || !l.rightOpen ? 0 : l.right}px`);
    this.cols.center.style.setProperty("--bottom", `${full || !l.bottomOpen ? 0 : l.bottom}px`);
    b.classList.toggle("left-closed", full || !l.leftOpen);
    b.classList.toggle("right-closed", full || !l.rightOpen);
    this.cols.center.classList.toggle("bottom-closed", full || !l.bottomOpen);
    this.viewport?.resize();
  }

  private splitter(kind: "left" | "right" | "bottom"): HTMLElement {
    const el = h("div", { class: `splitter splitter-${kind}`, role: "separator", "aria-orientation": kind === "bottom" ? "horizontal" : "vertical", title: "Drag to resize · double-click to collapse" });
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      el.classList.add("active");
      const l = this.layout();
      const start = kind === "bottom" ? e.clientY : e.clientX;
      const size0 = l[kind];
      const move = (ev: PointerEvent) => {
        const d = (kind === "bottom" ? ev.clientY : ev.clientX) - start;
        const v = kind === "left" ? size0 + d : size0 - d;
        const lim = kind === "bottom" ? [90, Math.max(120, window.innerHeight - 260)] : [200, Math.max(240, window.innerWidth * 0.42)];
        this.layouts[this.store.session.workspace] = { ...this.layout(), [kind]: Math.round(Math.min(lim[1], Math.max(lim[0], v))), [`${kind}Open`]: true };
        this.applyLayout();
      };
      const up = () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.classList.remove("active"); this.saveLayout({}); };
      el.addEventListener("pointermove", move);
      el.addEventListener("pointerup", up);
    });
    el.addEventListener("dblclick", () => this.togglePanel(kind));
    return el;
  }

  togglePanel(kind: "left" | "right" | "bottom"): void {
    const l = this.layout();
    this.saveLayout({ [`${kind}Open`]: !l[`${kind}Open` as const] } as Partial<Layout>);
  }

  // ---------------------------------------------------------------- build

  private build(): void {
    clear(this.root);
    const titlebar = this.buildTitlebar();
    const left = h("aside", { class: "column column-left", "aria-label": "Left panels" });
    const right = h("aside", { class: "column column-right", "aria-label": "Right panels" });
    const bottom = h("section", { class: "column column-bottom", "aria-label": "Bottom panels" });
    const viewportHost = h("div", { class: "viewport-host" });
    const viewportWrap = h("div", { class: "viewport-wrap" }, viewportHost);
    const center = h("main", { class: "center" }, viewportWrap, this.splitter("bottom"), bottom);
    const body = h("div", { class: "body" }, left, this.splitter("left"), center, this.splitter("right"), right);
    const status = h("footer", { class: "statusbar", id: "statusbar" });
    this.root.append(titlebar, body, status, h("div", { id: "toast-host" }), h("div", { id: "palette-host" }));
    this.cols = { left, right, bottom, body, center, viewportHost };
    try {
      this.viewport = new Viewport(this.store, viewportHost, { renderer: this.rendererOverride });
    } catch (err) {
      viewportWrap.append(h("div", { class: "empty-note" }, `WebGL is not available in this browser: ${(err as Error).message}`));
      throw err;
    }
    mountOverlays(this, viewportWrap);
    viewportHost.addEventListener("eb-drop", (e: any) => this.dropAsset(e.detail.asset, e.detail.position));
    this.renderWorkspace();
    this.updateStatus();
  }

  private buildTitlebar(): HTMLElement {
    const name = h("button", { class: "project-name", id: "project-name", title: "Rename project", onclick: () => this.renameProject() });
    const file = h("button", { class: "menu-button", onclick: (e: MouseEvent) => this.fileMenu(e.currentTarget as HTMLElement) }, "File", svg(icon("chevronDown")));
    const undo = h("button", { class: "icon-button", id: "undo-btn", title: `Undo (${prettyShortcut("Mod+Z")})`, onclick: () => this.run("app.undo") }, svg(icon("undo")));
    const redo = h("button", { class: "icon-button", id: "redo-btn", title: `Redo (${prettyShortcut("Shift+Mod+Z")})`, onclick: () => this.run("app.redo") }, svg(icon("redo")));
    const tabs = h("nav", { class: "workspace-tabs", role: "tablist", "aria-label": "Workspaces", id: "workspace-tabs" },
      ...WORKSPACES.map((w) => h("button", { role: "tab", class: "ws-tab", dataset: { ws: w.id }, title: `${w.label} (${prettyShortcut("Mod+" + w.key)})`,
        onclick: () => this.switchWorkspace(w.id) }, svg(icon(w.icon)), h("span", {}, w.label))));
    const modes = h("div", { class: "mode-chips", id: "mode-chips" });
    const palette = h("button", { class: "palette-button", title: `Command palette (${prettyShortcut("Mod+K")})`, onclick: () => this.openPalette() }, svg(icon("search")), h("span", {}, "Commands"), h("kbd", {}, prettyShortcut("Mod+K")));
    const bar = h("header", { class: "titlebar" }, h("div", { class: "traffic", "aria-hidden": "true" }, h("i"), h("i"), h("i")),
      h("div", { class: "brand", title: "EB Engine 3.0 workspace prototype (browser)" }, h("span", { class: "brand-mark" }, "EB"), h("span", { class: "brand-ver" }, "3.0")),
      name, file, undo, redo, h("div", { class: "tb-sep" }), tabs, h("div", { class: "spacer" }), modes, palette);
    return bar;
  }

  renderTitle(): void {
    const p = this.store.project;
    const n = document.getElementById("project-name");
    if (n) { clear(n); append(n, [h("span", {}, p.meta.name), this.store.dirty ? h("span", { class: "dirty-dot", title: "Unsaved changes (autosaved locally)" }) : null]); }
    document.title = `${p.meta.name} — EB Engine 3.0 prototype`;
    document.querySelectorAll<HTMLElement>(".ws-tab").forEach((b) => {
      const on = b.dataset.ws === this.store.session.workspace;
      b.classList.toggle("on", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    });
    (document.getElementById("undo-btn") as HTMLButtonElement | null)?.toggleAttribute("disabled", !this.store.canUndo);
    (document.getElementById("redo-btn") as HTMLButtonElement | null)?.toggleAttribute("disabled", !this.store.canRedo);
    const m = document.getElementById("mode-chips");
    if (m) {
      clear(m);
      const r = p.render;
      const chip = (label: string, key: "viewportMode" | "mode", title: string) => h("div", { class: "mode-chip", title },
        h("span", { class: "mode-label" }, label),
        ...(["realtime", "hybrid", "path"] as const).map((mode) => h("button", { class: r[key] === mode ? "on" : "", onclick: () => this.store.dispatch("settings.set", { section: "render", path: [key], value: mode }) },
          mode === "realtime" ? "Realtime" : mode === "hybrid" ? "Hybrid" : "Path")));
      m.append(chip("Viewport", "viewportMode", "Viewport preview mode (simulated in the browser: WebGL raster with different quality settings)"),
        chip("Final", "mode", "Final render mode used by the Render workspace and queue (independent of the viewport)"));
    }
  }

  switchWorkspace(id: WorkspaceId): void {
    if (this.store.session.workspace === id) return;
    const def = WORKSPACES.find((w) => w.id === id)!;
    this.store.setSession({ workspace: id });
    def.onEnter?.(this);
    this.renderWorkspace();
  }

  /** Mount the panels of the current workspace into the three docks. */
  renderWorkspace(): void {
    const def = WORKSPACES.find((w) => w.id === this.store.session.workspace)!;
    this.panelRefreshers = [];
    this.mountColumn(this.cols.left, def.left, "left", def);
    this.mountColumn(this.cols.right, def.right, "right", def);
    this.mountColumn(this.cols.bottom, def.bottom, "bottom", def);
    this.root.dataset.workspace = def.id;
    this.applyLayout();
    this.renderTitle();
    this.viewport.host.dispatchEvent(new CustomEvent("eb-workspace"));
  }

  private mountColumn(col: HTMLElement, ids: string[], where: "left" | "right" | "bottom", def: WorkspaceDef): void {
    this.panelRefreshers = this.panelRefreshers.filter((r) => !col.contains(r.el));
    clear(col);
    const tabbed = where === "bottom" || (def.tabbed?.includes(where) ?? false);
    if (tabbed && ids.length > 1) {
      const key = `${def.id}:${where}`;
      const active = ids.includes(this.activeTab[key]) ? this.activeTab[key] : ids[0];
      const tabs = h("div", { class: "panel-tabs", role: "tablist" }, ...ids.map((id) => h("button", { role: "tab", class: id === active ? "on" : "", "aria-selected": id === active ? "true" : "false",
        onclick: () => { this.activeTab[key] = id; this.mountColumn(col, ids, where, def); this.applyLayout(); } }, PANELS[id]?.title ?? id)));
      const panel = this.mountPanel(active, true);
      col.append(h("div", { class: "panel-stack tabbed" }, tabs, panel));
    } else {
      col.append(h("div", { class: "panel-stack" }, ...ids.map((id) => this.mountPanel(id, false))));
    }
  }

  private mountPanel(id: string, inTabs: boolean): HTMLElement {
    const spec = PANELS[id];
    if (!spec) return h("div", { class: "panel" }, `missing panel ${id}`);
    const body = h("div", { class: "panel-body" });
    const actions = h("div", { class: "panel-actions" });
    const head = inTabs ? null : h("header", { class: "panel-head" }, h("span", { class: "panel-title" }, spec.title), h("span", { class: "spacer" }), actions);
    const el = h("div", { class: `panel panel-${id}`, dataset: { panel: id }, style: { flex: String(spec.flex ?? 1) } }, head, body);
    if (inTabs) el.prepend(h("div", { class: "panel-actions tab-actions" }));
    const render = () => {
      const scroll = body.scrollTop;
      clear(body);
      const act = inTabs ? el.querySelector(".tab-actions")! : actions;
      clear(act);
      try {
        const out = spec.render(this, { actions: act as HTMLElement, body });
        if (out) body.append(out);
      } catch (err) {
        console.error(err);
        body.append(h("div", { class: "panel-error" }, `Panel failed: ${(err as Error).message}`));
      }
      body.scrollTop = scroll;
    };
    render();
    this.panelRefreshers.push({ el, id, render, when: spec.when ?? (() => true) });
    return el;
  }

  /** In tabbed side columns, bring the inspector forward when something is selected and the
   * workspace settings back when the selection is cleared. */
  private followSelection(): void {
    const def = WORKSPACES.find((w) => w.id === this.store.session.workspace)!;
    for (const where of ["left", "right"] as const) {
      const ids = def[where];
      if (!def.tabbed?.includes(where) || !ids.includes("inspector")) continue;
      const key = `${def.id}:${where}`;
      const want = this.store.session.selection.length ? "inspector" : ids.find((x) => x !== "inspector")!;
      if ((this.activeTab[key] ?? ids[0]) !== want) {
        this.activeTab[key] = want;
        this.mountColumn(this.cols[where], ids, where, def);
      }
    }
  }

  /** Re-render one panel kind now (used by panels that change local UI state). */
  refresh(id: string): void {
    for (const r of this.panelRefreshers) if (r.id === id) r.render();
  }

  private onStore(e: StoreEvent): void {
    if (e.type === "project" && e.reason === "load") { this.renderWorkspace(); return; }
    if (e.type === "session" && e.keys.includes("selection")) this.followSelection();
    for (const r of this.panelRefreshers) if (r.when(e, this)) this.pendingRefresh.add(r.id);
    if (e.type === "project" || (e.type === "session" && e.keys.includes("workspace"))) this.renderTitle();
    if (e.type === "session" && e.keys.includes("frame")) this.updateStatus();
  }

  private tick = () => {
    requestAnimationFrame(this.tick);
    const t = performance.now();
    const s = this.store.session;
    if (s.playing) {
      const fps = this.store.project.animation.fps;
      const { start, end } = this.playRange();
      let f = this.playFrame0 + Math.floor(((t - this.playStart) / 1000) * fps);
      if (f > end) {
        if (this.store.project.animation.loop) { this.playStart = t; this.playFrame0 = start; f = start; }
        else { f = end; this.store.setSession({ playing: false }); }
      }
      if (f !== s.frame) this.store.setSession({ frame: f });
    }
    if (this.pendingRefresh.size && !this.store.interacting) {
      const ids = [...this.pendingRefresh];
      this.pendingRefresh.clear();
      for (const r of this.panelRefreshers) if (ids.includes(r.id)) r.render();
    }
  };

  playRange(): { start: number; end: number } {
    const p = this.store.project;
    return p.cinema.shots.length ? sequenceRange(p) : { start: p.animation.start, end: p.animation.end };
  }

  togglePlay(): void {
    const s = this.store.session;
    if (!s.playing) {
      const { start, end } = this.playRange();
      if (s.frame >= end) this.store.setSession({ frame: start });
      this.playStart = performance.now();
      this.playFrame0 = this.store.session.frame;
    }
    this.store.setSession({ playing: !s.playing });
  }

  setFrame(f: number): void {
    const { start, end } = this.playRange();
    const fr = Math.max(Math.min(start, this.store.project.animation.start), Math.min(Math.max(end, this.store.project.animation.end), Math.round(f)));
    this.store.setSession({ frame: fr });
    if (this.store.session.playing) { this.playStart = performance.now(); this.playFrame0 = fr; }
  }

  updateStatus(): void {
    const el = document.getElementById("statusbar");
    if (!el) return;
    const p = this.store.project, s = this.store.session;
    const sel = s.selection.length ? `${s.selection.length} selected · ${p.objects[s.selection[s.selection.length - 1]]?.name ?? ""}` : "Nothing selected";
    const saved = this.autosaved();
    clear(el);
    el.append(
      h("span", { class: "status-item" }, sel),
      h("span", { class: "status-item mono" }, `${timecode(s.frame, p.animation.fps)} · ${s.frame} @ ${p.animation.fps} fps`),
      h("span", { class: "spacer" }),
      h("span", { class: "status-item", title: "Undo history depth" }, `${this.store.undoStack.length} steps`),
      h("span", { class: "status-item", title: `Autosave to localStorage key ${AUTOSAVE_KEY} about 1 s after each change` }, saved ? `Autosaved ${new Date(saved).toLocaleTimeString()}` : this.store.dirty ? "Autosave pending" : "No changes"),
      h("span", { class: "status-item badge badge-simulated", title: "Rendering, simulation and engine integrations are simulated in this browser prototype" }, "PROTOTYPE · SIMULATED ENGINE"),
    );
  }

  // ---------------------------------------------------------------- actions

  run(id: string): void {
    const a = this.actions.get(id);
    if (a) { if (!a.enabled || a.enabled()) a.run(); return; }
    try { this.store.dispatch(id); } catch (e) { toast((e as Error).message, "error"); }
  }

  /** Dispatch with user-facing error reporting. */
  do(id: string, args: unknown = {}, opts: { merge?: string } = {}): unknown {
    try { return this.store.dispatch(id, args, opts); } catch (e) { toast((e as Error).message, "error"); return undefined; }
  }

  private registerActions(): void {
    const s = this.store;
    const add = (a: UIAction) => this.actions.set(a.id, a);
    add({ id: "app.undo", label: "Undo", category: "Edit", shortcut: "Mod+Z", enabled: () => s.canUndo, run: () => { const e = s.undo(); if (e) toast(`Undo ${e.label}`); } });
    add({ id: "app.redo", label: "Redo", category: "Edit", shortcut: "Shift+Mod+Z", enabled: () => s.canRedo, run: () => { const e = s.redo(); if (e) toast(`Redo ${e.label}`); } });
    add({ id: "app.save", label: "Save project to file…", category: "File", shortcut: "Mod+S", run: () => this.saveFile() });
    add({ id: "app.saveLocal", label: "Save project in this browser", category: "File", run: () => this.saveLocal() });
    add({ id: "app.open", label: "Open project file…", category: "File", shortcut: "Mod+O", run: () => this.openFile() });
    add({ id: "app.newValley", label: "New project from River Valley template", category: "File", run: () => this.newProject("river-valley") });
    add({ id: "app.newEmpty", label: "New empty project", category: "File", run: () => this.newProject("empty") });
    add({ id: "app.palette", label: "Command palette", category: "View", shortcut: "Mod+K", run: () => this.openPalette() });
    add({ id: "app.play", label: "Play / pause", category: "Timeline", shortcut: "Space", run: () => this.togglePlay() });
    add({ id: "app.toStart", label: "Go to start", category: "Timeline", shortcut: "Home", run: () => this.setFrame(this.playRange().start) });
    add({ id: "app.toEnd", label: "Go to end", category: "Timeline", shortcut: "End", run: () => this.setFrame(this.playRange().end) });
    add({ id: "app.frameSel", label: "Frame selection", category: "View", shortcut: "F", run: () => this.viewport.frameSelection() });
    add({ id: "app.fullscreen", label: "Toggle full viewport", category: "View", shortcut: "`", run: () => { this.fullscreen = !this.fullscreen; this.applyLayout(); } });
    add({ id: "app.panels", label: "Toggle side panels", category: "View", shortcut: "Tab", run: () => { const l = this.layout(); const open = !(l.leftOpen || l.rightOpen); this.saveLayout({ leftOpen: open, rightOpen: open }); } });
    add({ id: "app.resetLayout", label: "Reset workspace layout", category: "View", run: () => { delete this.layouts[s.session.workspace]; localStorage.setItem(LAYOUT_KEY, JSON.stringify(this.layouts)); this.applyLayout(); } });
    add({ id: "app.lookProgram", label: "View through cut track (program)", category: "Cinema", shortcut: "Shift+C", run: () => s.setSession({ lookThrough: s.session.lookThrough === PROGRAM ? null : PROGRAM }) });
    add({ id: "app.lookSelected", label: "Look through selected camera", category: "Cinema", shortcut: "C", run: () => {
      const id = s.selected;
      if (id && s.project.objects[id]?.camera) s.setSession({ lookThrough: s.session.lookThrough === id ? null : id });
      else if (s.session.lookThrough) s.setSession({ lookThrough: null });
      else toast("Select a camera to look through", "error");
    } });
    add({ id: "app.cameraFromView", label: "New camera from current view", category: "Cinema", shortcut: "Mod+Alt+C", run: () => {
      const v = this.viewport.freeViewTransform();
      this.do("camera.add", { transform: { position: v.position, rotation: v.rotation, scale: [1, 1, 1] } });
    } });
    for (const [tool, key] of [["select", "Q"], ["move", "W"], ["rotate", "E"], ["scale", "R"]] as const) {
      add({ id: `app.tool.${tool}`, label: `${tool[0].toUpperCase()}${tool.slice(1)} tool`, category: "Tools", shortcut: key, run: () => s.setSession({ tool }) });
    }
    WORKSPACES.forEach((w) => add({ id: `app.ws.${w.id}`, label: `Go to ${w.label} workspace`, category: "Workspace", shortcut: `Mod+${w.key}`, run: () => this.switchWorkspace(w.id) }));
  }

  /** Every command for the palette: UI actions + registry commands flagged palette. */
  paletteEntries(): { id: string; label: string; category: string; shortcut?: string; enabled: boolean }[] {
    const out: { id: string; label: string; category: string; shortcut?: string; enabled: boolean }[] = [];
    for (const a of this.actions.values()) out.push({ id: a.id, label: a.label, category: a.category, shortcut: a.shortcut, enabled: !a.enabled || a.enabled() });
    for (const d of this.store.registry.values()) if (d.palette) out.push({ id: d.id, label: this.store.label(d.id, {}), category: d.category, shortcut: d.shortcut, enabled: this.store.isEnabled(d.id) });
    // quick-add entries
    for (const prim of ["box", "sphere", "cylinder", "cone", "torus", "plane", "rock", "tree"]) {
      out.push({ id: `add.mesh.${prim}`, label: `Add ${prim}`, category: "Add", enabled: true });
    }
    out.push({ id: "add.light.point", label: "Add point light", category: "Add", enabled: true });
    out.push({ id: "add.light.spot", label: "Add spot light", category: "Add", enabled: true });
    out.push({ id: "add.empty", label: "Add empty", category: "Add", enabled: true });
    return out;
  }

  runPaletteEntry(id: string): void {
    if (id.startsWith("add.")) {
      const [, kind, sub] = id.split(".");
      const target = this.viewport.orbit.target;
      const pos: [number, number, number] = [target.x, target.y, target.z];
      if (kind === "mesh") this.do("object.add", { kind: "mesh", primitive: sub, position: pos });
      else if (kind === "light") { const lid = this.do("object.add", { kind: "light", name: `${sub[0].toUpperCase()}${sub.slice(1)} light`, position: [pos[0], pos[1] + 3, pos[2]] }) as string; if (lid) this.do("object.set", { id: lid, path: ["light", "type"], value: sub }); }
      else this.do("object.add", { kind: "empty", position: pos });
      return;
    }
    this.run(id);
  }

  openPalette(): void {
    const host = document.getElementById("palette-host")!;
    if (host.firstChild) { clear(host); return; }
    const input = h("input", { class: "palette-input", placeholder: "Type a command, workspace or object…", spellcheck: "false", "aria-label": "Command" });
    const list = h("div", { class: "palette-list", role: "listbox" });
    let index = 0;
    let items: { id: string; label: string; category: string; shortcut?: string; enabled: boolean }[] = [];
    const objects = () => this.store.project.order.map((id) => ({ id: `select:${id}`, label: this.store.project.objects[id].name, category: "Select", enabled: true }));
    const draw = () => {
      const q = input.value.trim().toLowerCase();
      const all = [...this.paletteEntries(), ...objects()];
      items = all.map((it) => ({ it, score: score(q, `${it.category} ${it.label}`) })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 40).map((x) => x.it);
      index = Math.min(index, Math.max(0, items.length - 1));
      clear(list);
      items.forEach((it, i) => list.append(h("div", { class: `palette-item${i === index ? " on" : ""}${it.enabled ? "" : " disabled"}`, role: "option", "aria-selected": i === index ? "true" : "false",
        onmousedown: (e: MouseEvent) => { e.preventDefault(); index = i; go(); } },
        h("span", { class: "palette-cat" }, it.category), h("span", { class: "palette-label" }, it.label), h("span", { class: "spacer" }), it.shortcut ? h("kbd", {}, prettyShortcut(it.shortcut)) : null)));
      if (!items.length) list.append(h("div", { class: "palette-empty" }, "No matching command"));
    };
    const close = () => clear(host);
    const go = () => {
      const it = items[index];
      if (!it || !it.enabled) return;
      close();
      if (it.id.startsWith("select:")) { this.store.select([it.id.slice(7)]); this.viewport.frameSelection(); }
      else this.runPaletteEntry(it.id);
    };
    input.addEventListener("input", () => { index = 0; draw(); });
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") { index = Math.min(items.length - 1, index + 1); draw(); e.preventDefault(); }
      else if (e.key === "ArrowUp") { index = Math.max(0, index - 1); draw(); e.preventDefault(); }
      else if (e.key === "Enter") go();
      else if (e.key === "Escape") close();
      e.stopPropagation();
    });
    host.append(h("div", { class: "palette-backdrop", onmousedown: close }), h("div", { class: "palette" }, h("div", { class: "palette-search" }, svg(icon("search")), input), list,
      h("div", { class: "palette-foot" }, "↑↓ to move · ↵ to run · esc to close · every entry is a registered command")));
    draw();
    input.focus();
  }

  // ---------------------------------------------------------------- keyboard

  private onKey(e: KeyboardEvent): void {
    if (e.key === "Control" || e.key === "Meta") { this.viewport.setSnapping(true); return; }
    const t = e.target as HTMLElement;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
    const mod = e.metaKey || e.ctrlKey;
    const k = e.key;
    const s = this.store;
    const stop = () => { e.preventDefault(); e.stopPropagation(); };
    if (mod && (k === "k" || k === "K")) { stop(); this.openPalette(); return; }
    if (mod && (k === "z" || k === "Z")) { stop(); this.run(e.shiftKey ? "app.redo" : "app.undo"); return; }
    if (mod && (k === "y" || k === "Y")) { stop(); this.run("app.redo"); return; }
    if (mod && (k === "s" || k === "S")) { stop(); this.run("app.save"); return; }
    if (mod && (k === "o" || k === "O")) { stop(); this.run("app.open"); return; }
    if (mod && (k === "d" || k === "D")) { stop(); this.run("object.duplicate"); return; }
    if (mod && (k === "g" || k === "G")) { stop(); this.run("object.group"); return; }
    if (mod && e.altKey && (k === "c" || k === "C" || e.code === "KeyC")) { stop(); this.run("app.cameraFromView"); return; }
    if (mod && /^[0-9]$/.test(k)) {
      const w = WORKSPACES.find((x) => x.key === k);
      if (w) { stop(); this.switchWorkspace(w.id); }
      return;
    }
    if (mod || e.altKey) return;
    switch (k) {
      case " ": stop(); this.togglePlay(); return;
      case "q": case "Q": s.setSession({ tool: "select" }); return;
      case "w": case "W": s.setSession({ tool: "move" }); return;
      case "e": case "E": s.setSession({ tool: "rotate" }); return;
      case "r": case "R": s.setSession({ tool: "scale" }); return;
      case "f": case "F": this.viewport.frameSelection(); return;
      case "h": case "H": if (s.session.selection.length) this.run("object.toggleVisible"); return;
      case "i": case "I": if (s.session.selection.length) { this.run("key.transform"); toast("Keyed transform"); } return;
      case "c": stop(); this.run("app.lookSelected"); return;
      case "C": stop(); this.run("app.lookProgram"); return;
      case "Backspace": case "Delete": if (s.session.selection.length) { stop(); this.run("object.delete"); } return;
      case "Escape": if (document.getElementById("palette-host")?.firstChild) clear(document.getElementById("palette-host")!); else s.select([]); return;
      case "Tab": stop(); this.run("app.panels"); return;
      case "`": stop(); this.run("app.fullscreen"); return;
      case "ArrowLeft": stop(); this.setFrame(s.session.frame - (e.shiftKey ? 10 : 1)); return;
      case "ArrowRight": stop(); this.setFrame(s.session.frame + (e.shiftKey ? 10 : 1)); return;
      case "Home": stop(); this.run("app.toStart"); return;
      case "End": stop(); this.run("app.toEnd"); return;
      case "j": case "J": this.setFrame(s.session.frame - 1); return;
      case "k": case "K": if (s.session.playing) this.togglePlay(); return;
      case "l": case "L": if (!s.session.playing) this.togglePlay(); return;
    }
  }

  // ---------------------------------------------------------------- files

  renameProject(): void {
    const name = prompt("Project name", this.store.project.meta.name);
    if (name && name.trim()) this.do("project.rename", { name });
  }

  saveFile(): void {
    const text = serialize(this.store.project);
    const blob = new Blob([text], { type: "application/json" });
    const a = h("a", { href: URL.createObjectURL(blob), download: `${this.store.project.meta.name.replace(/[^\w.-]+/g, "-")}.ebproj.json` });
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
    this.saveLocal(true);
    this.store.dirty = false;
    this.renderTitle();
    toast("Saved project file and browser copy", "ok");
  }

  saveLocal(quiet = false): void {
    const lib = JSON.parse(localStorage.getItem(PROJECTS_KEY) || "{}");
    lib[this.store.project.meta.name] = { savedAt: new Date().toISOString(), project: JSON.parse(serialize(this.store.project)) };
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(lib));
    this.store.dirty = false;
    this.renderTitle();
    if (!quiet) toast(`Saved “${this.store.project.meta.name}” in this browser`, "ok");
  }

  openFile(): void {
    const inp = h("input", { type: "file", accept: ".json,.ebproject,.ebproj" });
    inp.addEventListener("change", async () => {
      const f = inp.files?.[0];
      if (!f) return;
      try {
        const p = deserialize(await f.text());
        this.store.load(p);
        toast(`Opened ${p.meta.name}${p.meta.template.startsWith("imported-eb2") ? " (imported from EB 2.0)" : ""}`, "ok");
      } catch (e) { toast(`Could not open: ${(e as Error).message}`, "error"); }
    });
    inp.click();
  }

  openLocal(name: string): void {
    const lib = JSON.parse(localStorage.getItem(PROJECTS_KEY) || "{}");
    if (!lib[name]) return;
    try { this.store.load(deserialize(JSON.stringify(lib[name].project))); toast(`Opened “${name}” from this browser`, "ok"); }
    catch (e) { toast(`Could not open: ${(e as Error).message}`, "error"); }
  }

  newProject(template: string): void {
    if (this.store.dirty && !confirm("Start a new project? The current one stays in the browser autosave until the next edit.")) return;
    this.store.load(TEMPLATES[template].make());
    this.setFrame(0);
  }

  fileMenu(anchor: HTMLElement): void {
    const lib = JSON.parse(localStorage.getItem(PROJECTS_KEY) || "{}");
    const items: [string, () => void, string?][] = [
      ["New from River Valley template", () => this.newProject("river-valley")],
      ["New empty project", () => this.newProject("empty")],
      ["Open project file…", () => this.openFile(), "Mod+O"],
      ["Save project file", () => this.saveFile(), "Mod+S"],
      ["Save in this browser", () => this.saveLocal()],
      ...Object.keys(lib).sort().map((n) => [`Open “${n}” (browser)`, () => this.openLocal(n)] as [string, () => void]),
    ];
    popupMenu(anchor, items);
  }

  dropAsset(asset: any, position: [number, number, number]): void {
    if (asset.type === "mesh") this.do("object.add", { kind: "mesh", primitive: asset.primitive, position, name: asset.name });
    else if (asset.type === "light") { const id = this.do("object.add", { kind: "light", name: asset.name, position: [position[0], position[1] + 2.5, position[2]] }) as string; if (id) this.do("object.set", { id, path: ["light", "type"], value: asset.light }); }
    else if (asset.type === "material") {
      const id = this.viewport.pick({ clientX: asset.x ?? 0, clientY: asset.y ?? 0 });
      if (id) this.do("material.assign", { ids: [id], material: asset.id });
    } else if (asset.type === "scatter") {
      const id = this.do("object.add", { kind: "scatter", name: asset.name }) as string;
      if (id) this.do("object.set", { id, path: ["scatter"], value: { ...this.store.project.objects[id].scatter!, kind: asset.scatter, count: asset.count } });
    } else if (asset.type === "camera") {
      this.do("camera.add", { transform: { position: [position[0], position[1] + 1.7, position[2]], rotation: [0, 0, 0], scale: [1, 1, 1] } });
    }
  }

  /** Offer recovery of a newer autosave at startup. */
  offerRecovery(): void {
    const rec = readAutosave(localStorage);
    if (!rec) return;
    const bar = h("div", { class: "recovery" }, svg(icon("doc")),
      h("span", {}, `Recovered autosave of “${rec.name}” from ${new Date(rec.savedAt).toLocaleString()}.`),
      h("button", { class: "btn primary", onclick: () => { try { this.store.load(deserialize(JSON.stringify(rec.project))); toast("Autosave restored", "ok"); } catch (e) { toast((e as Error).message, "error"); } bar.remove(); } }, "Restore"),
      h("button", { class: "btn", onclick: () => bar.remove() }, "Keep template"));
    this.root.querySelector(".viewport-wrap")?.append(bar);
  }
}

function score(q: string, text: string): number {
  if (!q) return 1;
  const t = text.toLowerCase();
  if (t.includes(q)) return 100 - t.indexOf(q) * 0.1;
  let i = 0, s = 0;
  for (const c of q) {
    const j = t.indexOf(c, i);
    if (j < 0) return 0;
    s += j === i ? 3 : 1;
    i = j + 1;
  }
  return s;
}

export function popupMenu(anchor: HTMLElement, items: [string, () => void, string?][]): void {
  document.querySelectorAll(".popup-menu").forEach((m) => m.remove());
  const r = anchor.getBoundingClientRect();
  const menu = h("div", { class: "popup-menu", role: "menu", style: { left: `${r.left}px`, top: `${r.bottom + 4}px` } },
    ...items.map(([label, fn, sc]) => h("button", { role: "menuitem", onclick: () => { menu.remove(); fn(); } }, h("span", {}, label), h("span", { class: "spacer" }), sc ? h("kbd", {}, prettyShortcut(sc)) : null)));
  document.body.append(menu);
  const off = (e: MouseEvent) => { if (!menu.contains(e.target as Node)) { menu.remove(); document.removeEventListener("mousedown", off); } };
  setTimeout(() => document.addEventListener("mousedown", off), 0);
}

export const debouncedToast = debounce(toast, 300);
