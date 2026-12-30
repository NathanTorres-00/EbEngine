// Writes Evidence/lab-estimate-loso-001/result.json: the Render workspace estimate model and its
// leave-one-shot-out check, next to the round-one fit.  Label: estimated (arithmetic on historical
// M1 Pro records; nothing is timed here).  Usage (repo root):
//   node native/CloudResearch/Workspace/Tools/estimate-evidence.mjs [--check]
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as est from "../src/core/estimate.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const out = path.join(root, "Evidence/lab-estimate-loso-001/result.json");
let rev = "unknown";
try { rev = execSync("git rev-parse HEAD", { cwd: root }).toString().trim(); } catch { /* no git */ }

const m = est.estimateModel(), loo = est.looCheck(), lup = est.lupineSlope();
const r = (x, d = 3) => Math.round(x * 10 ** d) / 10 ** d;
const a4 = est.estimateShots(est.A4.shots.map((s) => ({ frames: s.frames, spp: s.spp })), "hybrid", 3840, 2160);
const hd = est.estimateShots(est.A4.shots.map((s) => ({ frames: s.frames, spp: s.spp })), "hybrid", 1920, 1080);
const rec = {
  id: "lab-estimate-loso-001",
  title: "Render workspace estimate: per-shot model with lupine per-sample slope, leave-one-shot-out check",
  owner: "lab",
  date: "2026-12-30",
  label: "estimated",
  summary: `Per-shot model (${r(m.baseMs, 1)} ms base + ${r(lup.perSampleMs, 2)} ms/spp, frames-weighted) predicts each held-out A4 shot with ${r(loo.weightedMapePct, 1)}% frames-weighted error (worst ${r(loo.maxUnderPct, 1)}% / +${r(loo.maxOverPct, 1)}%); the round-one fit scored ${r(loo.legacy.weightedMapePct, 1)}% (worst ${r(loo.legacy.maxAbsPct, 0)}%).`,
  hardware: { cpu: "Apple M1 Pro", cores: null, os: "macOS", gpu: "Apple M1 Pro (integrated)" },
  revision: rev,
  command: "node native/CloudResearch/Workspace/Tools/estimate-evidence.mjs",
  metrics: {
    per_sample_ms: r(lup.perSampleMs), lupine_intercept_ms: r(lup.interceptMs), lupine_repeat_spread_pct: r(lup.repeatSpreadPct, 2),
    base_ms: r(m.baseMs), cpu_gpu_gap_ms: r(m.cpuGpuGapMs), shot_transition_s: r(m.shotTransitionSeconds), job_fixed_s: r(m.jobFixedSeconds),
    first_shot_build_s: r(m.firstShotBuildSeconds),
    loo_weighted_mape_pct: r(loo.weightedMapePct, 2), loo_max_over_pct: r(loo.maxOverPct, 2), loo_max_under_pct: r(loo.maxUnderPct, 2),
    legacy_loo_weighted_mape_pct: r(loo.legacy.weightedMapePct, 2), legacy_loo_max_abs_pct: r(loo.legacy.maxAbsPct, 2),
    a4_in_sample_s: r(a4.seconds, 2), a4_range_low_s: r(a4.low, 1), a4_range_high_s: r(a4.high, 1),
    a4_at_1080p_s: r(hd.seconds, 1), a4_at_1080p_low_s: r(hd.low, 1), a4_at_1080p_high_s: r(hd.high, 1),
    loo: loo.rows.map((x) => ({ shot: x.name, frames: x.frames, spp: x.spp, actual_s: r(x.actualSeconds, 2), predicted_s: r(x.predictedSeconds, 2), error_pct: r(x.errorPct, 1) })),
    legacy_loo: loo.legacy.rows.map((x) => ({ shot: x.name, actual_s: r(x.actualSeconds, 2), predicted_s: r(x.predictedSeconds, 2), error_pct: r(x.errorPct, 1) })),
  },
  baseline: "lab-hist-filmstaya4",
  images: [],
  notes: "Inputs: A4 per-shot GPU/wall times (historical, Phase674/Speed/measurements.json via perf-model-001) and the four lupine film clips (historical, Phase6731/Evidence/Film3-Lupine*.json). The per-sample slope is lupine content only; other shots' GPU ms/frame / spp bound their slope at up to ~65 ms, so spp changes on non-lupine shots may be under-estimated. Flight is over-predicted by ~58% when held out: scene content (geometry, materials) is not an input, and the UI says so. Pixel scaling uses hypothesized shares (per-sample 0.8 [0.5-1.0], per-frame base 0.5 [0.2-1.0]); no resolution sweep exists, so the 1080p numbers carry that bracket. In-sample reproduction of A4 is exact by construction and is not an accuracy claim. The high end includes the 17.4% A1/A3/A4 run spread.",
};
const text = JSON.stringify(rec, null, 2) + "\n";
if (process.argv.includes("--check")) {
  const old = JSON.parse(fs.readFileSync(out, "utf8"));
  const same = JSON.stringify({ ...old, revision: "" , date: ""}) === JSON.stringify({ ...rec, revision: "", date: "" });
  console.log(same ? "lab-estimate-loso-001 up to date" : "lab-estimate-loso-001 differs from the model");
  process.exit(same ? 0 : 1);
}
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, text);
console.log(`wrote ${path.relative(root, out)}: LOO ${r(loo.weightedMapePct, 1)}% (legacy ${r(loo.legacy.weightedMapePct, 1)}%)`);
