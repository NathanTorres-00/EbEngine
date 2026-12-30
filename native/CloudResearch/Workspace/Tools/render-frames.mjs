// Render low-resolution River Valley frames on the CPU with the Workspace preview renderer
// (src/core/cpu-render.ts) and write PNGs plus a manifest with per-frame wall times.
// Times are measured on this machine's CPU (label: measured, cloud CPU when run here); they are not
// EB Engine timings and not M1 Pro numbers.
//
// Usage (repo root):
//   node native/CloudResearch/Workspace/Tools/render-frames.mjs [--project file.ebproj.json]
//        [--shot <name|index>] [--frames a-b] [--step n] [--width 320] [--height 180] [--spp 4]
//        [--out native/CloudResearch/Workspace/out/frames] [--repeat n]
//        [--evidence lab-workspace-cpu-render-001]
// --evidence writes Evidence/<id>/result.json and a small contact-sheet preview (first, middle and
// last rendered frame of each shot) next to it.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as core from "../src/core/index.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
const width = Number(opt("width", 320)), height = Number(opt("height", 180)), spp = Number(opt("spp", 4));
const step = Number(opt("step", 24)), repeat = Math.max(1, Number(opt("repeat", 1)));
const outDir = path.resolve(opt("out", path.join(root, "Workspace/out/frames")));
const evidenceId = opt("evidence", null);

const project = opt("project", null) ? core.deserialize(fs.readFileSync(opt("project"), "utf8")) : core.riverValleyProject();
let shots = project.cinema.shots;
const want = opt("shot", null);
if (want !== null) shots = shots.filter((s, i) => s.name === want || String(i) === want || s.id === want);
let ranges = shots.map((s) => ({ name: s.name, start: s.start, end: s.end }));
if (!ranges.length) ranges = [{ name: "Range", start: project.animation.start, end: project.animation.end }];
const fr = opt("frames", null);
if (fr) { const [a, b] = fr.split("-").map(Number); ranges = ranges.map((r) => ({ ...r, start: Math.max(r.start, a), end: Math.min(r.end, b ?? a) })).filter((r) => r.start <= r.end); }

fs.mkdirSync(outDir, { recursive: true });
const records = [];
const sheet = [];
for (const r of ranges) {
  const list = core.framesToRender(r.start, r.end, step);
  for (const f of list) {
    const times = [];
    let img = null;
    for (let k = 0; k < repeat; k++) {
      img = core.renderFrame(project, { width, height, spp, frame: f });
      times.push(img.stats.ms);
    }
    const name = `frame-${String(f).padStart(4, "0")}.png`;
    const png = core.encodePNG(img, (raw) => zlib.deflateSync(raw, { level: 9 }));
    fs.writeFileSync(path.join(outDir, name), png);
    const sorted = [...times].sort((a, b) => a - b);
    records.push({ frame: f, shot: r.name, camera: img.cameraId, file: name, ms_median: sorted[Math.floor(sorted.length / 2)], ms_min: sorted[0], ms_max: sorted[sorted.length - 1], runs: times.length, primitives: img.stats.primitives });
    if (f === list[0] || f === list[Math.floor(list.length / 2)] || f === list[list.length - 1]) sheet.push(img);
    console.log(`${r.name} frame ${f}: ${sorted[Math.floor(sorted.length / 2)].toFixed(1)} ms (${times.length} run${times.length > 1 ? "s" : ""}) -> ${name}`);
  }
}
const cpu = os.cpus()[0]?.model ?? "unknown";
const manifest = {
  kind: "eb.cpu-preview-frames", label: "measured", timing: "wall ms on this machine's CPU, scene build + trace, single thread",
  renderer: "Workspace/src/core/cpu-render.ts (prototype CPU ray tracer, not EB Engine)",
  width, height, spp, step, hardware: { cpu, cores: os.cpus().length, os: `${os.type()} ${os.release()}` }, frames: records,
};
fs.writeFileSync(path.join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(`wrote ${records.length} frames to ${path.relative(process.cwd(), outDir) || "."}`);

if (evidenceId) {
  const dir = path.join(root, "Evidence", evidenceId);
  fs.mkdirSync(dir, { recursive: true });
  // contact sheet: up to 9 frames, 3 per row, at half size
  const tw = Math.floor(width / 2), th = Math.floor(height / 2), cols = 3, rows = Math.ceil(Math.min(sheet.length, 9) / cols);
  const cs = { width: tw * cols, height: th * rows, rgba: new Uint8ClampedArray(tw * cols * th * rows * 4) };
  sheet.slice(0, 9).forEach((img, i) => {
    const ox = (i % cols) * tw, oy = Math.floor(i / cols) * th;
    for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
      for (let c = 0; c < 4; c++) {
        let s = 0;
        for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) s += img.rgba[((2 * y + dy) * width + 2 * x + dx) * 4 + c];
        cs.rgba[((oy + y) * cs.width + ox + x) * 4 + c] = s / 4;
      }
    }
  });
  fs.writeFileSync(path.join(dir, "contact-sheet.png"), core.encodePNG(cs, (raw) => zlib.deflateSync(raw, { level: 9 })));
  const all = records.flatMap((r) => [r.ms_median]).sort((a, b) => a - b);
  let rev = "unknown";
  try { rev = execSync("git rev-parse HEAD", { cwd: root }).toString().trim(); } catch { /* none */ }
  const pin = process.env.EB_PIN ?? "";
  const rec = {
    id: evidenceId,
    title: `Workspace CPU preview renderer: River Valley frames at ${width}x${height}, ${spp} spp`,
    owner: "lab", date: new Date().toISOString().slice(0, 10), label: "measured",
    summary: `${records.length} frames of the River Valley template rendered on the cloud CPU by the Workspace prototype ray tracer; median ${all[Math.floor(all.length / 2)].toFixed(0)} ms per frame (min ${all[0].toFixed(0)}, max ${all[all.length - 1].toFixed(0)}).`,
    hardware: { cpu, cores: os.cpus().length, os: `Linux ${os.release()}`, gpu: null },
    revision: rev,
    command: `${pin ? pin + " " : ""}node native/CloudResearch/Workspace/Tools/render-frames.mjs ${argv.join(" ")}`,
    metrics: {
      width, height, spp, frames: records.length, repeat_per_frame: repeat,
      frame_ms_median: Math.round(all[Math.floor(all.length / 2)] * 10) / 10, frame_ms_min: Math.round(all[0] * 10) / 10, frame_ms_max: Math.round(all[all.length - 1] * 10) / 10,
      primitives: records[0]?.primitives ?? 0,
      per_frame: records.map((r) => ({ frame: r.frame, shot: r.shot, ms_median: Math.round(r.ms_median * 10) / 10, ms_min: Math.round(r.ms_min * 10) / 10, ms_max: Math.round(r.ms_max * 10) / 10 })),
    },
    baseline: null,
    images: ["contact-sheet.png"],
    notes: "Prototype CPU ray tracer in TypeScript (single thread, Node); it is not EB Engine Hybrid/Path and its times say nothing about M1 Pro GPU cost. Lighting: sun + one sky-visibility sample + one water reflection per sample; no GI bounce. Full-size frames went to Workspace/out/ (ignored); the contact sheet is a half-size preview of the first, middle and last rendered frame of each shot. Other agents share the 4 cores, so pin with taskset and expect a few percent of noise.",
  };
  fs.writeFileSync(path.join(dir, "result.json"), JSON.stringify(rec, null, 2) + "\n");
  console.log(`wrote Evidence/${evidenceId}/result.json`);
}
