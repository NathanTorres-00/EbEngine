// Render-time estimate for the Render workspace (round two, after ADVISOR-2).
//
// Label: estimated. Every input is a committed historical M1 Pro record; the model is arithmetic
// on them plus three explicitly hypothesized fractions (which parts of the GPU work grow with
// pixel count).  The browser does not render with EB Engine; the estimate describes what the
// 2.0-lineage film renderer took for River Valley and projects it onto these settings.
//
// Model, per job at 3840x2160 on the M1 Pro:
//   seconds = setup + finish + firstShotBuild                      (fixed, per job)
//           + sum over shots [ transition                          (fixed, per shot)
//                              + frames * ( cpuGpuGap               (fixed, per frame)
//                                           + base * pixelFactor(phiBase)
//                                           + perSample * spp * pixelFactor(phiSample) ) ]
// where
//   perSample = 20.67 ms/spp, least squares over the four 24-frame lupine film clips
//               (native/Phase6731/Evidence/Film3-Lupine32/32B/44.json, 22/32/32/44 spp) — the only
//               controlled sample sweep in the record (it is lupine content, so it is a lower bound
//               for heavier per-sample shots and is reported as such);
//   base      = frames-weighted mean over the eight A4 shots of (GPU ms/frame - perSample * spp)
//               (native/Phase674/Speed/measurements.json via Evidence/perf-model-001/model.json);
//   pixelFactor(phi) = 1 - phi + phi * (W*H)/(3840*2160): only the phi share of GPU work scales
//               with resolution; setup, finish, shot transitions and the CPU-GPU gap do not.
// Error: leave-one-shot-out (looCheck) — each A4 shot is predicted with the base computed from
// the other seven; the worst observed under- and over-prediction set the content band of the
// range.  The in-sample reproduction of A4 is exact by construction and is not an accuracy claim.
import type { RenderMode } from "./types.ts";

export const A4 = {
  source: "native/Phase674/Speed/measurements.json (filmStayA4, Apple M1 Pro) via Evidence/perf-model-001/model.json",
  width: 3840, height: 2160,
  wallSeconds: 833.8543737499999,
  setupSeconds: 7.632992459,
  finishSeconds: 3.8404608749999625,
  cpuGpuGapMs: 5.463847423864877,
  spreadRuns: [833.8543737499999, 925.9234599590001, 978.6218400419999],
  shots: [
    { name: "Valley", seconds: 96.66427812500001, spp: 8, frames: 192, gpuMs: 442.8282283000347, wallMinusGpuMs: 60.631553601007 },
    { name: "Canopy", seconds: 100.876667167, spp: 8, frames: 192, gpuMs: 519.4080256066323, wallMinusGpuMs: 5.991282554825943 },
    { name: "Forest", seconds: 109.92765204100002, spp: 10, frames: 192, gpuMs: 565.9346983490346, wallMinusGpuMs: 6.605156031173806 },
    { name: "Lupine", seconds: 212.03663204100002, spp: 44, frames: 192, gpuMs: 1098.853111327723, wallMinusGpuMs: 5.504347219152123 },
    { name: "River", seconds: 98.82499870800007, spp: 10, frames: 192, gpuMs: 508.578301437107, wallMinusGpuMs: 6.13523350039344 },
    { name: "Dive", seconds: 92.67120775000001, spp: 10, frames: 192, gpuMs: 476.27605186547345, wallMinusGpuMs: 6.386488499109873 },
    { name: "Flight", seconds: 57.560273999999936, spp: 12, frames: 168, gpuMs: 335.9882686033546, wallMinusGpuMs: 6.632409968073603 },
    { name: "Sunset", seconds: 53.788822417000006, spp: 9, frames: 120, gpuMs: 441.72449409864686, wallMinusGpuMs: 6.515692709686505 },
  ],
} as const;

/** Historical lupine sample sweep: mean GPU ms per frame over 24 film-mode frames (660-683). */
export const LUPINE_SWEEP = {
  source: "native/Phase6731/Evidence/Film3-Lupine32.json, Film3-Lupine32B.json, Film3-Lupine44.json (Apple M1 Pro)",
  points: [
    { tag: "Film3", spp: 22, gpuMs: 571.658201085444 },
    { tag: "Lupine32", spp: 32, gpuMs: 793.2233985503326 },
    { tag: "Lupine32B", spp: 32, gpuMs: 811.174278992795 },
    { tag: "Lupine44", spp: 44, gpuMs: 1028.4072590597054 },
  ],
} as const;

/**
 * Hypothesized shares of GPU work that scale with pixel count (no resolution sweep exists in the
 * record). Per-sample work is rasterization + surface shading + full-screen resolve: shading and
 * resolve are per pixel, vertex work is not (lupine: 4.6 M triangles per sample, 22% sub-pixel).
 * Per-frame base work holds indirect transport over world-space cells (not per pixel) and post.
 */
export const PIXEL_SHARE = {
  label: "hypothesized",
  sample: { mid: 0.8, low: 0.5, high: 1.0 },
  base: { mid: 0.5, low: 0.2, high: 1.0 },
} as const;

export function lupineSlope(): { perSampleMs: number; interceptMs: number; repeatSpreadPct: number } {
  const p = LUPINE_SWEEP.points;
  const n = p.length;
  const mx = p.reduce((a, q) => a + q.spp, 0) / n, my = p.reduce((a, q) => a + q.gpuMs, 0) / n;
  const sxx = p.reduce((a, q) => a + (q.spp - mx) ** 2, 0);
  const sxy = p.reduce((a, q) => a + (q.spp - mx) * (q.gpuMs - my), 0);
  const perSampleMs = sxy / sxx;
  return { perSampleMs, interceptMs: my - perSampleMs * mx, repeatSpreadPct: (100 * (p[2].gpuMs - p[1].gpuMs)) / p[1].gpuMs };
}

type Shot = (typeof A4.shots)[number];
const transitionOf = (s: Shot) => ((s.wallMinusGpuMs - A4.cpuGpuGapMs) * s.frames) / 1000;

export interface EstimateModel {
  perSampleMs: number;
  baseMs: number;
  cpuGpuGapMs: number;
  /** Fixed per job: setup + finish + first-shot acceleration-structure and probe build. */
  jobFixedSeconds: number;
  firstShotBuildSeconds: number;
  shotTransitionSeconds: number;
  /** Per-shot base GPU ms/frame after removing perSample*spp (what scene content changed). */
  shotBaseMs: { name: string; frames: number; spp: number; baseMs: number }[];
}

/** Base from a subset of shots, weighted by frames. */
function baseFrom(shots: readonly Shot[], perSampleMs: number): number {
  const w = shots.reduce((a, s) => a + s.frames, 0);
  return shots.reduce((a, s) => a + s.frames * (s.gpuMs - perSampleMs * s.spp), 0) / w;
}

let cached: EstimateModel | null = null;
export function estimateModel(): EstimateModel {
  if (cached) return cached;
  const { perSampleMs } = lupineSlope();
  const later = A4.shots.slice(1).map(transitionOf);
  const firstShotBuildSeconds = transitionOf(A4.shots[0]) - later.reduce((a, b) => a + b, 0) / later.length;
  const shotTransitionSeconds = later.reduce((a, b) => a + b, 0) / later.length;
  cached = {
    perSampleMs,
    baseMs: baseFrom(A4.shots, perSampleMs),
    cpuGpuGapMs: A4.cpuGpuGapMs,
    firstShotBuildSeconds,
    shotTransitionSeconds,
    jobFixedSeconds: A4.setupSeconds + A4.finishSeconds + firstShotBuildSeconds,
    shotBaseMs: A4.shots.map((s) => ({ name: s.name, frames: s.frames, spp: s.spp, baseMs: s.gpuMs - perSampleMs * s.spp })),
  };
  return cached;
}

/** Shot seconds (without job-level fixed costs) as the historical record attributes them. */
function actualShotSeconds(i: number): number {
  const m = estimateModel();
  return A4.shots[i].seconds - (i === 0 ? m.firstShotBuildSeconds : 0);
}

export interface LooRow { name: string; frames: number; spp: number; actualSeconds: number; predictedSeconds: number; errorPct: number }
export interface LooReport {
  rows: LooRow[];
  /** Frames-weighted mean absolute error, percent. */
  weightedMapePct: number;
  /** Worst observed over-prediction (positive) and under-prediction (negative), percent. */
  maxOverPct: number;
  maxUnderPct: number;
  /** Same check for the round-one fit (unweighted least squares over shot wall ms/frame). */
  legacy: { rows: LooRow[]; weightedMapePct: number; maxAbsPct: number };
}

/** Round-one model, kept only so the leave-one-shot-out comparison stays reproducible. */
export function legacyFit(shots: readonly Shot[] = A4.shots): { baseMs: number; perSampleMs: number } {
  const pts = shots.map((s) => [s.spp, (1000 * s.seconds) / s.frames]);
  const n = pts.length;
  const mx = pts.reduce((a, p) => a + p[0], 0) / n, my = pts.reduce((a, p) => a + p[1], 0) / n;
  const sxx = pts.reduce((a, p) => a + (p[0] - mx) ** 2, 0);
  const sxy = pts.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0);
  const perSampleMs = sxy / sxx;
  return { baseMs: my - perSampleMs * mx, perSampleMs };
}

let cachedLoo: LooReport | null = null;
export function looCheck(): LooReport {
  if (cachedLoo) return cachedLoo;
  const m = estimateModel();
  const wsum = A4.shots.reduce((a, s) => a + s.frames, 0);
  const rows: LooRow[] = A4.shots.map((s, i) => {
    const base = baseFrom(A4.shots.filter((_, j) => j !== i), m.perSampleMs);
    const predictedSeconds = m.shotTransitionSeconds + (s.frames * (m.cpuGpuGapMs + base + m.perSampleMs * s.spp)) / 1000;
    const actualSeconds = actualShotSeconds(i);
    return { name: s.name, frames: s.frames, spp: s.spp, actualSeconds, predictedSeconds, errorPct: 100 * (predictedSeconds / actualSeconds - 1) };
  });
  const legacyRows: LooRow[] = A4.shots.map((s, i) => {
    const f = legacyFit(A4.shots.filter((_, j) => j !== i));
    const predictedSeconds = (s.frames * (f.baseMs + f.perSampleMs * s.spp)) / 1000;
    return { name: s.name, frames: s.frames, spp: s.spp, actualSeconds: s.seconds, predictedSeconds, errorPct: 100 * (predictedSeconds / s.seconds - 1) };
  });
  const wmape = (r: LooRow[]) => r.reduce((a, x) => a + x.frames * Math.abs(x.errorPct), 0) / wsum;
  cachedLoo = {
    rows,
    weightedMapePct: wmape(rows),
    maxOverPct: Math.max(0, ...rows.map((r) => r.errorPct)),
    maxUnderPct: Math.min(0, ...rows.map((r) => r.errorPct)),
    legacy: { rows: legacyRows, weightedMapePct: wmape(legacyRows), maxAbsPct: Math.max(...legacyRows.map((r) => Math.abs(r.errorPct))) },
  };
  return cachedLoo;
}

export interface EstimateInput {
  mode: RenderMode;
  width: number;
  height: number;
  frames: number;
  spp: number;
}

export interface Estimate {
  seconds: number;
  low: number;
  high: number;
  perFrameMs: number;
  label: "estimated" | "hypothesized";
  basis: string;
  warnings: string[];
  /** Leave-one-shot-out error of the per-shot model (percent), shown beside the number. */
  looMapePct?: number;
  looRangePct?: [number, number];
}

const SCENE_WARNING = "Scene content does not change this estimate: objects, geometry, materials and lights you add are not modelled. Historical shot content alone moved frame cost so much that leave-one-shot-out errors span ";

function gpuMs(spp: number, pixelScale: number, phiSample: number, phiBase: number): number {
  const m = estimateModel();
  const f = (phi: number) => 1 - phi + phi * pixelScale;
  return m.baseMs * f(phiBase) + m.perSampleMs * spp * f(phiSample);
}

function commonWarnings(mode: RenderMode, spps: number[], pixelScale: number): string[] {
  const loo = looCheck();
  const w: string[] = [SCENE_WARNING + `${loo.maxUnderPct.toFixed(0)}% to +${loo.maxOverPct.toFixed(0)}% (frames-weighted mean ${loo.weightedMapePct.toFixed(1)}%).`];
  const lo = Math.min(...spps), hi = Math.max(...spps);
  if (hi > 44 || lo < 8) w.push(`spp ${lo === hi ? lo : `${lo}–${hi}`} is outside the historical range 8–44; linear extrapolation`);
  const upper = Math.max(...A4.shots.map((s) => s.gpuMs / s.spp));
  w.push(`Per-sample cost ${estimateModel().perSampleMs.toFixed(2)} ms/spp comes from the lupine sample sweep only; other shots bound it at up to ${upper.toFixed(0)} ms/spp (GPU ms/frame ÷ spp, an upper bound), so raising spp may cost more than shown`);
  if (mode === "path") w.push("EB Path has no historical film measurement; the Hybrid per-sample cost is used as a lower-bound proxy");
  if (Math.abs(pixelScale - 1) > 1e-9) w.push(`Resolution differs from 3840×2160: only a hypothesized ${PIXEL_SHARE.sample.mid * 100}% of per-sample and ${PIXEL_SHARE.base.mid * 100}% of per-frame GPU work is scaled by pixel count (range covers ${PIXEL_SHARE.sample.low * 100}–${PIXEL_SHARE.sample.high * 100}% and ${PIXEL_SHARE.base.low * 100}–${PIXEL_SHARE.base.high * 100}%); setup, transitions and the CPU–GPU gap are not scaled`);
  return w;
}

/** Estimate for a sequence of shots with their own frame counts and sample budgets. */
export function estimateShots(shots: { frames: number; spp: number }[], mode: RenderMode, width: number, height: number): Estimate {
  const frames = shots.reduce((a, s) => a + s.frames, 0);
  const pixelScale = (width * height) / (A4.width * A4.height);
  if (mode === "realtime" || !shots.length) {
    // No historical EB 3.0 realtime measurement exists; use the 60 Hz interactive target from
    // docs/EB-Engine-3.0.md as a hypothesis.
    const perFrameMs = (1000 / 60) * Math.max(pixelScale / ((1920 * 1080) / (A4.width * A4.height)), 0.25);
    const seconds = (perFrameMs * frames) / 1000;
    return { seconds, low: seconds * 0.5, high: seconds * 4, perFrameMs, label: "hypothesized",
      basis: "60 Hz 1080p interactive target from docs/EB-Engine-3.0.md scaled by pixels; no measurement exists",
      warnings: ["No EB Realtime export has been measured."] };
  }
  const m = estimateModel();
  const loo = looCheck();
  const fixed = m.jobFixedSeconds + shots.length * m.shotTransitionSeconds;
  const variable = (phiS: number, phiB: number) => shots.reduce((a, s) => a + (s.frames * (m.cpuGpuGapMs + gpuMs(s.spp, pixelScale, phiS, phiB))) / 1000, 0);
  const mid = variable(PIXEL_SHARE.sample.mid, PIXEL_SHARE.base.mid);
  const corners = [PIXEL_SHARE.sample.low, PIXEL_SHARE.sample.high].flatMap((a) => [PIXEL_SHARE.base.low, PIXEL_SHARE.base.high].map((b) => variable(a, b)));
  const vLo = Math.min(mid, ...corners), vHi = Math.max(mid, ...corners);
  // LOO error e = predicted/actual - 1, so actual = predicted / (1 + e).
  const contentLo = 1 / (1 + loo.maxOverPct / 100), contentHi = 1 / (1 + loo.maxUnderPct / 100);
  const spread = Math.max(...A4.spreadRuns) / Math.min(...A4.spreadRuns);
  const seconds = fixed + mid;
  return {
    seconds,
    low: fixed + vLo * contentLo,
    high: (fixed + vHi * contentHi) * spread,
    perFrameMs: frames ? (mid * 1000) / frames : 0,
    label: "estimated",
    basis: `per-shot A4 model: ${m.baseMs.toFixed(0)} ms base + ${m.perSampleMs.toFixed(2)} ms/spp (lupine sweep) GPU per 4K frame, frames-weighted over 8 shots, + ${m.cpuGpuGapMs.toFixed(1)} ms/frame CPU–GPU gap, ${m.shotTransitionSeconds.toFixed(2)} s per shot, ${m.jobFixedSeconds.toFixed(1)} s per job; leave-one-shot-out error ${loo.weightedMapePct.toFixed(1)}% (range ${loo.maxUnderPct.toFixed(0)}% to +${loo.maxOverPct.toFixed(0)}%); ${A4.source}; ${LUPINE_SWEEP.source}`,
    warnings: commonWarnings(mode, shots.map((s) => s.spp), pixelScale),
    looMapePct: loo.weightedMapePct,
    looRangePct: [loo.maxUnderPct, loo.maxOverPct],
  };
}

/** Estimate for one job of `frames` frames at one sample budget (one shot). */
export function estimateRender(i: EstimateInput): Estimate {
  return estimateShots([{ frames: i.frames, spp: i.spp }], i.mode, i.width, i.height);
}

/** Per-shot share of a multi-shot estimate, without the per-job fixed costs. */
export function shotSeconds(s: { frames: number; spp: number }, mode: RenderMode, width: number, height: number): number {
  const e = estimateRender({ mode, width, height, frames: s.frames, spp: s.spp });
  return mode === "realtime" ? e.seconds : e.seconds - estimateModel().jobFixedSeconds;
}

export function formatDuration(s: number): string {
  if (!Number.isFinite(s)) return "—";
  if (s < 60) return `${s.toFixed(1)} s`;
  const m = Math.floor(s / 60), r = Math.round(s % 60);
  if (m < 60) return `${m}m ${String(r).padStart(2, "0")}s`;
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
}
