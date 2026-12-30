// Viewport overlays: tool strip, view switcher, HUD, composition guides, stats, grade preview
// and before/after split. Everything reads the shared store.
import { h, clear, svg, fmtNum, append } from "./dom.ts";
import { icon } from "./icons.ts";
import type { App } from "./app.ts";
import { PROGRAM } from "./viewport.ts";
import { cameraAt } from "../core/animation.ts";
import { timecode, depthOfField } from "../core/lens.ts";

export function mountOverlays(app: App, wrap: HTMLElement): void {
  const s = app.store;
  const vp = app.viewport;
  const tools = h("div", { class: "vp-toolbar vp-top-left" });
  const view = h("div", { class: "vp-toolbar vp-top-center" });
  const stats = h("div", { class: "vp-stats vp-top-right mono" });
  const hud = h("div", { class: "vp-hud vp-bottom-left" });
  const guides = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  guides.setAttribute("class", "vp-guides");
  const vignette = h("div", { class: "vp-vignette" });
  const grain = h("canvas", { class: "vp-grain", width: 256, height: 256 }) as HTMLCanvasElement;
  const before = h("canvas", { class: "vp-before" }) as HTMLCanvasElement;
  const divider = h("div", { class: "vp-divider", title: "Drag to compare ungraded (left) and graded (right)" }, h("span", { class: "vp-divider-label left" }, "UNGRADED"), h("span", { class: "vp-divider-label right" }, "GRADED"));
  wrap.append(before, vignette, grain, guides as unknown as HTMLElement, divider, tools, view, stats, hud);
  let split = 0.5;
  divider.addEventListener("pointerdown", (e) => {
    divider.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => { const r = wrap.getBoundingClientRect(); split = Math.min(0.95, Math.max(0.05, (ev.clientX - r.left) / r.width)); vp.dirty = true; layoutDivider(); };
    const up = () => { divider.removeEventListener("pointermove", move); divider.removeEventListener("pointerup", up); };
    divider.addEventListener("pointermove", move);
    divider.addEventListener("pointerup", up);
  });
  const layoutDivider = () => { divider.style.left = `${split * 100}%`; };
  layoutDivider();

  // film grain texture (static noise, animated by offset)
  const gctx = grain.getContext("2d");
  if (gctx) {
    const img = gctx.createImageData(256, 256);
    let seed = 1234567;
    for (let i = 0; i < img.data.length; i += 4) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; const v = seed % 255; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
    gctx.putImageData(img, 0, 0);
  }

  const drawTools = () => {
    clear(tools);
    const t = s.session.tool;
    const btn = (tool: typeof t, ic: string, key: string, label: string) => h("button", { class: `tool${t === tool ? " on" : ""}`, title: `${label} (${key})`, "aria-pressed": t === tool ? "true" : "false", onclick: () => s.setSession({ tool }) }, svg(icon(ic)));
    tools.append(btn("select", "select", "Q", "Select"), btn("move", "move", "W", "Move"), btn("rotate", "rotate", "E", "Rotate"), btn("scale", "scale", "R", "Scale"),
      h("span", { class: "vp-sep" }),
      h("button", { class: "tool", title: "Frame selection (F)", onclick: () => vp.frameSelection() }, svg(icon("focus"))),
      h("button", { class: "tool", title: "Full viewport (`)", onclick: () => app.run("app.fullscreen") }, svg(icon("maximize"))));
  };

  const drawView = () => {
    clear(view);
    const look = s.session.lookThrough;
    const cams = s.project.order.filter((id) => s.project.objects[id].kind === "camera");
    const sel = h("select", { class: "vp-select", "aria-label": "View", onchange: (e: Event) => {
      const v = (e.target as HTMLSelectElement).value;
      s.setSession({ lookThrough: v === "" ? null : v });
    } },
      h("option", { value: "", selected: !look }, "Free view"),
      h("option", { value: PROGRAM, selected: look === PROGRAM }, "Program · cut track"),
      ...cams.map((id) => h("option", { value: id, selected: look === id }, s.project.objects[id].name)));
    view.append(svg(icon("camera"), "icon role-camera"), sel);
    const mode = s.project.render.viewportMode;
    view.append(h("span", { class: `vp-mode vp-mode-${mode}`, title: "Simulated: the browser preview is WebGL raster in every mode" }, `EB ${mode[0].toUpperCase()}${mode.slice(1)}`, h("em", {}, "simulated")));
  };

  const drawHud = () => {
    clear(hud);
    const p = s.project, f = s.session.frame;
    const look = s.session.lookThrough;
    const tc = timecode(f, p.animation.fps);
    if (look) {
      const v = look === PROGRAM ? cameraAt(p, f) : cameraAt(p, f, look);
      if (!v) { hud.append(h("div", { class: "hud-line" }, "No camera on the cut track at this frame")); return; }
      const dof = depthOfField(v.lens);
      const cam = p.objects[v.camera];
      hud.append(
        h("div", { class: "hud-line hud-title" }, svg(icon("camera"), "icon role-camera"), cam.name, v.shot ? h("span", { class: "hud-shot", style: { color: v.shot.color } }, ` · ${v.shot.name}`) : null),
        h("div", { class: "hud-line mono" }, `${fmtNum(v.lens.focal, 1)} mm  ƒ/${fmtNum(v.lens.fstop, 1)}  ${fmtNum(v.lens.focus, 2)} m  ${fmtNum(v.lens.shutter, 0)}°`),
        h("div", { class: "hud-line mono dim" }, `DoF ${fmtNum(dof.near, 2)}–${dof.far === Infinity ? "∞" : fmtNum(dof.far, 2)} m · ${tc}`),
        look !== PROGRAM ? h("div", { class: "hud-line dim" }, "Piloting: drag to look · right-drag to truck · wheel to dolly") : h("div", { class: "hud-line dim" }, "Program view follows the cut track"));
    } else {
      const id = s.selected;
      const o = id ? p.objects[id] : null;
      if (o) {
        const t = o.transform;
        hud.append(h("div", { class: "hud-line hud-title" }, svg(icon(o.kind === "camera" ? "camera" : o.kind), `icon role-${o.kind}`), o.name, o.locked ? h("span", { class: "dim" }, " · locked") : null),
          h("div", { class: "hud-line mono" }, `P ${t.position.map((v) => fmtNum(v, 2)).join("  ")}`),
          h("div", { class: "hud-line mono dim" }, `R ${t.rotation.map((v) => fmtNum(v, 1)).join("  ")}  S ${t.scale.map((v) => fmtNum(v, 2)).join("  ")}`));
      } else hud.append(h("div", { class: "hud-line mono dim" }, tc));
    }
  };

  const drawGuides = () => {
    while (guides.firstChild) guides.removeChild(guides.firstChild);
    const W = wrap.clientWidth, H = wrap.clientHeight;
    guides.setAttribute("viewBox", `0 0 ${W} ${H}`);
    guides.setAttribute("width", String(W));
    guides.setAttribute("height", String(H));
    if (!s.session.lookThrough) return;
    const g = vp.gate();
    const G = s.project.cinema.guides;
    const add = (tag: string, attrs: Record<string, string | number>) => {
      const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
      guides.appendChild(e);
    };
    add("path", { d: `M0 0H${W}V${H}H0Z M${g.x} ${g.y}v${g.h}h${g.w}v${-g.h}Z`, fill: "rgba(6,7,8,0.72)", "fill-rule": "evenodd" });
    add("rect", { x: g.x + 0.5, y: g.y + 0.5, width: g.w - 1, height: g.h - 1, fill: "none", stroke: "rgba(255,255,255,0.35)" });
    const line = (x1: number, y1: number, x2: number, y2: number, op = 0.38) => add("line", { x1, y1, x2, y2, stroke: `rgba(255,255,255,${op})`, "stroke-width": 1 });
    if (G.thirds) for (const t of [1 / 3, 2 / 3]) { line(g.x + g.w * t, g.y, g.x + g.w * t, g.y + g.h); line(g.x, g.y + g.h * t, g.x + g.w, g.y + g.h * t); }
    if (G.golden) for (const t of [0.382, 0.618]) { line(g.x + g.w * t, g.y, g.x + g.w * t, g.y + g.h, 0.25); line(g.x, g.y + g.h * t, g.x + g.w, g.y + g.h * t, 0.25); }
    if (G.center) { const cx = g.x + g.w / 2, cy = g.y + g.h / 2; line(cx - 12, cy, cx + 12, cy, 0.7); line(cx, cy - 12, cx, cy + 12, 0.7); }
    if (G.safe) for (const t of [0.9, 0.8]) add("rect", { x: g.x + (g.w * (1 - t)) / 2, y: g.y + (g.h * (1 - t)) / 2, width: g.w * t, height: g.h * t, fill: "none", stroke: "rgba(233,162,59,0.5)", "stroke-dasharray": "4 4" });
    const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
    label.setAttribute("x", String(g.x + g.w - 8));
    label.setAttribute("y", String(g.y + 16));
    label.setAttribute("text-anchor", "end");
    label.setAttribute("class", "gate-label");
    label.textContent = G.aspect;
    guides.appendChild(label);
  };

  const applyGrade = () => {
    const c = s.project.composite;
    const canvas = vp.renderer.domElement;
    const temp = c.temperature; // -1 (cool) .. 1 (warm)
    canvas.style.filter = `contrast(${c.contrast}) saturate(${c.saturation}) sepia(${Math.max(0, temp) * 0.25}) hue-rotate(${temp < 0 ? temp * -12 : c.tint * 10}deg) brightness(${c.gain * (1 + c.lift * 0.3)})`;
    vignette.style.opacity = String(c.vignette);
    grain.style.opacity = String(c.grain * 0.6);
    const compare = c.compare && s.session.workspace === "composite";
    before.style.display = compare ? "block" : "none";
    divider.style.display = compare ? "block" : "none";
  };

  let last = 0;
  vp.onFrame.push(() => {
    const now = performance.now();
    if (s.project.composite.grain > 0) grain.style.backgroundPosition = `${(now * 0.37) % 256}px ${(now * 0.61) % 256}px`;
    if (s.project.composite.compare && s.session.workspace === "composite") {
      const src = vp.renderer.domElement;
      if (before.width !== src.width || before.height !== src.height) { before.width = src.width; before.height = src.height; }
      const ctx = before.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, before.width, before.height);
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, before.width * split, before.height);
        ctx.clip();
        ctx.drawImage(src, 0, 0);
        ctx.restore();
      }
    }
    if (now - last < 250) return;
    last = now;
    const hist = vp.stats.history;
    const avg = hist.length ? hist.reduce((a, b) => a + b, 0) / hist.length : 0;
    clear(stats);
    append(stats, [
      h("div", { title: "Measured in this browser session (requestAnimationFrame interval while redrawing)" }, `${avg > 0 ? fmtNum(1000 / avg, 0) : "—"} fps · ${fmtNum(avg, 1)} ms`),
      h("div", { class: "dim" }, `${vp.stats.calls} draws · ${(vp.stats.triangles / 1000).toFixed(1)}k tris`),
      s.project.render.viewportMode === "path" ? h("div", { class: "sim" }, `${vp.samples}/256 passes (simulated)`) : null]);
    if (s.session.playing) drawHud();
  });

  const all = () => { drawTools(); drawView(); drawHud(); drawGuides(); applyGrade(); };
  s.subscribe((e) => {
    if (e.type === "session") {
      if (e.keys.includes("tool")) drawTools();
      if (e.keys.includes("lookThrough") || e.keys.includes("workspace")) { drawView(); drawGuides(); applyGrade(); }
      if (e.keys.includes("frame") || e.keys.includes("selection") || e.keys.includes("lookThrough") || !e.keys.length) drawHud();
    } else {
      if (e.paths.some((p) => p.startsWith("cinema") || p === "")) drawGuides();
      if (e.paths.some((p) => p.startsWith("composite") || p === "")) applyGrade();
      if (e.paths.some((p) => p.startsWith("objects") || p.startsWith("order") || p.startsWith("render") || p === "")) drawView();
      drawHud();
    }
  });
  vp.host.addEventListener("eb-resize", () => drawGuides());
  vp.host.addEventListener("eb-workspace", () => all());
  all();
}
