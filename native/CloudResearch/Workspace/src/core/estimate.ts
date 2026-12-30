// Render-time estimate for the Render workspace.
//
// Basis (label: estimated, derived from historical data): the filmStayA4 export on the M1 Pro,
// quoted from native/Phase674/Speed/measurements.json — 1,440 frames at 3840x2160, eight shots
// with 8/8/10/44/10/10/12/9 spp, 833.854 s wall (setup 7.633 s, finish 3.840 s). Frame counts per
// shot (192 x 6, 168, 120) follow native/CloudResearch/Architecture/model.py (Lab/Expedition.swift).
// The same build measured 925.92 s and 978.62 s in other runs, so every estimate carries that
// ~17% run-to-run spread as its upper range.  This prototype does not render with EB Engine; the
// estimate describes what the 2.0-lineage film renderer took for River Valley, scaled linearly by
// pixel count and sample count — both are assumptions, not measurements of this project.
import type { RenderMode } from "./types.ts";

export const A4 = {
  source: "native/Phase674/Speed/measurements.json (filmStayA4, Apple M1 Pro)",
  width: 3840, height: 2160,
  wallSeconds: 833.8543737499999,
  setupSeconds: 7.632992459,
  finishSeconds: 3.8404608749999625,
  spreadRuns: [833.8543737499999, 925.9234599590001, 978.6218400419999],
  shots: [
    { seconds: 96.66427812500001, spp: 8, frames: 192 },
    { seconds: 100.876667167, spp: 8, frames: 192 },
    { seconds: 109.92765204100002, spp: 10, frames: 192 },
    { seconds: 212.03663204100002, spp: 44, frames: 192 },
    { seconds: 98.82499870800007, spp: 10, frames: 192 },
    { seconds: 92.67120775000001, spp: 10, frames: 192 },
    { seconds: 57.560273999999936, spp: 12, frames: 168 },
    { seconds: 53.788822417000006, spp: 9, frames: 120 },
  ],
} as const;

/** Least-squares fit of wall ms per frame = base + perSample * spp over the eight A4 shots. */
export function fitA4(): { baseMs: number; perSampleMs: number; residualMs: number } {
  const pts = A4.shots.map((s) => [s.spp, (1000 * s.seconds) / s.frames]);
  const n = pts.length;
  const mx = pts.reduce((a, p) => a + p[0], 0) / n, my = pts.reduce((a, p) => a + p[1], 0) / n;
  const sxx = pts.reduce((a, p) => a + (p[0] - mx) ** 2, 0);
  const sxy = pts.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0);
  const perSampleMs = sxy / sxx;
  const baseMs = my - perSampleMs * mx;
  const residualMs = Math.sqrt(pts.reduce((a, p) => a + (p[1] - (baseMs + perSampleMs * p[0])) ** 2, 0) / (n - 2));
  return { baseMs, perSampleMs, residualMs };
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
}

export function estimateRender(i: EstimateInput): Estimate {
  const fit = fitA4();
  const pixelScale = (i.width * i.height) / (A4.width * A4.height);
  const warnings: string[] = [];
  if (i.mode === "realtime") {
    // No historical EB 3.0 realtime measurement exists; use the 60 Hz interactive target from
    // docs/EB-Engine-3.0.md as a hypothesis.
    const perFrameMs = (1000 / 60) * Math.max(pixelScale / ((1920 * 1080) / (A4.width * A4.height)), 0.25);
    const seconds = (perFrameMs * i.frames) / 1000;
    return { seconds, low: seconds * 0.5, high: seconds * 4, perFrameMs, label: "hypothesized",
      basis: "60 Hz 1080p interactive target from docs/EB-Engine-3.0.md scaled by pixels; no measurement exists",
      warnings: ["No EB Realtime export has been measured."] };
  }
  const spp = i.spp;
  if (spp > 44) warnings.push(`spp ${spp} is outside the historical range 8–44; linear extrapolation`);
  if (i.mode === "path") warnings.push("EB Path has no historical film measurement; the A4 per-sample cost is used as a lower bound proxy");
  if (pixelScale !== 1) warnings.push("Scaled linearly by pixel count from 3840×2160 (assumption)");
  const perFrameMs = Math.max(1, (fit.baseMs + fit.perSampleMs * spp) * pixelScale);
  const overhead = A4.setupSeconds + A4.finishSeconds;
  const seconds = (perFrameMs * i.frames) / 1000 + overhead;
  const spread = Math.max(...A4.spreadRuns) / Math.min(...A4.spreadRuns);
  const resid = (fit.residualMs * pixelScale * i.frames) / 1000;
  return {
    seconds,
    low: Math.max(overhead, seconds - resid),
    high: seconds * spread + resid,
    perFrameMs,
    label: "estimated",
    basis: `fit of A4 shots: ${fit.baseMs.toFixed(0)} ms + ${fit.perSampleMs.toFixed(1)} ms/spp per 4K frame, + ${overhead.toFixed(1)} s setup/finish; ${A4.source}`,
    warnings,
  };
}

export function formatDuration(s: number): string {
  if (!Number.isFinite(s)) return "—";
  if (s < 60) return `${s.toFixed(1)} s`;
  const m = Math.floor(s / 60), r = Math.round(s % 60);
  if (m < 60) return `${m}m ${String(r).padStart(2, "0")}s`;
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
}

/** Estimate for a sequence of shots with their own frame counts and sample budgets. */
export function estimateShots(shots: { frames: number; spp: number }[], mode: RenderMode, width: number, height: number): Estimate {
  const frames = shots.reduce((a, s) => a + s.frames, 0);
  if (mode === "realtime" || !shots.length) return estimateRender({ mode, width, height, frames, spp: 1 });
  const parts = shots.map((s) => estimateRender({ mode, width, height, frames: s.frames, spp: s.spp }));
  const overhead = A4.setupSeconds + A4.finishSeconds;
  const render = parts.reduce((a, p) => a + p.seconds - overhead, 0);
  const fit = fitA4();
  const pixelScale = (width * height) / (A4.width * A4.height);
  const resid = (fit.residualMs * pixelScale * frames) / 1000;
  const spread = Math.max(...A4.spreadRuns) / Math.min(...A4.spreadRuns);
  const seconds = render + overhead;
  return {
    seconds, low: Math.max(overhead, seconds - resid), high: seconds * spread + resid,
    perFrameMs: frames ? (render * 1000) / frames : 0,
    label: "estimated", basis: parts[0].basis,
    warnings: [...new Set(parts.flatMap((p) => p.warnings))],
  };
}
