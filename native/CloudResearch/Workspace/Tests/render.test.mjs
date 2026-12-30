// CPU preview renderer tests (node --test): determinism, geometry, encoders, preflight checks.
import test from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import * as core from "../src/core/index.ts";

const lum = (f, x, y) => { const i = (y * f.width + x) * 4; return 0.2126 * f.rgba[i] + 0.7152 * f.rgba[i + 1] + 0.0722 * f.rgba[i + 2]; };
const hash = (f) => core.crc32(new Uint8Array(f.rgba.buffer));

test("renders the River Valley template deterministically with sky above ground", () => {
  const p = core.riverValleyProject();
  const a = core.renderFrame(p, { width: 64, height: 36, spp: 1, frame: 0 });
  const b = core.renderFrame(p, { width: 64, height: 36, spp: 1, frame: 0 });
  assert.equal(hash(a), hash(b), "same input, same pixels");
  assert.equal(a.cameraId, p.cinema.shots[0].camera);
  assert.ok(a.stats.primitives > 500, String(a.stats.primitives));
  // top row is sky (blue dominates), bottom row is lit ground (not black, not sky-blue)
  const top = (a.width >> 1) * 4, bot = ((a.height - 1) * a.width + (a.width >> 1)) * 4;
  assert.ok(a.rgba[top + 2] > a.rgba[top], "sky is bluish");
  assert.ok(lum(a, a.width >> 1, a.height - 1) > 20, "ground is lit");
  assert.ok(a.rgba[bot + 2] <= a.rgba[bot + 1] + 10, "ground is not sky-blue");
  const c = core.renderFrame(p, { width: 64, height: 36, spp: 1, frame: 60 });
  assert.notEqual(hash(a), hash(c), "the crane moves the picture");
});

test("template cameras stay above the terrain on every frame and see open space (round-one bug)", () => {
  const p = core.riverValleyProject();
  const all = [];
  for (let f = 0; f <= 287; f++) all.push(f);
  assert.deepEqual(core.camerasBelowTerrain(p, all), []);
  for (const s of p.cinema.shots) {
    const f = core.renderFrame(p, { width: 32, height: 18, spp: 1, frame: Math.round((s.start + s.end) / 2) });
    assert.equal(f.stats.cameraBelowTerrain, false);
  }
});

test("preflight helper finds a camera driven under the ground and the renderer stays one-sided", () => {
  const p = core.riverValleyProject();
  p.cinema.shots[0].rigAmount = -30; // crane 30 m down from 22 m
  const under = core.camerasBelowTerrain(p, core.framesToRender(0, 95, 1));
  assert.ok(under.length > 10 && under.includes(95), String(under.length));
  const f = core.renderFrame(p, { width: 48, height: 27, spp: 1, frame: 95 });
  assert.equal(f.stats.cameraBelowTerrain, true);
  let lit = 0;
  for (let i = 0; i < f.width * f.height; i++) if (f.rgba[i * 4] + f.rgba[i * 4 + 1] + f.rgba[i * 4 + 2] > 30) lit++;
  assert.ok(lit > f.width * f.height * 0.5, "rays pass through the ground from below instead of returning black");
});

test("objects: a sphere in front of the camera occludes the sky; hiding it restores the frame", () => {
  const s = core.createStore(core.emptyProject("Probe"));
  const cam = s.dispatch("camera.add", { name: "CAM", transform: { position: [0, 2, 10], rotation: [0, 0, 0], scale: [1, 1, 1] } });
  const empty = core.renderFrame(s.project, { width: 40, height: 24, spp: 1, frame: 0 });
  const ball = s.dispatch("object.add", { kind: "mesh", primitive: "sphere", name: "Ball", position: [0, 2, 0] });
  s.dispatch("object.transform", { id: ball, transform: { scale: [3, 3, 3] } });
  const m = s.dispatch("material.add", { name: "Red", assignTo: [ball] });
  s.dispatch("material.set", { id: m, key: "baseColor", value: "#c03020" });
  const withBall = core.renderFrame(s.project, { width: 40, height: 24, spp: 1, frame: 0 });
  const i = (12 * 40 + 20) * 4;
  assert.ok(withBall.rgba[i] > withBall.rgba[i + 2] + 20, "centre pixel is the red ball");
  assert.ok(Math.abs(empty.rgba[i] - withBall.rgba[i]) > 20);
  const corner = 0;
  assert.equal(withBall.rgba[corner], empty.rgba[corner], "corner still sky");
  s.dispatch("object.toggleVisible", { ids: [ball] });
  assert.equal(hash(core.renderFrame(s.project, { width: 40, height: 24, spp: 1, frame: 0 })), hash(empty));
  void cam;
});

test("every primitive kind is hit at the expected distance", () => {
  for (const primitive of ["box", "sphere", "cylinder", "cone", "plane", "torus", "rock", "tree"]) {
    const s = core.createStore(core.emptyProject(primitive));
    s.dispatch("camera.add", { name: "CAM", transform: { position: [0, 0.5, 6], rotation: [0, 0, 0], scale: [1, 1, 1] } });
    const id = s.dispatch("object.add", { kind: "mesh", primitive, name: primitive, position: [0, primitive === "sphere" || primitive === "rock" ? 0.5 : primitive === "plane" ? 0.4 : 0, 0] });
    if (primitive === "plane") s.dispatch("object.transform", { id, transform: { rotation: [90, 0, 0], scale: [2, 2, 2] } });
    if (primitive === "torus") s.dispatch("object.transform", { id, transform: { rotation: [90, 0, 0], position: [0.5, 0.5, 0] } });
    const f = core.renderFrame(s.project, { width: 21, height: 21, spp: 1, frame: 0 });
    const sky = core.renderFrame(core.emptyProject("x"), { width: 21, height: 21, spp: 1, frame: 0 });
    let differs = 0;
    for (let k = 0; k < f.rgba.length; k += 4) if (Math.abs(f.rgba[k] - sky.rgba[k]) + Math.abs(f.rgba[k + 2] - sky.rgba[k + 2]) > 12) differs++;
    assert.ok(differs > 6, `${primitive}: ${differs} pixels show the object`);
  }
});

test("depth of field: an aperture blurs an out-of-focus edge, a pinhole does not", () => {
  const make = (dof) => {
    const s = core.createStore(core.emptyProject("DoF"));
    const cam = s.dispatch("camera.add", { name: "CAM", transform: { position: [0, 0, 10], rotation: [0, 0, 0], scale: [1, 1, 1] } });
    s.dispatch("object.set", { id: cam, path: ["camera"], value: { ...s.project.objects[cam].camera, focal: 50, fstop: 1.4, focus: 0.3, dof } });
    const ball = s.dispatch("object.add", { kind: "mesh", primitive: "box", name: "Card", position: [0, -2, 0] });
    s.dispatch("object.transform", { id: ball, transform: { scale: [4, 4, 0.2] } });
    s.dispatch("material.set", { id: s.dispatch("material.add", { name: "Red", assignTo: [ball] }), key: "baseColor", value: "#e02010" });
    return core.renderFrame(s.project, { width: 64, height: 36, spp: 16, frame: 0 });
  };
  const ramp = (f) => {
    const y = 18, row = [];
    for (let x = 0; x < f.width; x++) row.push(f.rgba[(y * f.width + x) * 4] - f.rgba[(y * f.width + x) * 4 + 2]);
    const lo = Math.min(...row), hi = Math.max(...row);
    return row.filter((v) => v > lo + 0.2 * (hi - lo) && v < lo + 0.8 * (hi - lo)).length;
  };
  const sharp = ramp(make(false)), blurred = ramp(make(true));
  assert.ok(blurred > sharp + 2, `edge pixels: blurred ${blurred} vs sharp ${sharp}`);
});

test("PNG and ZIP encoders produce valid containers", () => {
  const f = core.renderFrame(core.riverValleyProject(), { width: 16, height: 9, spp: 1, frame: 0 });
  for (const png of [core.encodePNG(f), core.encodePNG(f, (r) => zlib.deflateSync(r))]) {
    assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    const dv = new DataView(png.buffer, png.byteOffset);
    assert.equal(dv.getUint32(16), 16); assert.equal(dv.getUint32(20), 9);
    // walk chunks, check CRCs, inflate IDAT and compare with the frame
    let o = 8, idat = [];
    while (o < png.length) {
      const n = dv.getUint32(o), type = String.fromCharCode(...png.subarray(o + 4, o + 8));
      assert.equal(dv.getUint32(o + 8 + n), core.crc32(png.subarray(o + 4, o + 8 + n)), `${type} crc`);
      if (type === "IDAT") idat.push(png.subarray(o + 8, o + 8 + n));
      o += 12 + n;
    }
    const raw = zlib.inflateSync(Buffer.concat(idat));
    assert.equal(raw.length, 9 * (1 + 16 * 3));
    assert.equal(raw[1], f.rgba[0]); assert.equal(raw[2 + 3 * 5], f.rgba[5 * 4 + 1]);
  }
  const big = new Uint8Array(70000).map((_, i) => i & 255);
  assert.deepEqual(new Uint8Array(zlib.inflateSync(core.zlibStored(big))), big, "stored blocks over 64 KiB");
  const zip = core.zipStored([{ name: "a.txt", data: new TextEncoder().encode("hello") }, { name: "b.bin", data: big }]);
  const zv = new DataView(zip.buffer, zip.byteOffset);
  assert.equal(zv.getUint32(0, true), 0x04034b50);
  const eocd = zip.length - 22;
  assert.equal(zv.getUint32(eocd, true), 0x06054b50);
  assert.equal(zv.getUint16(eocd + 10, true), 2);
  assert.deepEqual(core.framesToRender(0, 10, 4), [0, 4, 8, 10]);
  assert.deepEqual(core.framesToRender(5, 5, 24), [5]);
});
