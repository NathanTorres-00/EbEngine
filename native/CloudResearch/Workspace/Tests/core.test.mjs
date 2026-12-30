// Project model and command system tests (node --test, no browser).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as core from "../src/core/index.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../..");
const valley = () => core.createStore(core.riverValleyProject());
const firstOf = (s, kind) => s.project.order.find((id) => s.project.objects[id].kind === kind);
const byName = (s, name) => s.project.order.find((id) => s.project.objects[id].name === name);

test("ops: set/splice invert restores the document exactly", () => {
  const doc = { a: { b: 1 }, list: [1, 2, 3] };
  const before = structuredClone(doc);
  const ops = [core.setOp(doc, ["a", "b"], 5), core.setOp(doc, ["a", "c"], [1]), core.spliceOp(doc, ["list"], 1, 1, [9, 9]), core.setOp(doc, ["a", "b"], undefined)];
  assert.deepEqual(doc, { a: { c: [1] }, list: [1, 9, 9, 3] });
  core.applyOps(doc, core.invertOps(ops));
  assert.deepEqual(doc, before);
  core.applyOps(doc, ops);
  assert.deepEqual(doc, { a: { c: [1] }, list: [1, 9, 9, 3] });
});

test("template validates and serializes round-trip", () => {
  const p = core.riverValleyProject();
  const text = core.serialize(p, new Date("2026-12-30T00:00:00Z"));
  const back = core.deserialize(text);
  assert.equal(back.meta.name, "River Valley");
  assert.equal(back.meta.modified, "2026-12-30T00:00:00.000Z");
  back.meta.modified = p.meta.modified;
  back.meta.app = p.meta.app;
  assert.deepEqual(back, p);
  assert.ok(Object.values(p.objects).some((o) => o.kind === "camera"));
  assert.equal(p.cinema.shots.length, 3);
});

test("dispatch, undo and redo of object.add / transform / delete", () => {
  const s = valley();
  const n = s.project.order.length;
  const id = s.dispatch("object.add", { kind: "mesh", primitive: "sphere", position: [1, 2, 3] });
  assert.equal(s.project.order.length, n + 1);
  assert.deepEqual(s.session.selection, [id]);
  s.dispatch("object.transform", { id, transform: { position: [4, 5, 6] } });
  assert.deepEqual(s.project.objects[id].transform.position, [4, 5, 6]);
  s.undo();
  assert.deepEqual(s.project.objects[id].transform.position, [1, 2, 3]);
  s.undo();
  assert.equal(s.project.objects[id], undefined);
  assert.deepEqual(s.session.selection, []);
  s.redo(); s.redo();
  assert.deepEqual(s.project.objects[id].transform.position, [4, 5, 6]);
  assert.equal(s.undoStack.at(-1).label, "Transform");
});

test("undo returns the whole project to its exact prior state, including nextId", () => {
  const s = valley();
  const snap = JSON.stringify(s.project);
  const cam = s.dispatch("camera.add", { name: "Test cam" });
  s.dispatch("shot.add", { camera: cam, length: 24 });
  s.dispatch("key.set", { target: cam, path: "camera.focal", frame: 300, value: 85 });
  s.dispatch("material.add", { name: "Glass", assignTo: [cam] });
  s.dispatch("object.delete", { ids: [cam] });
  while (s.canUndo) s.undo();
  assert.equal(JSON.stringify(s.project), snap);
});

test("drag interaction merges continuous transforms into one undo step", () => {
  const s = valley();
  const id = byName(s, "Boulder");
  const start = [...s.project.objects[id].transform.position];
  const depth = s.undoStack.length;
  s.beginInteraction("gizmo");
  for (let i = 1; i <= 10; i++) s.dispatch("object.transform", { id, transform: { position: [i, 0, 0] } }, { merge: id });
  s.endInteraction();
  assert.equal(s.undoStack.length, depth + 1);
  s.dispatch("object.transform", { id, transform: { position: [99, 0, 0] } }, { merge: id }); // outside interaction: new entry
  assert.equal(s.undoStack.length, depth + 2);
  s.undo(); s.undo();
  assert.deepEqual(s.project.objects[id].transform.position, start);
});

test("deleting a camera removes its shots and tracks; undo restores them", () => {
  const s = valley();
  const cam = s.project.cinema.shots[1].camera;
  s.dispatch("key.set", { target: cam, path: "camera.focus", frame: 100, value: 20 });
  const shots = s.project.cinema.shots.length, tracks = s.project.animation.tracks.length;
  s.dispatch("object.delete", { ids: [cam] });
  assert.equal(s.project.cinema.shots.length, shots - 1);
  assert.equal(s.project.animation.tracks.length, tracks - 1);
  core.validate(structuredClone(s.project));
  s.undo();
  assert.equal(s.project.cinema.shots.length, shots);
  assert.equal(s.project.cinema.shots[1].camera, cam);
});

test("deleting a group deletes descendants; reparent refuses cycles", () => {
  const s = valley();
  const hero = byName(s, "Hero Set"), boulder = byName(s, "Boulder");
  assert.throws(() => s.dispatch("object.reparent", { id: hero, parent: boulder }), /descendant/);
  s.dispatch("object.delete", { ids: [hero] });
  assert.equal(s.project.objects[boulder], undefined);
  s.undo();
  assert.ok(s.project.objects[boulder]);
});

test("a failing command rolls back its partial edits", () => {
  const s = valley();
  const snap = JSON.stringify(s.project);
  s.register({ id: "test.fail", label: "fail", category: "Test", run: (tx) => { tx.set(["meta", "name"], "x"); throw new Error("boom"); } });
  assert.throws(() => s.dispatch("test.fail"), /boom/);
  assert.equal(JSON.stringify(s.project), snap);
  assert.equal(s.undoStack.length, 0);
});

test("material edits are shared by every assigned object", () => {
  const s = valley();
  const stone = Object.values(s.project.materials).find((m) => m.name === "Wet Stone");
  const users = Object.values(s.project.objects).filter((o) => o.material === stone.id).map((o) => o.id);
  assert.ok(users.length >= 2);
  s.dispatch("material.set", { id: stone.id, key: "roughness", value: 0.1 });
  for (const u of users) assert.equal(s.project.materials[s.project.objects[u].material].roughness, 0.1);
});

test("settings.set validates the section and path; non-undoable queue commands stay out of history", () => {
  const s = valley();
  s.dispatch("settings.set", { section: "light", path: ["timeOfDay"], value: 18.25 });
  assert.equal(s.project.light.timeOfDay, 18.25);
  assert.throws(() => s.dispatch("settings.set", { section: "secrets", path: ["x"], value: 1 }));
  assert.throws(() => s.dispatch("settings.set", { section: "render", path: ["queue"], value: [] }));
  const depth = s.undoStack.length;
  const job = s.dispatch("render.enqueue", {});
  assert.equal(s.undoStack.length, depth);
  assert.equal(s.project.render.queue.length, 1);
  s.dispatch("render.job", { id: job, patch: { status: "done", progress: 1 } });
  assert.equal(s.project.render.queue.length, 0);
  assert.equal(s.project.render.history[0].id, job);
  assert.match(s.project.render.history[0].estimateBasis, /^estimated: /);
});

test("history jumpTo moves through entries", () => {
  const s = valley();
  const a = s.dispatch("object.add", { kind: "empty" });
  s.dispatch("object.rename", { id: a, name: "One" });
  s.dispatch("object.rename", { id: a, name: "Two" });
  const seqs = s.undoStack.map((e) => e.seq);
  s.jumpTo(seqs[1]);
  assert.equal(s.project.objects[a].name, "One");
  s.jumpTo(0);
  assert.equal(s.project.objects[a], undefined);
  s.jumpTo(seqs[2]);
  assert.equal(s.project.objects[a].name, "Two");
});

test("selection modes and pruning", () => {
  const s = valley();
  const [a, b] = s.project.order;
  s.select([a]); s.select([b], "add");
  assert.deepEqual(s.session.selection, [a, b]);
  s.select([a], "toggle");
  assert.deepEqual(s.session.selection, [b]);
  s.select(["nope"]);
  assert.deepEqual(s.session.selection, []);
});

test("validation reports broken references", () => {
  const p = core.riverValleyProject();
  const cam = p.cinema.shots[0].camera;
  p.objects[cam].parent = "obj999";
  p.cinema.shots[1].camera = firstOf({ project: p }, "terrain");
  assert.throws(() => core.validate(p), (e) => /parent obj999/.test(e.message) && /is not a camera/.test(e.message));
  assert.throws(() => core.deserialize("{nope"), /not JSON/);
  assert.throws(() => core.deserialize(JSON.stringify({ schema: "eb.project", version: 99 })), /newer/);
});

test("autosave writes after the debounce and can be recovered", () => {
  const s = valley();
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
  let pending = null;
  const a = core.autosave(s, storage, { delayMs: 10, now: () => new Date("2026-12-30T01:02:03Z"), timer: (fn) => (pending = fn), clear: () => (pending = null) });
  s.dispatch("project.rename", { name: "Autosaved" });
  assert.equal(mem.size, 0);
  pending();
  const rec = core.readAutosave(storage);
  assert.equal(rec.name, "Autosaved");
  assert.equal(rec.savedAt, "2026-12-30T01:02:03.000Z");
  assert.equal(core.validate(rec.project).meta.name, "Autosaved");
  a.stop();
});

test("lens math matches EB 2.0 conventions", () => {
  // 2.0: fov = (360/pi) * atan(sensor*9/32 / mm)
  const l = { sensor: 36, focal: 24 };
  assert.ok(Math.abs(core.verticalFov(l) - (360 / Math.PI) * Math.atan((36 * 9) / 32 / 24)) < 1e-12);
  assert.ok(Math.abs(core.focalFromVerticalFov(core.verticalFov(l), 36) - 24) < 1e-9);
  assert.ok(Math.abs(core.horizontalFov({ sensor: 36, focal: 18 }) - 90) < 1e-9);
  // 50 mm f/8 on full frame: hyperfocal ≈ 10.47 m (c = 0.03)
  assert.ok(Math.abs(core.hyperfocal({ sensor: 36, focal: 50, fstop: 8 }) - 10.4667) < 1e-3);
  const dof = core.depthOfField({ sensor: 36, focal: 50, fstop: 8, focus: 5 });
  assert.ok(dof.near > 3.3 && dof.near < 3.5 && dof.far > 9.3 && dof.far < 9.7, JSON.stringify(dof));
  assert.equal(core.depthOfField({ sensor: 36, focal: 24, fstop: 8, focus: 100 }).far, Infinity);
  assert.ok(Math.abs(core.cameraEV100(16, 1 / 100) - 14.64) < 0.01);
  assert.ok(Math.abs(core.exposureTime(180, 24) - 1 / 48) < 1e-12);
});

test("timecode formats and parses at 24 fps", () => {
  assert.equal(core.timecode(0, 24), "00:00:00:00");
  assert.equal(core.timecode(1439, 24), "00:00:59:23");
  assert.equal(core.timecode(86400 * 24, 24), "24:00:00:00");
  for (const f of [0, 23, 24, 1439, 98765]) assert.equal(core.parseTimecode(core.timecode(f, 24), 24), f);
  assert.throws(() => core.parseTimecode("00:00:00:24", 24));
});

test("sun position: equinox noon elevation = 90 - latitude, east in the morning", () => {
  const doy = 80; // ~21 March, declination ≈ 0
  const noon = core.sunAngles(doy, 12, 46);
  assert.ok(Math.abs(noon.elevation - (90 - 46 + core.declination(doy))) < 1e-6);
  assert.ok(Math.abs(noon.azimuth - 180) < 1e-6);
  const morning = core.sunAngles(doy, 8, 46);
  assert.ok(morning.azimuth > 60 && morning.azimuth < 140, String(morning.azimuth));
  const s = core.sunState({ ...core.riverValleyProject().light, timeOfDay: 12, dayOfYear: 172, latitude: 46 });
  assert.ok(s.illuminance > 60000 && s.illuminance < 130000, String(s.illuminance));
  assert.ok(core.meteredEV100(s.illuminance) > 14 && core.meteredEV100(s.illuminance) < 16);
  assert.equal(core.sunState({ ...core.riverValleyProject().light, timeOfDay: 0 }).elevation < 0, true);
});

test("render estimate: lupine slope, frames-weighted per-shot base, honest leave-one-shot-out error", () => {
  // per-sample slope is the historical lupine sweep, recomputed from the committed JSON
  const pts = {};
  for (const f of ["Film3-Lupine32.json", "Film3-Lupine32B.json", "Film3-Lupine44.json"])
    for (const r of JSON.parse(fs.readFileSync(path.join(repo, "native/Phase6731/Evidence", f), "utf8"))) pts[r.tag] = r;
  assert.deepEqual(Object.keys(pts).sort(), ["Film3", "Lupine32", "Lupine32B", "Lupine44"]);
  for (const q of core.LUPINE_SWEEP.points) assert.equal(q.gpuMs, pts[q.tag].gpu);
  // per-shot inputs are the committed A4 decomposition (perf-model-001), not retyped numbers
  const a4 = JSON.parse(fs.readFileSync(path.join(repo, "native/CloudResearch/Evidence/perf-model-001/model.json"), "utf8")).a4;
  a4.per_shot.forEach((s, i) => {
    assert.equal(core.A4.shots[i].gpuMs, s.gpu_ms_per_frame);
    assert.equal(core.A4.shots[i].seconds, s.seconds);
    assert.equal(core.A4.shots[i].wallMinusGpuMs, s.wall_minus_gpu_ms);
  });
  assert.equal(core.A4.cpuGpuGapMs, a4.cpu_gpu_gap_ms_per_frame);
  const m = core.estimateModel();
  assert.ok(Math.abs(m.perSampleMs - 20.667) < 0.01, String(m.perSampleMs));
  // base is frames-weighted (Flight 168 and Sunset 120 frames count less)
  const unweighted = m.shotBaseMs.reduce((a, s) => a + s.baseMs, 0) / 8;
  assert.ok(Math.abs(m.baseMs - unweighted) > 1, "weighting changes the base");
  // in-sample: reproduces A4 (by construction; not an accuracy claim)
  const e = core.estimateShots(core.A4.shots.map((s) => ({ frames: s.frames, spp: s.spp })), "hybrid", 3840, 2160);
  assert.ok(Math.abs(e.seconds - core.A4.wallSeconds) < 0.1, String(e.seconds));
  assert.ok(e.low < core.A4.wallSeconds && e.high > core.A4.spreadRuns[2], JSON.stringify([e.low, e.high]));
  assert.equal(e.label, "estimated");
  assert.match(e.basis, /measurements\.json/);
  assert.match(e.basis, /Film3-Lupine44/);
  // leave-one-shot-out: every shot predicted from the other seven; errors reported, not hidden
  const loo = core.looCheck();
  assert.equal(loo.rows.length, 8);
  assert.ok(loo.weightedMapePct > 5 && loo.weightedMapePct < 20, String(loo.weightedMapePct));
  assert.ok(loo.maxOverPct > 50, "Flight is badly over-predicted and the report says so");
  assert.ok(loo.legacy.weightedMapePct > 2 * loo.weightedMapePct, "round-one fit is worse out of sample");
  assert.ok(loo.legacy.rows.find((r) => r.name === "Lupine").errorPct < -100, "round-one fit without lupine predicts nonsense");
  assert.equal(e.looMapePct, loo.weightedMapePct);
  assert.ok(e.warnings.some((w) => /Scene content does not change this estimate/.test(w)));
  // only pixel-dependent work scales: 4x fewer pixels is not 4x faster, and fixed costs stay
  const q = core.estimateShots(core.A4.shots.map((s) => ({ frames: s.frames, spp: s.spp })), "hybrid", 1920, 1080);
  assert.ok(q.seconds > e.seconds / 4 && q.seconds < e.seconds, String(q.seconds));
  assert.ok(q.low < q.seconds && q.high > q.seconds);
  assert.ok(q.warnings.some((w) => /hypothesized/.test(w)));
  const tiny = core.estimateRender({ mode: "hybrid", width: 2, height: 2, frames: 1, spp: 1 });
  assert.ok(tiny.seconds > m.jobFixedSeconds, "setup and first-shot build do not shrink with pixels");
  // spp scaling uses the lupine slope
  const a = core.estimateRender({ mode: "hybrid", width: 3840, height: 2160, frames: 100, spp: 10 });
  const b = core.estimateRender({ mode: "hybrid", width: 3840, height: 2160, frames: 100, spp: 20 });
  assert.ok(Math.abs((b.seconds - a.seconds) - (100 * 10 * m.perSampleMs) / 1000) < 1e-6);
  const rt = core.estimateRender({ mode: "realtime", width: 1920, height: 1080, frames: 1440, spp: 1 });
  assert.equal(rt.label, "hypothesized");
  const p512 = core.estimateRender({ mode: "path", width: 3840, height: 2160, frames: 24, spp: 512 });
  assert.ok(p512.warnings.some((w) => /outside the historical range/.test(w)));
  assert.equal(core.formatDuration(833.85), "13m 54s");
});

test("terrain and scatter are deterministic and honour constraints", () => {
  const w = core.riverValleyProject().world;
  assert.equal(core.heightAt(w, 3, 7), core.heightAt(w, 3, 7));
  const hf = core.heightfield(w, 33);
  assert.equal(hf.length, 33 * 33);
  assert.ok(hf.every(Number.isFinite));
  const c = { kind: "rocks", count: 40, seed: 3, minScale: 0.5, maxScale: 1, slopeLimit: 35, riverClearance: 1 };
  const a = core.scatter(w, c), b = core.scatter(w, c);
  assert.deepEqual(a, b);
  for (const i of a) {
    assert.ok(core.distanceToRiver(w, i.x, i.z) >= w.river.width / 2 + c.riverClearance - 1e-9);
    assert.ok(core.slopeAt(w, i.x, i.z) <= c.slopeLimit + 1e-9);
  }
  // the river channel sits below the water level
  const z = 10, x = core.riverCenter(w, z);
  assert.ok(core.heightAt(w, x, z) < w.water.level);
});

test("dependency graph: editing terrain marks downstream caches stale", () => {
  const s = valley();
  for (const n of core.GRAPH) s.dispatch("sim.cache", { key: n.key, status: "valid", inputs: core.nodeHash(s.project, n.key) });
  assert.ok(core.report(s.project).every((r) => r.status === "valid"));
  s.dispatch("settings.set", { section: "world", path: ["terrain", "height"], value: 50 });
  const st = Object.fromEntries(core.report(s.project).map((r) => [r.key, r.status]));
  assert.deepEqual(st, { terrain: "stale", river: "stale", scatter: "stale", water: "stale", wind: "stale", probes: "stale" });
  s.undo();
  assert.ok(core.report(s.project).every((r) => r.status === "valid"));
  s.dispatch("settings.set", { section: "world", path: ["weather", "wind"], value: 0.9 });
  const st2 = Object.fromEntries(core.report(s.project).map((r) => [r.key, r.status]));
  assert.equal(st2.terrain, "valid");
  assert.equal(st2.wind, "stale");
  assert.equal(st2.water, "stale");
  assert.deepEqual(core.dependants("terrain").sort(), ["probes", "river", "scatter", "water", "wind"]);
});

test("animation: keys evaluate, camera rigs move cameras, cut track picks the shot camera", () => {
  const s = valley();
  const p = s.project;
  const [s0, s1, s2] = p.cinema.shots;
  assert.equal(core.shotAt(p, 0).id, s0.id);
  assert.equal(core.shotAt(p, 150).id, s1.id);
  const v0 = core.cameraAt(p, s0.start), v1 = core.cameraAt(p, s0.end);
  assert.equal(v0.camera, s0.camera);
  assert.ok(Math.abs(v1.transform.position[1] - v0.transform.position[1] - s0.rigAmount) < 1e-9, "crane moves by its amount");
  const d0 = core.cameraAt(p, s1.start), d1 = core.cameraAt(p, s1.end);
  const moved = Math.hypot(...d1.transform.position.map((v, i) => v - d0.transform.position[i]));
  assert.ok(Math.abs(moved - s1.rigAmount) < 1e-9, "dolly travels its amount");
  const o0 = core.cameraAt(p, s2.start), o1 = core.cameraAt(p, s2.end);
  assert.ok(Math.abs(o1.transform.rotation[1] - o0.transform.rotation[1] - s2.rigAmount) < 1e-9);
  s.dispatch("key.set", { target: s1.camera, path: "camera.focal", frame: 96, value: 35 });
  s.dispatch("key.set", { target: s1.camera, path: "camera.focal", frame: 191, value: 85 });
  const mid = core.cameraAt(s.project, 143.5).lens.focal;
  assert.ok(mid > 35 && mid < 85);
  assert.equal(core.cameraPath(s.project, s1, 8).length, 9);
  assert.equal(core.evaluateKeys([{ frame: 0, value: 1, interp: "step" }, { frame: 10, value: 2, interp: "linear" }], 5), 1);
});

test("shot.set refuses invalid ranges; ripple closes gaps", () => {
  const s = valley();
  const sh = s.project.cinema.shots[1];
  assert.throws(() => s.dispatch("shot.set", { id: sh.id, key: "end", value: sh.start - 1 }));
  s.dispatch("shot.set", { id: sh.id, key: "start", value: 120 });
  s.dispatch("shot.set", { id: sh.id, key: "end", value: 200 });
  s.dispatch("shot.ripple");
  const sorted = [...s.project.cinema.shots].sort((a, b) => a.start - b.start);
  for (let i = 1; i < sorted.length; i++) assert.equal(sorted[i].start, sorted[i - 1].end + 1);
});

test("EB 2.0 example projects import read-only into valid 3.0 projects", () => {
  for (const name of ["Orbit-Study", "River-Light", "Shutter-Study"]) {
    const file = path.join(repo, "examples", `${name}.ebproject`);
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, "utf8");
    const p = core.deserialize(text);
    assert.equal(p.schema, "eb.project");
    assert.match(p.meta.template, /^imported-eb2/);
    const src = JSON.parse(text);
    assert.equal(p.cinema.shots.length, src.film?.shots?.length ?? 0);
    assert.ok(Object.keys(p.objects).length >= src.scene.items.length);
    assert.equal(fs.readFileSync(file, "utf8"), text, "input untouched");
    core.validate(JSON.parse(core.serialize(p)));
  }
});

test("every palette command is registered with a label and category", () => {
  const s = valley();
  const ids = [...s.registry.keys()];
  assert.ok(ids.length >= 30, String(ids.length));
  for (const d of s.registry.values()) {
    assert.ok(d.category && d.label, d.id);
    assert.match(d.id, /^[a-z]+\.[a-zA-Z]+$/);
  }
});
