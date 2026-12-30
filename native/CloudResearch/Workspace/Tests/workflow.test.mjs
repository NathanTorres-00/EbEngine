// End-to-end creative workflow through commands only (what a script or agent would do), plus the
// native C interface draft compiling and the numeric-field math parser.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";
import * as core from "../src/core/index.ts";
import { evalMath } from "../src/ui/dom.ts";

const here = path.dirname(fileURLToPath(import.meta.url));

test("build, inspect, modify, direct and queue a River Valley shot from an empty project", () => {
  const s = core.createStore(core.emptyProject("From scratch"));
  // build
  s.dispatch("settings.set", { section: "world", path: ["river", "enabled"], value: true });
  const terrain = s.dispatch("object.add", { kind: "terrain", name: "Terrain" });
  const ground = s.dispatch("material.add", { name: "Ground", assignTo: [terrain] });
  s.dispatch("material.set", { id: ground, key: "baseColor", value: "#55683a" });
  s.dispatch("object.add", { kind: "water", name: "River" });
  const forest = s.dispatch("object.add", { kind: "scatter", name: "Forest" });
  s.dispatch("object.set", { id: forest, path: ["scatter", "count"], value: 90 });
  const placed = core.scatter(s.project.world, s.project.objects[forest].scatter);
  assert.ok(placed.length > 40, `placed ${placed.length}`);
  const rock = s.dispatch("object.add", { kind: "mesh", primitive: "rock", name: "Boulder", position: [4, core.heightAt(s.project.world, 4, 6), 6] });
  // inspect + modify
  s.dispatch("object.transform", { id: rock, transform: { scale: [2, 1.3, 1.6] } });
  s.dispatch("settings.set", { section: "light", path: ["timeOfDay"], value: 19.4 });
  assert.ok(core.sunState(s.project.light).elevation < 15, "golden hour sun is low");
  // direct
  const cam = s.dispatch("camera.add", { name: "CAM A", transform: { position: [0, 3, 24], rotation: [-5, 0, 0], scale: [1, 1, 1] } });
  s.dispatch("object.set", { id: cam, path: ["camera", "focal"], value: 50 });
  s.dispatch("object.set", { id: cam, path: ["camera", "focusTarget"], value: rock });
  const shot = s.dispatch("shot.add", { camera: cam, start: 0, length: 120, name: "Push in" });
  s.dispatch("shot.set", { id: shot, key: "rig", value: "dolly" });
  s.dispatch("shot.set", { id: shot, key: "rigAmount", value: 6 });
  s.dispatch("key.set", { target: cam, path: "camera.focus", frame: 0, value: 22 });
  s.dispatch("key.set", { target: cam, path: "camera.focus", frame: 119, value: 16 });
  const v = core.cameraAt(s.project, 119);
  assert.equal(v.camera, cam);
  assert.equal(v.lens.focus, 16);
  assert.ok(Math.abs(v.transform.position[2] - (24 - 6 * Math.cos((5 * Math.PI) / 180))) < 1e-6, "dolly forward along view");
  // render
  s.dispatch("settings.set", { section: "render", path: ["width"], value: 1920 });
  s.dispatch("settings.set", { section: "render", path: ["height"], value: 1080 });
  const job = s.dispatch("render.enqueue", { shot });
  const j = s.project.render.queue.find((x) => x.id === job);
  assert.equal(j.end - j.start + 1, 120);
  assert.ok(j.estimateSeconds > 0);
  // save and reopen
  const back = core.deserialize(core.serialize(s.project));
  assert.equal(back.cinema.shots[0].name, "Push in");
  assert.equal(back.objects[rock].transform.scale[0], 2);
  // undo the whole session (render queue is operational state and stays)
  while (s.canUndo) s.undo();
  assert.equal(s.project.order.length, 0);
  assert.equal(s.project.render.queue.length, 1);
});

test("Native/eb_core.h compiles as C99 and C++17", { skip: !hasCompiler() }, () => {
  const header = path.join(here, "../Native/eb_core.h");
  execFileSync("cc", ["-std=c99", "-Wall", "-Wextra", "-Werror", "-fsyntax-only", "-x", "c", header]);
  execFileSync("c++", ["-std=c++17", "-Wall", "-Werror", "-fsyntax-only", "-x", "c++", header]);
  assert.ok(fs.readFileSync(header, "utf8").includes("EB_API_VERSION_MAJOR"));
});

test("numeric fields accept arithmetic and reject anything else", () => {
  assert.equal(evalMath("2*3+1"), 7);
  assert.equal(evalMath(" (10 - 4) / 4 "), 1.5);
  assert.equal(evalMath("1,5"), 1.5);
  assert.equal(evalMath("2e3"), 2000);
  assert.equal(evalMath("alert(1)"), null);
  assert.equal(evalMath("1/0"), null);
  assert.equal(evalMath(""), null);
});

function hasCompiler() {
  try { execFileSync("cc", ["--version"]); execFileSync("c++", ["--version"]); return true; } catch { return false; }
}
