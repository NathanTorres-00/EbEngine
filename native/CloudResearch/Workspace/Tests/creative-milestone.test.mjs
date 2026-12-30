// The brief's first creative milestone, end to end in Node through the command system only:
// construct a project, inspect and modify objects, create and direct a camera shot, render real
// frames on the CPU, and write them to an output folder.  Frame times are measured on this
// machine's CPU (written to the manifest with that label); nothing here is an EB Engine timing.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import os from "node:os";
import { fileURLToPath } from "node:url";
import * as core from "../src/core/index.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(here, "..", "out", "milestone");
const diff = (a, b) => { let d = 0; for (let i = 0; i < a.rgba.length; i += 4) d += Math.abs(a.rgba[i] - b.rgba[i]) + Math.abs(a.rgba[i + 1] - b.rgba[i + 1]) + Math.abs(a.rgba[i + 2] - b.rgba[i + 2]); return d / (a.width * a.height); };

test("milestone: build, inspect, modify, direct a shot and render frames to disk", () => {
  const s = core.createStore(core.emptyProject("Milestone"));

  // 1. construct
  s.dispatch("settings.set", { section: "world", path: ["river", "enabled"], value: true });
  s.dispatch("settings.set", { section: "light", path: ["timeOfDay"], value: 13.5 });
  const terrain = s.dispatch("object.add", { kind: "terrain", name: "Terrain" });
  const groundMat = s.dispatch("material.add", { name: "Ground", assignTo: [terrain] });
  s.dispatch("material.set", { id: groundMat, key: "baseColor", value: "#56683a" });
  const river = s.dispatch("object.add", { kind: "water", name: "River" });
  s.dispatch("material.set", { id: s.dispatch("material.add", { name: "Water", assignTo: [river] }), key: "baseColor", value: "#2d5562" });
  const forest = s.dispatch("object.add", { kind: "scatter", name: "Forest" });
  s.dispatch("object.set", { id: forest, path: ["scatter", "count"], value: 80 });
  const w = s.project.world;
  const rockZ = 20, rockX = core.riverCenter(w, rockZ) + 7; // on the bank, clear of the water
  const rock = s.dispatch("object.add", { kind: "mesh", primitive: "rock", name: "Boulder", position: [rockX, core.heightAt(w, rockX, rockZ) - 0.2, rockZ] });
  const stone = s.dispatch("material.add", { name: "Stone", assignTo: [rock] });
  s.dispatch("material.set", { id: stone, key: "baseColor", value: "#9a8f80" });

  // 2. inspect
  const kinds = s.project.order.map((id) => s.project.objects[id].kind).sort();
  assert.deepEqual(kinds, ["mesh", "scatter", "terrain", "water"]);
  const placed = core.scatter(w, s.project.objects[forest].scatter);
  assert.ok(placed.length > 30, `forest placed ${placed.length}`);
  assert.ok(placed.every((t) => core.distanceToRiver(w, t.x, t.z) >= w.river.width / 2 + 3 - 1e-9), "trees keep clear of the river");
  assert.equal(s.project.objects[rock].material, stone);

  // 3. modify
  s.dispatch("object.transform", { id: rock, transform: { scale: [2.4, 1.6, 2.0] } });
  s.dispatch("object.set", { id: rock, path: ["mesh", "modifiers"], value: [{ id: "n1", type: "noise", enabled: true, amount: 0.3 }] });
  assert.deepEqual(s.project.objects[rock].transform.scale, [2.4, 1.6, 2.0]);

  // 4. create and direct a camera shot: low over the river, aimed at the boulder, dollying in
  const camZ = rockZ + 16, camX = core.riverCenter(w, camZ);
  const yaw = (Math.atan2(-(rockX - camX), camZ - rockZ) * 180) / Math.PI;
  const rockY = s.project.objects[rock].transform.position[1] + 0.8, camY = 3;
  const pitch = (Math.atan2(rockY - camY, Math.hypot(rockX - camX, rockZ - camZ)) * 180) / Math.PI;
  const cam = s.dispatch("camera.add", { name: "CAM A", transform: { position: [camX, camY, camZ], rotation: [pitch, yaw, 0], scale: [1, 1, 1] } });
  s.dispatch("object.set", { id: cam, path: ["camera", "focal"], value: 35 });
  s.dispatch("object.set", { id: cam, path: ["camera", "fstop"], value: 5.6 });
  s.dispatch("object.set", { id: cam, path: ["camera", "focusTarget"], value: rock });
  const shot = s.dispatch("shot.add", { camera: cam, start: 0, length: 48, name: "Push to the boulder" });
  s.dispatch("shot.set", { id: shot, key: "rig", value: "dolly" });
  s.dispatch("shot.set", { id: shot, key: "rigAmount", value: 8 });
  s.dispatch("key.set", { target: cam, path: "camera.focal", frame: 0, value: 35 });
  s.dispatch("key.set", { target: cam, path: "camera.focal", frame: 47, value: 50 });
  const v0 = core.cameraAt(s.project, 0), v1 = core.cameraAt(s.project, 47);
  assert.equal(v1.lens.focal, 50);
  const toRock = (v) => Math.hypot(v.transform.position[0] - rockX, v.transform.position[2] - rockZ);
  assert.ok(toRock(v1) < toRock(v0) - 6, "the dolly pushes toward the boulder");
  assert.deepEqual(core.camerasBelowTerrain(s.project, core.framesToRender(0, 47, 1)), []);

  // 5. render frames (real pixels, CPU) and write them out
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  const frames = core.framesToRender(0, 47, 23); // 0, 23, 46, 47
  const opts = { width: 96, height: 54, spp: 2 };
  const rendered = frames.map((frame) => core.renderFrame(s.project, { ...opts, frame }));
  const manifest = { label: "measured", note: "wall ms on this machine's CPU (prototype CPU renderer, not EB Engine)", cpu: os.cpus()[0]?.model, frames: [] };
  for (const f of rendered) {
    const name = `frame-${String(f.frame).padStart(4, "0")}.png`;
    fs.writeFileSync(path.join(outDir, name), core.encodePNG(f, (r) => zlib.deflateSync(r)));
    manifest.frames.push({ frame: f.frame, file: name, ms: Math.round(f.stats.ms * 10) / 10, camera: f.cameraId });
    assert.equal(f.cameraId, cam);
    assert.ok(f.stats.ms > 0);
  }
  fs.writeFileSync(path.join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2));
  for (const m of manifest.frames) {
    const png = fs.readFileSync(path.join(outDir, m.file));
    assert.equal(png.readUInt32BE(16), 96);
    assert.equal(png.readUInt32BE(20), 54);
  }
  // the shot moves: first and last frames differ clearly more than neighbouring frames 46/47
  // (which differ only by motion of one frame and per-frame sampling noise)
  assert.ok(diff(rendered[0], rendered[3]) > 2 * diff(rendered[2], rendered[3]), `${diff(rendered[0], rendered[3])} vs ${diff(rendered[2], rendered[3])}`);
  // the boulder is in the picture: hiding it changes the last frame, mostly near the centre
  s.dispatch("object.toggleVisible", { ids: [rock] });
  const noRock = core.renderFrame(s.project, { ...opts, frame: 47 });
  s.dispatch("object.toggleVisible", { ids: [rock] });
  let centre = 0, edge = 0;
  for (let y = 0; y < 54; y++) for (let x = 0; x < 96; x++) {
    const i = (y * 96 + x) * 4;
    const d = Math.abs(noRock.rgba[i] - rendered[3].rgba[i]) + Math.abs(noRock.rgba[i + 1] - rendered[3].rgba[i + 1]);
    if (x > 24 && x < 72 && y > 10 && y < 50) centre += d; else edge += d;
  }
  assert.ok(centre > 2000 && centre > edge, `rock visible: centre ${centre}, edge ${edge}`);

  // 6. the project round-trips and the render queue estimate is labelled
  const back = core.deserialize(core.serialize(s.project));
  assert.equal(back.cinema.shots[0].name, "Push to the boulder");
  const job = s.dispatch("render.enqueue", { shot });
  assert.match(s.project.render.queue.find((j) => j.id === job).estimateBasis, /^estimated: /);
});
