// UI smoke test: mounts the whole application shell in jsdom with a stand-in WebGL renderer
// (no GPU or browser here), visits every workspace and drives real interactions through the
// DOM and the shared store. It checks wiring and runtime errors, not pixels.
import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

const dom = new JSDOM(`<!doctype html><html><body><div id="app" class="app"></div></body></html>`, { url: "http://localhost/", pretendToBeVisual: true });
const w = dom.window;
const errors = [];
w.addEventListener("error", (e) => errors.push(String(e.error?.stack ?? e.message)));
for (const k of ["window", "document", "navigator", "HTMLElement", "HTMLCanvasElement", "HTMLInputElement", "HTMLSelectElement", "Node", "Element", "CustomEvent", "Event", "KeyboardEvent", "MouseEvent", "localStorage", "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame", "DOMParser", "Blob"]) {
  const force = ["navigator", "CustomEvent", "Event", "KeyboardEvent", "MouseEvent"].includes(k);
  if (!(k in globalThis) || force) Object.defineProperty(globalThis, k, { value: w[k] ?? w.window[k], configurable: true, writable: true });
}
globalThis.window = w;
globalThis.PointerEvent = w.MouseEvent;
globalThis.prompt = () => null;
globalThis.confirm = () => true;
w.HTMLCanvasElement.prototype.getContext = () => null;
w.HTMLCanvasElement.prototype.toDataURL = () => "data:image/png;base64,";
w.HTMLElement.prototype.setPointerCapture = () => {};
w.HTMLElement.prototype.hasPointerCapture = () => false;
w.HTMLElement.prototype.releasePointerCapture = () => {};
w.Element.prototype.setPointerCapture = () => {};
w.URL.createObjectURL = () => "blob:x";
w.URL.revokeObjectURL = () => {};
w.HTMLAnchorElement.prototype.click = () => {};

const { createStore, riverValleyProject } = await import("../src/core/index.ts");
const { App } = await import("../src/ui/app.ts");
const { WORKSPACES, startQueueRunner } = await import("../src/ui/workspaces.ts");
const THREE = await import("three");

class FakeRenderer {
  constructor() {
    this.domElement = document.createElement("canvas");
    this.shadowMap = { enabled: true, type: 0 };
    this.info = { render: { calls: 0, triangles: 0 }, memory: { geometries: 0, textures: 0 } };
    this.renders = 0;
    this.toneMappingExposure = 1;
  }
  setPixelRatio() {}
  setSize(wd, ht) { this.domElement.width = wd; this.domElement.height = ht; }
  render(scene, camera) {
    this.renders++;
    let tris = 0;
    scene.traverse((o) => { if (o.isMesh && o.geometry?.attributes?.position) tris += o.geometry.attributes.position.count / 3; });
    this.info.render.triangles = Math.round(tris);
    this.info.render.calls = 1;
    camera.updateMatrixWorld();
  }
  setRenderTarget() {}
  setScissorTest() {}
  setViewport() {}
  setScissor() {}
  getPixelRatio() { return 1; }
  getSize(v) { return v.set(this.domElement.width, this.domElement.height); }
  getRenderTarget() { return null; }
  dispose() {}
}

const store = createStore(riverValleyProject());
const renderer = new FakeRenderer();
const app = new App(store, document.getElementById("app"), { renderer });
startQueueRunner(app);
const tick = (ms = 40) => new Promise((r) => setTimeout(r, ms));
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];
const click = (el) => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
const key = (k, opts = {}) => w.dispatchEvent(new w.KeyboardEvent("keydown", { key: k, bubbles: true, ...opts }));

test("shell mounts with ten workspaces, docks and a viewport", async () => {
  await tick(60);
  assert.equal($$(".ws-tab").length, 10);
  assert.ok($(".viewport-canvas"));
  assert.ok(renderer.renders > 0, "viewport rendered");
  assert.ok($$(".tree-row").length >= 10, "hierarchy rows");
  assert.equal(errors.length, 0, errors.join("\n"));
});

test("viewport builds the River Valley scene from the project", () => {
  const vp = app.viewport;
  const p = store.project;
  for (const id of p.order) assert.ok(vp.nodes.has(id), `node for ${p.objects[id].name}`);
  let instanced = 0, terrainVerts = 0;
  vp.scene.traverse((o) => { if (o.isInstancedMesh) instanced += o.count; if (o.userData.terrain) terrainVerts = o.geometry.attributes.position.count; });
  assert.ok(instanced > 200, `scatter instances ${instanced}`);
  assert.equal(terrainVerts, p.world.terrain.resolution ** 2);
});

test("every workspace mounts its panels without errors", async () => {
  for (const ws of WORKSPACES) {
    app.switchWorkspace(ws.id);
    await tick(10);
    assert.equal(document.getElementById("app").dataset.workspace, ws.id);
    const panels = $$(".panel").map((p) => p.dataset.panel);
    for (const id of [...ws.left, ...ws.right]) {
      const tabbedRight = ws.tabbed?.includes("right") && ws.right.includes(id) && id !== ws.right[0];
      if (!tabbedRight) assert.ok(panels.includes(id), `${ws.id}: panel ${id}`);
    }
    assert.ok(panels.includes(ws.bottom[0]), `${ws.id}: bottom ${ws.bottom[0]}`);
    assert.equal($$(".panel-error").length, 0, `${ws.id}: ${$$(".panel-error").map((e) => e.textContent).join(";")}`);
  }
  assert.equal(errors.length, 0, errors.join("\n"));
});

test("selection is shared: picking in the hierarchy fills the inspector in any workspace", async () => {
  app.switchWorkspace("world");
  const boulder = store.project.order.find((id) => store.project.objects[id].name === "Boulder");
  click($(`.tree-row[data-id="${boulder}"]`));
  await tick(30);
  assert.deepEqual(store.session.selection, [boulder]);
  assert.ok($(".panel-inspector").textContent.includes("Transform"));
  app.switchWorkspace("model");
  await tick(20);
  assert.ok($(".panel-inspector").textContent.includes("Geometry"));
  assert.ok($(".panel-modelStats").textContent.includes("Vertices"));
});

test("a camera created in Cinema appears in World's hierarchy and the viewport", async () => {
  app.switchWorkspace("cinema");
  assert.equal(store.session.lookThrough, "__program", "Cinema enters program view");
  app.run("app.cameraFromView");
  await tick(30);
  const id = store.selected;
  assert.equal(store.project.objects[id].kind, "camera");
  assert.ok(app.viewport.nodes.has(id));
  app.switchWorkspace("world");
  await tick(30);
  assert.ok($(`.tree-row[data-id="${id}"]`), "camera row in World");
  store.undo();
  await tick(30);
  assert.equal($(`.tree-row[data-id="${id}"]`), null);
});

test("a material edit in Material reaches every assigned object's viewport material", async () => {
  app.switchWorkspace("material");
  const stone = store.project.materialOrder.find((m) => store.project.materials[m].name === "Wet Stone");
  app.ui.activeMaterial = stone;
  app.refresh("materialEditor");
  store.dispatch("material.set", { id: stone, key: "baseColor", value: "#ff0000" });
  await tick(20);
  const users = store.project.order.filter((id) => store.project.objects[id].material === stone);
  for (const id of users) {
    let found = false;
    app.viewport.nodes.get(id).traverse((o) => { if (o.isMesh && o.userData.usesMaterial) { found = true; assert.equal(o.material.color.getHexString(), new THREE.Color("#ff0000").getHexString()); } });
    assert.ok(found, store.project.objects[id].name);
  }
  assert.ok($(".node-graph"), "node graph renders");
});

test("light changes move the sun and exposure; Render estimates and queues", async () => {
  app.switchWorkspace("light");
  const before = app.viewport.sun.position.clone();
  store.dispatch("settings.set", { section: "light", path: ["timeOfDay"], value: 18.5 });
  await tick(20);
  assert.ok(app.viewport.sun.position.distanceTo(before) > 1);
  assert.ok($(".sun-diagram"));
  app.switchWorkspace("render");
  await tick(20);
  assert.match($(".panel-estimate").textContent, /ESTIMATED/);
  const n = store.project.render.queue.length;
  click($(".render-shots .btn.primary"));
  await tick(20);
  assert.equal(store.project.render.queue.length, n + 1);
  assert.ok($(".panel-queue, .panel-tabs"));
});

test("Render workspace renders real CPU frames, labels their time measured and warns about scene content", async () => {
  app.switchWorkspace("render");
  await tick(20);
  assert.match($(".panel-estimate").textContent, /leave-one-shot-out/);
  assert.match($(".panel-estimate").textContent, /Scene content does not change this estimate/);
  const panel = $(".cpu-preview");
  assert.ok(panel, "CPU preview panel mounted");
  const small = [...panel.querySelectorAll(".segmented button")].find((b) => b.textContent === "160×90");
  small.click();
  await tick(20);
  const btn = [...document.querySelectorAll(".cpu-preview button")].find((b) => /Render current frame/.test(b.textContent));
  btn.click();
  for (let i = 0; i < 200 && !/frame\(s\) at 160×90/.test($(".cpu-preview").textContent); i++) await tick(25);
  const text = $(".cpu-preview").textContent;
  assert.match(text, /1\/1 frame\(s\) at 160×90/);
  assert.match(text, /measured, this browser's CPU/);
  assert.ok($(".cpu-row .badge-measured"), "per-frame time carries a MEASURED badge");
});

test("command palette lists registered commands and runs one", async () => {
  key("k", { metaKey: true });
  await tick(10);
  const input = $(".palette-input");
  assert.ok(input);
  input.value = "add sphere";
  input.dispatchEvent(new w.Event("input"));
  const count = store.project.order.length;
  input.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Enter" }));
  await tick(10);
  assert.equal(store.project.order.length, count + 1);
  assert.equal(store.project.objects[store.selected].mesh.primitive, "sphere");
});

test("keyboard: undo/redo, tools, delete, timeline stepping, workspace switching", async () => {
  const id = store.selected;
  key("Backspace");
  assert.equal(store.project.objects[id], undefined);
  key("z", { metaKey: true });
  assert.ok(store.project.objects[id]);
  key("e");
  assert.equal(store.session.tool, "rotate");
  const f = store.session.frame;
  key("ArrowRight");
  assert.equal(store.session.frame, f + 1);
  key("6", { metaKey: true });
  assert.equal(store.session.workspace, "cinema");
  key("1", { metaKey: true });
  assert.equal(store.session.workspace, "world");
});

test("timeline playback advances the shared clock and cameras follow their shot rigs", async () => {
  app.setFrame(0);
  app.togglePlay();
  await tick(400);
  app.togglePlay();
  assert.ok(store.session.frame > 0, `frame ${store.session.frame}`);
  const shot = store.project.cinema.shots[0];
  app.setFrame(shot.end);
  store.setSession({ lookThrough: "__program" });
  app.viewport.dirty = true;
  await tick(60);
  const camY = app.viewport.camera.position.y;
  const base = store.project.objects[shot.camera].transform.position[1];
  assert.ok(Math.abs(camY - (base + shot.rigAmount)) < 1e-6, `crane end height ${camY}`);
  store.setSession({ lookThrough: null });
});

test("inspector numeric scrub produces exactly one undo step", async () => {
  app.switchWorkspace("world");
  const boulder = store.project.order.find((id) => store.project.objects[id].name === "Boulder");
  store.select([boulder]);
  await tick(30);
  const label = [...document.querySelectorAll(".panel-inspector .vec3-field")][0].querySelector(".axis-x .field-label");
  const depth = store.undoStack.length;
  const x0 = store.project.objects[boulder].transform.position[0];
  label.dispatchEvent(new w.MouseEvent("pointerdown", { clientX: 100, bubbles: true }));
  for (let i = 1; i <= 8; i++) label.dispatchEvent(new w.MouseEvent("pointermove", { clientX: 100 + i * 5, bubbles: true }));
  label.dispatchEvent(new w.MouseEvent("pointerup", { clientX: 140, bubbles: true }));
  assert.equal(store.undoStack.length, depth + 1);
  assert.ok(Math.abs(store.project.objects[boulder].transform.position[0] - (x0 + 40 * 0.05)) < 1e-9);
});

test("autosave and save-to-browser round-trip through localStorage", async () => {
  app.flushAutosave();
  const rec = JSON.parse(localStorage.getItem("eb3.workspace.autosave"));
  assert.equal(rec.project.meta.name, store.project.meta.name);
  app.saveLocal(true);
  const lib = JSON.parse(localStorage.getItem("eb3.workspace.projects"));
  assert.ok(lib["River Valley"]);
  store.dispatch("project.rename", { name: "Changed" });
  app.openLocal("River Valley");
  assert.equal(store.project.meta.name, "River Valley");
  await tick(30);
  assert.equal(errors.length, 0, errors.join("\n"));
});

test("dashboard page renders the evidence (Research Lab)", async () => {
  const path = await import("node:path");
  const fs = await import("node:fs");
  const dir = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../../Dashboard");
  if (!fs.existsSync(path.join(dir, "data.js"))) return;
  const { JSDOM: J, VirtualConsole } = await import("jsdom");
  const vc = new VirtualConsole();
  const errs = [];
  vc.on("jsdomError", (e) => errs.push(String(e)));
  const d = new J(fs.readFileSync(path.join(dir, "index.html"), "utf8"), { url: `file://${dir}/index.html`, runScripts: "dangerously", resources: "usable", virtualConsole: vc, pretendToBeVisual: true });
  await new Promise((r) => d.window.addEventListener("load", r));
  assert.ok(d.window.document.querySelectorAll("#evtable tbody tr").length >= 1);
  assert.ok(d.window.document.querySelectorAll("#hist table").length >= 4);
  assert.deepEqual(errs, []);
  d.window.close();
});

test.after(() => { app.stopAutosave(); w.close(); setTimeout(() => process.exit(0), 50); });
