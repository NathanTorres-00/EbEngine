// Interactive Three.js viewport bound to the shared project. WebGL raster preview only:
// "EB Realtime / Hybrid / Path" here switch preview quality settings and are labelled
// simulated; no EB Engine renderer is involved.
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import type { Store, StoreEvent } from "../core/store.ts";
import type { Id, Project, SceneObject, Vec3 } from "../core/types.ts";
import { cameraAt, cameraPath, evaluateObject, forward } from "../core/animation.ts";
import { heightfield, scatter, slopeAt } from "../core/terrain.ts";
import { sunState, skyColors } from "../core/sun.ts";
import { meteredEV100, verticalFov } from "../core/lens.ts";
import { fbm } from "../core/math.ts";

const ROLE_CAMERA = 0x59b0e3, ACCENT = 0xe9a23b, ROLE_LIGHT = 0xf0d27a;
const DEG = Math.PI / 180;
export const PROGRAM = "__program";

export class Viewport {
  store: Store;
  host: HTMLElement;
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  orbit: OrbitControls;
  gizmo: TransformControls;
  root = new THREE.Group();
  nodes = new Map<Id, THREE.Object3D>();
  mats = new Map<Id, THREE.MeshPhysicalMaterial>();
  sun = new THREE.DirectionalLight(0xffffff, 3);
  hemi = new THREE.HemisphereLight(0xbcd6ea, 0x4a4a3a, 0.6);
  overlayGroup = new THREE.Group();
  selectionBox = new THREE.Box3Helper(new THREE.Box3(), new THREE.Color(ACCENT));
  dirty = true;
  stats = { fps: 0, frameMs: 0, calls: 0, triangles: 0, history: [] as number[] };
  samples = 0;
  onFrame: (() => void)[] = [];
  private raycaster = new THREE.Raycaster();
  private lastTime = performance.now();
  private disposed = false;
  private pilot: { button: number; x: number; y: number } | null = null;
  private down: { x: number; y: number; gizmo: boolean } | null = null;
  private skyKey = "";
  private savedFree: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null;

  constructor(store: Store, host: HTMLElement, opts: { renderer?: THREE.WebGLRenderer } = {}) {
    this.store = store;
    this.host = host;
    this.renderer = opts.renderer ?? new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.className = "viewport-canvas";
    host.appendChild(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 4000);
    this.camera.position.set(48, 34, 86);
    this.orbit = new OrbitControls(this.camera, this.renderer.domElement);
    this.orbit.target.set(0, 4, 6);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.12;
    this.orbit.addEventListener("change", () => (this.dirty = true));
    this.gizmo = new TransformControls(this.camera, this.renderer.domElement);
    this.gizmo.setSize(0.85);
    this.gizmo.addEventListener("dragging-changed", (e: any) => {
      this.orbit.enabled = !e.value && !this.store.session.lookThrough;
      if (e.value) this.store.beginInteraction("gizmo");
      else this.store.endInteraction();
    });
    this.gizmo.addEventListener("objectChange", () => this.gizmoChanged());
    this.gizmo.addEventListener("change", () => (this.dirty = true));
    this.scene.add(this.gizmo.getHelper());
    this.scene.add(this.root, this.sun, this.sun.target, this.hemi, this.overlayGroup, this.selectionBox);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -140; sc.right = 140; sc.top = 140; sc.bottom = -140; sc.near = 1; sc.far = 600;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    this.selectionBox.visible = false;
    this.bindPointer();
    if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => this.resize()).observe(host);
    else window.addEventListener("resize", () => this.resize());
    store.subscribe((e) => this.onStore(e));
    this.rebuildAll();
    this.resize();
    requestAnimationFrame(this.loop);
  }

  dispose(): void { this.disposed = true; this.renderer.dispose(); }

  // ---------------------------------------------------------------- store sync

  private onStore(e: StoreEvent): void {
    if (e.type === "session") {
      if (!e.keys.length || e.keys.includes("selection") || e.keys.includes("tool") || e.keys.includes("lookThrough")) this.updateGizmo();
      if (e.keys.includes("lookThrough")) {
        const look = this.store.session.lookThrough;
        if (look && !this.savedFree) this.savedFree = { pos: this.camera.position.clone(), target: this.orbit.target.clone() };
        if (!look && this.savedFree) {
          this.camera.position.copy(this.savedFree.pos);
          this.orbit.target.copy(this.savedFree.target);
          this.camera.lookAt(this.orbit.target);
          this.savedFree = null;
        }
        this.orbit.enabled = !look;
      }
      this.dirty = true;
      return;
    }
    if (e.reason === "load" || e.paths.includes("")) { this.rebuildAll(); return; }
    const paths = e.paths.filter((p) => !p.startsWith("render.queue") && !p.startsWith("render.history") && !p.startsWith("simulate.caches"));
    if (!paths.length) return;
    if (paths.some((p) => p.startsWith("render.viewport"))) this.resize();
    let world = false, light = false;
    const objs = new Set<string>(), mats = new Set<string>();
    for (const p of paths) {
      const [head, id] = p.split(".");
      if (head === "world") world = true;
      else if (head === "light") light = true;
      else if (head === "objects" && id) objs.add(id);
      else if (head === "objects" || head === "order") this.rebuildObjects();
      else if (head === "materials" && id) mats.add(id);
    }
    if (world) this.rebuildWorld();
    for (const id of mats) this.updateMaterial(id);
    for (const id of objs) this.syncObject(id);
    if (light || world) this.updateLight();
    this.samples = 0;
    this.dirty = true;
    this.updateGizmo();
  }

  rebuildAll(): void {
    for (const n of this.nodes.values()) n.removeFromParent();
    this.nodes.clear();
    for (const m of this.mats.values()) m.dispose();
    this.mats.clear();
    for (const id of this.store.project.materialOrder) this.updateMaterial(id);
    this.rebuildObjects();
    this.updateLight();
    this.updateGizmo();
    this.dirty = true;
  }

  private rebuildObjects(): void {
    const p = this.store.project;
    for (const [id, n] of this.nodes) if (!p.objects[id]) { n.removeFromParent(); this.nodes.delete(id); }
    for (const id of p.order) this.syncObject(id);
  }

  private rebuildWorld(): void {
    const p = this.store.project;
    for (const id of p.order) {
      const k = p.objects[id].kind;
      if (k === "terrain" || k === "water" || k === "scatter") { this.nodes.get(id)?.removeFromParent(); this.nodes.delete(id); this.syncObject(id); }
    }
  }

  material(id: Id | null): THREE.MeshPhysicalMaterial {
    if (id && this.mats.has(id)) return this.mats.get(id)!;
    if (!this.mats.has("__default")) this.mats.set("__default", new THREE.MeshPhysicalMaterial({ color: 0x8c8f88, roughness: 0.7 }));
    return this.mats.get("__default")!;
  }

  private updateMaterial(id: Id): void {
    const m = this.store.project.materials[id];
    if (!m) { this.mats.get(id)?.dispose(); this.mats.delete(id); return; }
    let t = this.mats.get(id);
    if (!t) { t = new THREE.MeshPhysicalMaterial(); this.mats.set(id, t); }
    t.color.set(m.baseColor);
    t.roughness = Math.max(0.02, m.roughness * (1 - 0.6 * m.wetness));
    t.metalness = m.metallic;
    t.specularIntensity = m.specular;
    t.transmission = 0;
    t.transparent = m.opacity < 1 || m.transmission > 0.5;
    t.opacity = m.transmission > 0.5 ? 1 - 0.6 * m.transmission : m.opacity;
    t.emissive.set(m.baseColor);
    t.emissiveIntensity = m.emission;
    t.sheen = m.subsurface * 0.5;
    t.sheenColor.set(m.baseColor);
    t.clearcoat = m.wetness * 0.8;
    t.clearcoatRoughness = 0.15;
    t.needsUpdate = true;
    // terrain vertex colours derive from its material layers
    for (const oid of this.store.project.order) {
      const o = this.store.project.objects[oid];
      if (o.kind === "terrain" && o.material === id) { this.nodes.get(oid)?.removeFromParent(); this.nodes.delete(oid); this.syncObject(oid); }
    }
    this.dirty = true;
  }

  syncObject(id: Id): void {
    const p = this.store.project;
    const o = p.objects[id];
    const existing = this.nodes.get(id);
    if (!o) { existing?.removeFromParent(); this.nodes.delete(id); return; }
    const sig = signature(o, p);
    let node = existing;
    if (!node || node.userData.sig !== sig) {
      existing?.removeFromParent();
      node = this.build(o, p);
      node.userData.sig = sig;
      node.userData.id = id;
      this.nodes.set(id, node);
    }
    const parent = o.parent ? this.nodes.get(o.parent) : this.root;
    if (o.parent && !parent) { for (const c of [o.parent]) this.syncObject(c); }
    (o.parent ? this.nodes.get(o.parent) ?? this.root : this.root).add(node);
    applyTransform(node, o.transform.position, o.transform.rotation, o.transform.scale);
    node.visible = o.visible;
    const mat = this.material(o.material);
    node.traverse((c: any) => { if (c.isMesh && c.userData.usesMaterial) c.material = mat; });
    // children whose parent node was rebuilt must be re-attached
    for (const cid of p.order) if (p.objects[cid].parent === id && this.nodes.get(cid) && this.nodes.get(cid)!.parent !== node) node.add(this.nodes.get(cid)!);
  }

  private build(o: SceneObject, p: Project): THREE.Object3D {
    const g = new THREE.Group();
    g.name = o.name;
    const pickable = (m: THREE.Object3D) => { m.userData.pick = o.id; return m; };
    if (o.kind === "terrain") {
      const w = p.world, res = w.terrain.resolution, size = w.terrain.size;
      const geo = new THREE.PlaneGeometry(size, size, res - 1, res - 1);
      geo.rotateX(-Math.PI / 2);
      const hf = heightfield(w, res);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      const colors = new Float32Array(pos.count * 3);
      const mat = o.material ? p.materials[o.material] : null;
      const base = new THREE.Color(mat?.baseColor ?? "#56683a");
      const rockLayer = mat?.layers.find((l) => l.mask === "slope");
      const wetLayer = mat?.layers.find((l) => l.mask === "wetness");
      const rock = new THREE.Color(rockLayer?.color ?? "#7b7466"), wet = new THREE.Color(wetLayer?.color ?? "#3b3a2f");
      const c = new THREE.Color();
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), z = pos.getZ(i);
        const y = hf[i];
        pos.setY(i, y);
        const slope = slopeAt(w, x, z, size / res);
        const n = fbm(x / 9, z / 9, w.seed + 3, 3);
        c.copy(base).multiplyScalar(0.82 + 0.36 * n);
        if (rockLayer) c.lerp(rock, Math.min(1, Math.max(0, (slope - 22) / 14)) * rockLayer.amount);
        if (wetLayer) c.lerp(wet, Math.max(0, 1 - Math.max(0, y - w.water.level) / 1.2) * wetLayer.amount);
        colors.set([c.r, c.g, c.b], i * 3);
      }
      geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: mat?.roughness ?? 0.85, metalness: 0 }));
      m.receiveShadow = true;
      m.castShadow = true;
      m.userData.terrain = true;
      g.add(pickable(m));
    } else if (o.kind === "water") {
      const w = p.world;
      if (w.river.enabled) {
        const geo = new THREE.PlaneGeometry(w.terrain.size, w.terrain.size, 1, 1);
        geo.rotateX(-Math.PI / 2);
        geo.translate(0, w.water.level, 0);
        const m = new THREE.Mesh(geo, this.material(o.material));
        m.userData.usesMaterial = true;
        m.receiveShadow = true;
        g.add(pickable(m));
      }
    } else if (o.kind === "scatter" && o.scatter) {
      const inst = scatter(p.world, o.scatter);
      const parts = scatterParts(o.scatter.kind);
      for (const part of parts) {
        const im = new THREE.InstancedMesh(part.geo, part.material ? new THREE.MeshStandardMaterial({ color: part.material, roughness: 0.8 }) : this.material(o.material), Math.max(1, inst.length));
        im.userData.usesMaterial = !part.material;
        im.count = inst.length;
        const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
        inst.forEach((it, i) => {
          q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), it.yaw * DEG);
          sc.setScalar(it.scale);
          m4.compose(new THREE.Vector3(it.x, it.y - 0.05, it.z), q, sc);
          im.setMatrixAt(i, m4);
        });
        im.castShadow = true;
        im.receiveShadow = true;
        g.add(pickable(im));
      }
    } else if (o.kind === "mesh" && o.mesh) {
      const m = new THREE.Group();
      for (const part of meshParts(o, p)) {
        const mesh = new THREE.Mesh(part.geo, part.color ? new THREE.MeshStandardMaterial({ color: part.color, roughness: 0.9 }) : this.material(o.material));
        mesh.userData.usesMaterial = !part.color;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        m.add(pickable(mesh));
      }
      g.add(m);
    } else if (o.kind === "camera" && o.camera) {
      g.userData.cameraOrder = true;
      g.add(pickable(cameraGlyph(o)));
    } else if (o.kind === "light" && o.light) {
      const L = o.light;
      const light = L.type === "spot" ? new THREE.SpotLight(0xffffff, 1, 60, L.cone * DEG * 0.5, 0.4) : new THREE.PointLight(0xffffff, 1, 80);
      light.color.set(kelvin(L.temperature));
      light.intensity = L.power / 40;
      light.castShadow = false;
      const bulb = new THREE.Mesh(new THREE.OctahedronGeometry(0.25), new THREE.MeshBasicMaterial({ color: ROLE_LIGHT, wireframe: true }));
      g.add(light, pickable(bulb));
    } else {
      const ax = new THREE.AxesHelper(0.8);
      g.add(ax);
      const hit = new THREE.Mesh(new THREE.SphereGeometry(0.35), new THREE.MeshBasicMaterial({ visible: false }));
      g.add(pickable(hit));
    }
    return g;
  }

  updateLight(): void {
    const p = this.store.project;
    const s = sunState(p.light);
    const d = s.direction;
    this.sun.position.set(d[0] * 250, d[1] * 250, d[2] * 250);
    this.sun.target.position.set(0, 0, 0);
    this.sun.color.set(s.color);
    const directLux = Math.max(0, s.illuminance * 0.85);
    this.sun.intensity = s.elevation > -1 ? (directLux / 25000) * p.light.sunIntensity : 0;
    this.sun.castShadow = p.light.shadows && s.elevation > 0;
    const sky = skyColors(s.elevation);
    this.hemi.color.set(sky.zenith);
    this.hemi.groundColor.set("#4a4636");
    this.hemi.intensity = (Math.max(30, s.illuminance * 0.15) / 25000) * 3 * p.light.skyIntensity;
    const key = `${sky.zenith}${sky.horizon}`;
    if (key !== this.skyKey) {
      this.skyKey = key;
      this.scene.background = gradientTexture(sky.zenith, sky.horizon);
    }
    this.scene.fog = new THREE.FogExp2(new THREE.Color(sky.horizon).getHex(), 0.0006 + 0.006 * p.world.weather.fog);
    // exposure: auto = incident meter on scene illuminance; lights are scaled so EV 13.29 ≙ 1.0
    const ev = this.currentEV();
    this.renderer.toneMappingExposure = Math.pow(2, 13.29 - ev + p.composite.exposure);
    this.dirty = true;
  }

  /** Exposure value currently used by the viewport. */
  currentEV(): number {
    const p = this.store.project;
    // auto exposure is floored at EV 7 so night stays night instead of being metered to grey
    return p.light.autoExposure ? Math.max(7, meteredEV100(Math.max(1, sunState(p.light).illuminance))) : p.light.exposure;
  }

  // ---------------------------------------------------------------- selection + gizmo

  updateGizmo(): void {
    const s = this.store.session, p = this.store.project;
    const id = s.selection[s.selection.length - 1];
    const o = id ? p.objects[id] : null;
    const node = id ? this.nodes.get(id) : null;
    const can = o && node && !o.locked && o.kind !== "terrain" && o.kind !== "water" && s.tool !== "select" && s.lookThrough !== id;
    if (can) {
      if (this.gizmo.object !== node) this.gizmo.attach(node!);
      this.gizmo.setMode(s.tool === "rotate" ? "rotate" : s.tool === "scale" ? "scale" : "translate");
    } else if (this.gizmo.object) this.gizmo.detach();
    // highlight
    for (const [nid, n] of this.nodes) {
      const isSel = s.selection.includes(nid);
      n.traverse((c: any) => { if (c.userData.cameraLines) c.material.color.setHex(isSel ? ACCENT : ROLE_CAMERA); });
    }
    if (o && node && o.kind !== "terrain" && o.kind !== "camera") {
      const box = new THREE.Box3().setFromObject(node);
      if (!box.isEmpty() && o.kind !== "scatter") { this.selectionBox.box.copy(box); this.selectionBox.visible = true; } else this.selectionBox.visible = false;
    } else this.selectionBox.visible = false;
    this.drawPaths();
    this.dirty = true;
  }

  private gizmoChanged(): void {
    const node = this.gizmo.object;
    if (!node) return;
    const id = node.userData.id as Id;
    const r = node.rotation;
    const snap = (v: number) => Math.round(v * 1e4) / 1e4;
    this.store.dispatch("object.transform", {
      id,
      transform: {
        position: node.position.toArray().map(snap) as Vec3,
        rotation: [r.x / DEG, r.y / DEG, r.z / DEG].map(snap) as Vec3,
        scale: node.scale.toArray().map(snap) as Vec3,
      },
    }, { merge: id });
  }

  setSnapping(on: boolean): void {
    this.gizmo.setTranslationSnap(on ? 0.5 : null);
    this.gizmo.setRotationSnap(on ? 15 * DEG : null);
    this.gizmo.setScaleSnap(on ? 0.1 : null);
  }

  private bindPointer(): void {
    const el = this.renderer.domElement;
    el.addEventListener("pointerdown", (e) => {
      this.down = { x: e.clientX, y: e.clientY, gizmo: !!(this.gizmo as any).axis };
      if (this.store.session.lookThrough && this.store.session.lookThrough !== PROGRAM && !(this.gizmo as any).axis) {
        this.pilot = { button: e.button, x: e.clientX, y: e.clientY };
        el.setPointerCapture(e.pointerId);
        this.store.beginInteraction("pilot");
      }
    });
    el.addEventListener("pointermove", (e) => {
      if (!this.pilot) return;
      const dx = e.clientX - this.pilot.x, dy = e.clientY - this.pilot.y;
      this.pilot.x = e.clientX; this.pilot.y = e.clientY;
      this.pilotMove(this.pilot.button, dx, dy, 0);
    });
    el.addEventListener("pointerup", (e) => {
      if (this.pilot) { this.pilot = null; this.store.endInteraction(); }
      if (this.down && !this.down.gizmo && Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) < 4 && e.button === 0 && !this.gizmo.dragging) this.pick(e);
      this.down = null;
    });
    el.addEventListener("wheel", (e) => {
      if (this.store.session.lookThrough && this.store.session.lookThrough !== PROGRAM) {
        e.preventDefault();
        this.store.beginInteraction("pilot-wheel");
        this.pilotMove(-1, 0, 0, e.deltaY);
        this.store.endInteraction();
      }
    }, { passive: false });
    el.addEventListener("dragover", (e) => { e.preventDefault(); });
    el.addEventListener("drop", (e) => {
      e.preventDefault();
      const data = e.dataTransfer?.getData("application/x-eb-asset");
      if (!data) return;
      const hit = this.groundAt(e.clientX, e.clientY);
      this.host.dispatchEvent(new CustomEvent("eb-drop", { detail: { asset: JSON.parse(data), position: hit } }));
    });
  }

  /** Pilot the looked-through camera: left = look, right = truck/pedestal, wheel = dolly. */
  private pilotMove(button: number, dx: number, dy: number, wheel: number): void {
    const id = this.store.session.lookThrough!;
    const o = this.store.project.objects[id];
    if (!o) return;
    const t = structuredClone(o.transform);
    if (button === 0) {
      t.rotation[1] -= dx * 0.15;
      t.rotation[0] = Math.max(-89, Math.min(89, t.rotation[0] - dy * 0.15));
    } else if (button === 2 || button === 1) {
      const f = forward([0, t.rotation[1], 0]);
      const right: Vec3 = [-f[2], 0, f[0]];
      t.position = [t.position[0] - right[0] * dx * 0.03, t.position[1] + dy * 0.03, t.position[2] - right[2] * dx * 0.03];
    } else if (wheel) {
      const f = forward(t.rotation);
      const d = -wheel * 0.01;
      t.position = [t.position[0] + f[0] * d, t.position[1] + f[1] * d, t.position[2] + f[2] * d];
    }
    try { this.store.dispatch("object.transform", { id, transform: t }, { merge: id }); } catch { /* locked */ }
  }

  private ndc(x: number, y: number): THREE.Vector2 {
    const r = this.renderer.domElement.getBoundingClientRect();
    return new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  }

  pick(e: { clientX: number; clientY: number; shiftKey?: boolean; metaKey?: boolean }): Id | null {
    this.raycaster.setFromCamera(this.ndc(e.clientX, e.clientY), this.camera);
    const hits = this.raycaster.intersectObjects(this.root.children, true).filter((h) => h.object.userData.pick && visibleChain(h.object));
    // prefer non-terrain hits within a small depth margin of the nearest hit
    let hit = hits[0];
    if (hit && hit.object.userData.terrain) {
      const alt = hits.find((h) => !h.object.userData.terrain && h.distance < hit.distance + 2);
      if (alt) hit = alt;
    }
    const id = hit ? (hit.object.userData.pick as Id) : null;
    const mode = e.shiftKey || e.metaKey ? "toggle" : "replace";
    if (id) this.store.select([id], mode);
    else if (mode === "replace") this.store.select([]);
    return id;
  }

  groundAt(x: number, y: number): Vec3 {
    this.raycaster.setFromCamera(this.ndc(x, y), this.camera);
    const terrain: THREE.Object3D[] = [];
    this.root.traverse((c) => { if (c.userData.terrain) terrain.push(c); });
    const hit = this.raycaster.intersectObjects(terrain, false)[0];
    if (hit) return [hit.point.x, hit.point.y, hit.point.z];
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const pt = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(plane, pt) ? [pt.x, pt.y, pt.z] : [0, 0, 0];
  }

  frameSelection(): void {
    const id = this.store.selected;
    const node = id ? this.nodes.get(id) : null;
    const box = new THREE.Box3();
    if (node) box.setFromObject(node); else box.setFromObject(this.root);
    if (box.isEmpty()) return;
    const c = box.getCenter(new THREE.Vector3()), r = Math.max(2, box.getSize(new THREE.Vector3()).length() * 0.6);
    const dir = this.camera.position.clone().sub(this.orbit.target).normalize();
    this.orbit.target.copy(c);
    this.camera.position.copy(c.clone().add(dir.multiplyScalar(r / Math.tan((this.camera.fov * DEG) / 2))));
    this.dirty = true;
  }

  /** Align the free view to a camera, or a camera to the free view. */
  freeViewTransform(): { position: Vec3; rotation: Vec3 } {
    const e = new THREE.Euler().setFromQuaternion(this.camera.quaternion, "YXZ");
    return { position: this.camera.position.toArray() as Vec3, rotation: [e.x / DEG, e.y / DEG, 0] };
  }

  private drawPaths(): void {
    this.overlayGroup.clear();
    const p = this.store.project;
    const sel = new Set(this.store.session.selection);
    for (const shot of p.cinema.shots) {
      if (!p.objects[shot.camera]) continue;
      const pts = cameraPath(p, shot, 40).map((v) => new THREE.Vector3(...v));
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const col = sel.has(shot.camera) ? ACCENT : new THREE.Color(shot.color).getHex();
      const line = new THREE.Line(geo, new THREE.LineDashedMaterial({ color: col, dashSize: 0.6, gapSize: 0.35, transparent: true, opacity: sel.has(shot.camera) ? 1 : 0.6 }));
      line.computeLineDistances();
      this.overlayGroup.add(line);
      for (const end of [pts[0], pts[pts.length - 1]]) {
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), new THREE.MeshBasicMaterial({ color: col }));
        dot.position.copy(end);
        this.overlayGroup.add(dot);
      }
    }
  }

  // ---------------------------------------------------------------- frame loop

  resize(): void {
    const r = this.host.getBoundingClientRect();
    const w = Math.max(1, Math.floor(r.width)), hgt = Math.max(1, Math.floor(r.height));
    const q = this.store.project.render.viewportQuality;
    const mode = this.store.project.render.viewportMode;
    const dpr = Math.min(window.devicePixelRatio || 1, mode === "realtime" ? 1.25 : 2);
    this.renderer.setPixelRatio(dpr * q);
    this.renderer.setSize(w, hgt, false);
    this.renderer.domElement.style.width = `${w}px`;
    this.renderer.domElement.style.height = `${hgt}px`;
    this.camera.aspect = w / hgt;
    this.camera.updateProjectionMatrix();
    this.dirty = true;
    this.host.dispatchEvent(new CustomEvent("eb-resize"));
  }

  /** Apply animation at the current frame to nodes and the viewing camera. */
  private evaluate(): void {
    const p = this.store.project, s = this.store.session;
    const frame = s.frame;
    const animated = new Set(p.animation.tracks.map((t) => t.target));
    for (const id of animated) {
      const node = this.nodes.get(id);
      if (!node || (this.gizmo.dragging && this.gizmo.object === node)) continue;
      const o = evaluateObject(p, id, frame);
      applyTransform(node, o.transform.position, o.transform.rotation, o.transform.scale);
    }
    // shot rigs move camera glyphs during playback
    for (const shot of p.cinema.shots) {
      const node = this.nodes.get(shot.camera);
      if (!node || frame < shot.start || frame > shot.end || (this.gizmo.dragging && this.gizmo.object === node)) continue;
      const v = cameraAt(p, frame, shot.camera);
      if (v) applyTransform(node, v.transform.position, v.transform.rotation, v.transform.scale);
    }
    const look = s.lookThrough;
    if (look) {
      const v = look === PROGRAM ? cameraAt(p, frame) : cameraAt(p, frame, look);
      if (v) {
        this.camera.position.set(...v.transform.position);
        this.camera.rotation.set(v.transform.rotation[0] * DEG, v.transform.rotation[1] * DEG, v.transform.rotation[2] * DEG, "YXZ");
        const gate = this.gate();
        const vfov = verticalFov(v.lens, gate.aspect);
        // the film gate is fitted inside the viewport; widen the vertical FOV if the gate is narrower than the viewport height
        const scale = gate.h / Math.max(1, this.host.clientHeight);
        this.camera.fov = 2 * Math.atan(Math.tan((vfov * DEG) / 2) / scale) / DEG;
        this.camera.updateProjectionMatrix();
        for (const [id, n] of this.nodes) if (p.objects[id]?.kind === "camera") n.visible = id !== v.camera && p.objects[id].visible;
      }
    } else {
      for (const [id, n] of this.nodes) if (p.objects[id]?.kind === "camera") n.visible = p.objects[id].visible;
      if (this.camera.fov !== 40) { this.camera.fov = 40; this.camera.updateProjectionMatrix(); }
    }
  }

  /** Film gate rectangle (px) fitted in the viewport for the cinema aspect. */
  gate(): { x: number; y: number; w: number; h: number; aspect: number } {
    const W = this.host.clientWidth || 1, H = this.host.clientHeight || 1;
    const a = aspectOf(this.store.project.cinema.guides.aspect);
    let w = W, h = W / a;
    if (h > H) { h = H; w = H * a; }
    return { x: (W - w) / 2, y: (H - h) / 2, w, h, aspect: a };
  }

  private loop = (t: number) => {
    if (this.disposed) return;
    requestAnimationFrame(this.loop);
    const dt = t - this.lastTime;
    this.lastTime = t;
    const s = this.store.session;
    if (s.playing) this.dirty = true;
    if (this.orbit.enabled) this.orbit.update();
    const mode = this.store.project.render.viewportMode;
    if (mode === "path" && !s.playing && this.samples < 256) { this.samples += 1; this.dirty = true; }
    for (const f of this.onFrame) f();
    if (!this.dirty) return;
    this.dirty = false;
    this.evaluate();
    this.renderer.shadowMap.type = mode === "realtime" ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.render(this.scene, this.camera);
    const info = this.renderer.info.render;
    this.stats.calls = info.calls;
    this.stats.triangles = info.triangles;
    this.stats.frameMs = dt;
    this.stats.fps = dt > 0 ? 1000 / dt : 0;
    this.stats.history.push(dt);
    if (this.stats.history.length > 120) this.stats.history.shift();
  };

  /** Render a camera's view into a 2D canvas (Cinema camera monitors). The view is drawn into
   * the bottom-left corner of the main drawing buffer with the same tone mapping and colour
   * space as the viewport, copied, and the full frame is redrawn on the next tick. */
  thumbnailTo(camId: Id, target: CanvasRenderingContext2D, w = 192, h = 108): boolean {
    const p = this.store.project;
    const v = cameraAt(p, this.store.session.frame, camId);
    if (!v) return false;
    const r = this.renderer;
    const pr = r.getPixelRatio();
    const canvas = r.domElement;
    if (canvas.width < w || canvas.height < h) return false;
    const cam = new THREE.PerspectiveCamera(verticalFov(v.lens), w / h, 0.1, 4000);
    cam.position.set(...v.transform.position);
    cam.rotation.set(v.transform.rotation[0] * DEG, v.transform.rotation[1] * DEG, v.transform.rotation[2] * DEG, "YXZ");
    const hidden: THREE.Object3D[] = [];
    for (const [id, n] of this.nodes) if (p.objects[id]?.kind === "camera" && n.visible) { n.visible = false; hidden.push(n); }
    const helper = this.gizmo.getHelper();
    const helperVisible = helper.visible, selVis = this.selectionBox.visible;
    helper.visible = false; this.overlayGroup.visible = false; this.selectionBox.visible = false;
    r.setScissorTest(true);
    r.setViewport(0, 0, w / pr, h / pr);
    r.setScissor(0, 0, w / pr, h / pr);
    r.render(this.scene, cam);
    target.drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, w, h);
    r.setScissorTest(false);
    const size = r.getSize(new THREE.Vector2());
    r.setViewport(0, 0, size.x, size.y);
    for (const n of hidden) n.visible = true;
    helper.visible = helperVisible; this.overlayGroup.visible = true; this.selectionBox.visible = selVis;
    this.dirty = true;
    return true;
  }
}

// ---------------------------------------------------------------- helpers

function visibleChain(o: THREE.Object3D): boolean {
  for (let c: THREE.Object3D | null = o; c; c = c.parent) if (!c.visible) return false;
  return true;
}

export function aspectOf(a: string): number {
  return a === "2.39:1" ? 2.39 : a === "1.85:1" ? 1.85 : a === "4:3" ? 4 / 3 : a === "1:1" ? 1 : 16 / 9;
}

function applyTransform(n: THREE.Object3D, p: Vec3 | number[], r: Vec3 | number[], s: Vec3 | number[]): void {
  n.position.set(p[0], p[1], p[2]);
  n.rotation.set(r[0] * DEG, r[1] * DEG, r[2] * DEG, n.userData.cameraOrder ? "YXZ" : "XYZ");
  n.scale.set(s[0], s[1], s[2]);
}

/** What forces a node rebuild (as opposed to a transform/material update). */
function signature(o: SceneObject, p: Project): string {
  const w = p.world;
  switch (o.kind) {
    case "terrain": return JSON.stringify([w.seed, w.terrain, w.river, w.water.level, o.material && p.materials[o.material]?.layers, o.material && p.materials[o.material]?.baseColor]);
    case "water": return JSON.stringify([w.terrain.size, w.water.level, w.river.enabled]);
    case "scatter": return JSON.stringify([o.scatter, w.seed, w.terrain, w.river, w.water.level]);
    case "mesh": return JSON.stringify([o.mesh, o.id]);
    case "camera": return JSON.stringify([o.camera?.focal, o.camera?.sensor]);
    case "light": return JSON.stringify(o.light);
    default: return o.kind;
  }
}

function gradientTexture(top: string, bottom: string): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = 2; c.height = 256;
  const g = c.getContext("2d");
  if (!g) return new THREE.Color(bottom) as unknown as THREE.Texture;
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, top);
  grd.addColorStop(0.62, bottom);
  grd.addColorStop(1, bottom);
  g.fillStyle = grd;
  g.fillRect(0, 0, 2, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function kelvin(k: number): THREE.Color {
  const t = Math.max(1000, Math.min(40000, k)) / 100;
  const r = t <= 66 ? 255 : 329.698727446 * (t - 60) ** -0.1332047592;
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * (t - 60) ** -0.0755148492;
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  const c = (v: number) => Math.max(0, Math.min(255, v)) / 255;
  return new THREE.Color(c(r), c(g), c(b));
}

const geoCache = new Map<string, THREE.BufferGeometry>();
function cached(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  if (!geoCache.has(key)) geoCache.set(key, make());
  return geoCache.get(key)!;
}

function rockGeometry(seed: number, amount: number, detail = 2): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = fbm(v.x * 1.3 + seed, v.z * 1.3 - seed, seed, 3) - 0.5;
    v.multiplyScalar(1 + amount * n * 1.6);
    v.y *= v.y < 0 ? 0.45 : 0.8;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

function scatterParts(kind: string): { geo: THREE.BufferGeometry; material?: number }[] {
  if (kind === "trees") {
    return [
      { geo: cached("trunk", () => new THREE.CylinderGeometry(0.12, 0.22, 2.2, 6).translate(0, 1.1, 0)), material: 0x4a3a2a },
      { geo: cached("crown", () => {
        const a = new THREE.ConeGeometry(1.5, 3.2, 7).translate(0, 3.2, 0);
        const b = new THREE.ConeGeometry(1.15, 2.6, 7).translate(0, 4.6, 0);
        const c = new THREE.ConeGeometry(0.75, 2.0, 7).translate(0, 5.8, 0);
        return mergeGeos([a, b, c]);
      }) },
    ];
  }
  if (kind === "rocks") return [{ geo: cached("rock-s", () => rockGeometry(3, 0.45, 1)) }];
  return [
    { geo: cached("stem", () => new THREE.CylinderGeometry(0.02, 0.03, 0.7, 4).translate(0, 0.35, 0)) },
    { geo: cached("spike", () => new THREE.ConeGeometry(0.09, 0.42, 6).translate(0, 0.85, 0)), material: 0x7f63c9 },
  ];
}

function meshParts(o: SceneObject, _p: Project): { geo: THREE.BufferGeometry; color?: number }[] {
  const m = o.mesh!;
  const seg = Math.max(3, m.segments);
  const noise = m.modifiers.filter((x) => x.enabled && x.type === "noise").reduce((a, x) => a + x.amount, 0);
  switch (m.primitive) {
    case "sphere": return [{ geo: new THREE.SphereGeometry(0.5, seg, Math.max(2, seg / 2)) }];
    case "cylinder": return [{ geo: new THREE.CylinderGeometry(0.5, 0.5, 1, seg).translate(0, 0.5, 0) }];
    case "cone": return [{ geo: new THREE.ConeGeometry(0.5, 1, seg).translate(0, 0.5, 0) }];
    case "plane": return [{ geo: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2) }];
    case "torus": return [{ geo: new THREE.TorusGeometry(0.5, 0.18, Math.max(3, seg / 2), seg) }];
    case "rock": return [{ geo: rockGeometry(hashId(o.id), 0.25 + noise, Math.min(4, 1 + m.subdivision)) }];
    case "tree": return scatterParts("trees").map((x) => ({ geo: x.geo, color: x.material }));
    default: {
      const g = new THREE.BoxGeometry(1, 1, 1, Math.max(1, m.subdivision * 2), Math.max(1, m.subdivision * 2), Math.max(1, m.subdivision * 2)).translate(0, 0.5, 0);
      return [{ geo: g }];
    }
  }
}

const hashId = (id: string) => [...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7) % 1000;

function mergeGeos(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const parts = geos.map((g) => g.toNonIndexed());
  const total = parts.reduce((a, g) => a + g.attributes.position.count, 0);
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3);
  let off = 0;
  for (const g of parts) {
    pos.set(g.attributes.position.array as Float32Array, off * 3);
    nor.set(g.attributes.normal.array as Float32Array, off * 3);
    off += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  return out;
}

function cameraGlyph(o: SceneObject): THREE.Object3D {
  const lens = o.camera!;
  const g = new THREE.Group();
  g.userData.cameraOrder = true;
  const len = 1.6;
  const vf = verticalFov(lens) * DEG;
  const hh = Math.tan(vf / 2) * len, hw = hh * (16 / 9);
  const pts = [
    [0, 0, 0], [-hw, hh, -len], [0, 0, 0], [hw, hh, -len], [0, 0, 0], [hw, -hh, -len], [0, 0, 0], [-hw, -hh, -len],
    [-hw, hh, -len], [hw, hh, -len], [hw, hh, -len], [hw, -hh, -len], [hw, -hh, -len], [-hw, -hh, -len], [-hw, -hh, -len], [-hw, hh, -len],
    [-hw * 0.4, hh * 1.15, -len], [0, hh * 1.55, -len], [0, hh * 1.55, -len], [hw * 0.4, hh * 1.15, -len],
  ].map((p) => new THREE.Vector3(...(p as [number, number, number])));
  const lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: ROLE_CAMERA }));
  lines.userData.cameraLines = true;
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.7).translate(0, 0, 0.35), new THREE.MeshBasicMaterial({ color: 0x1b2a35 }));
  const hit = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, hh * 2, len).translate(0, 0, -len / 2), new THREE.MeshBasicMaterial({ visible: false }));
  for (const c of [lines, body, hit]) { c.userData.pick = o.id; g.add(c); }
  return g;
}
