# Ranked optimization roadmap · Study C / StayCA

Baseline: A4, 833.854 s (historical, one run; its own build spread 17.4%).
Savings are from [`model.json`](../Evidence/perf-model-001/model.json)
(low / mid / high, seconds vs A4). Every saving is **projected** or weaker;
nothing here has been timed on the Mac. Scores: 1 (poor) – 5 (good).

## 0. Prerequisite: make speed measurable

Before any candidate is accepted, run the A-B-B-A harness
([MacValidation/README.md §4](../MacValidation/README.md#4-a-b-b-a-repeatability-harness)).
Release E shows 1.0% spread is achievable when power and GPU load are
controlled; StayCA's 17.4% was not. Without this, nothing below 5% can be
claimed. Cost: one evening of Mac time, no code.

## 1. Ranking

| # | Candidate | Saving s (low/mid/high) | Quality impact | Complexity | Memory | Apple fit | Risk | Evidence | Score |
|---|---|---|---|---|---|---|---|---|---|
| 1 | **Lupine sample pattern**: decorrelate pixel jitter from the lens sample (Halton/R2), then lower lupine 44 → 32 spp | 47.6 / 59.5 / 67.5 | equal or better on every fixture metric at 32; must hold at 4K | 1 Swift expression (`variants.py pattern`) | 0 | 5 | low | medium (CPU fixture, mechanism understood) | **4.6** |
| 2 | **Indirect fresh-cell budget**: 3×3 neighbourhood reuse test before granting 3× rays | 11.1 / 12.9 / 23.8 | risk of missed disocclusions (fixture 1.5–2.5% → 1.9–5.6% of cells) | small Metal change in `valleyPaths` | 0 | 5 | medium | medium (fixture) | 3.6 |
| 3 | **Frame pipelining**: encode frame N+1 while N runs; double-buffer args/guides/flow texture | 3.9 / 6.3 / 7.9 | none (bit-identical intended) | medium Swift (resource double-buffering) | +~70 MB | 5 | medium (hazards) | high (gap is measured) | 3.4 |
| 4 | **Fixed overhead**: build AS + probes during water setup, Metal binary archive, one encoder process per film | 5.8 / 10.4 / 16.1 | none | medium | 0 | 5 | low | high | 3.4 |
| 5 | **Visibility-buffer / tile shading** (the Select/Whole path) once the 22-level outlier is explained | 34.1 / 61.4 / 102.3 | must reach peak ≤ 3 levels; tile path raised squared error 10–100× | done in Speed/, blocked | memoryless planes | 5 | high until outlier explained | medium (pilots −8–9%) | 3.2 |
| 6 | **Resolve bandwidth**: memoryless `color`, fuse resolve inputs, fewer `sum` round trips | 13.6 / 27.3 / 47.7 | none if exact | medium-high (resolve reads neighbours) | −66 MB | 4 | medium | low (estimate from formats) | 2.8 |
| 7 | **Tile-adaptive lupine** (stencil-masked extra passes, `adaptive.metal`) on top of #1 | 0 / 31 / 68 | adaptive class; worst pixel rises | high | +few MB | 4 | medium | low (vertex share unknown) | 2.4 |
| 8 | **MSAA coverage for pinhole shots** (fewer full passes, per-pixel shading) | 68 / 171 / 273 | real trade: shading/AO/stochastic cut-outs no longer supersampled | high | +MSAA targets (memoryless on Apple) | 5 | high | hypothesized | 2.3 |
| 9 | **Back-face culling for closed opaque meshes** (terrain, rocks; not foliage) | unknown | none for closed meshes | trivial | 0 | 5 | low | hypothesized | 2.2 |
| 10 | Half-resolution defocus layer for lupine | 0 / 0 / 18.5 | approximation | high | +layer | 4 | high | fixture: no gain | 1.2 — drop |
| — | Packed1, Bound1 (indirect traversal) | ≈ 0 in pilots | — | — | — | — | — | pilots | drop (still gains were cold-indirect artefacts) |
| — | Lower lupine spp with the current pattern | — | rejected for quality | — | — | — | — | Phase6731 README | drop |

Score = weighted mean (gain 0.35, evidence 0.2, risk 0.15, quality 0.15,
complexity 0.1, Apple fit 0.05), rounded; it orders the work, it is not a
measurement.

## 2. Why this order

1. **#1 is cheap and the mechanism is clear.** The engine's per-pass pattern
   (`Renderer.swift:586-601`) sets jitter x = (2j/N − 1) and lens radius
   √(j/N) from the same index, and jitter y = frac(0.618 j) = 1 − θ/2π of the
   golden-angle lens disk. The 4D camera samples collapse to a 2D set, so
   adding samples stops reducing error (fixture: 44 → 88 spp gains 0.8 dB).
   Only the lupine (aperture 8 mm) and forest (9 mm) shots use the lens, so
   pinhole shots are unaffected. Variant: `Shaders/Perf/variants.py pattern`;
   validation: stages perf/40, perf/55, perf/70.
2. **#2–#4 are low-risk engineering** worth ≈ 25–48 s together.
3. **#5 has the largest proven pilot gain** but cannot ship until the outlier
   is explained; stage perf/50 tests fast math off, `[[invariant]]` and
   probes the failing pixel per sample.
4. **#6–#8 need the per-sample split** (stage perf/60) before they are worth
   building: they only pay off if fragment or resolve work dominates the
   20.7 ms lupine sample.

## 3. Path to under 10 minutes (600 s, −233.9 s, −28.0%)

| Step | Mid saving | Running total |
|---|---:|---:|
| A4 | | 833.9 |
| #1 lupine pattern, 44 → 32 spp | 59.5 | 774.4 |
| #2 fresh-cell budget | 12.9 | 761.5 |
| #3 + #4 pipelining and fixed overhead | 16.7 | 744.8 |
| #5 tile / visibility-buffer shading (outlier fixed) | 61.4 | 683.4 |
| #6 resolve bandwidth | 27.3 | 656.1 |
| #8 MSAA coverage on pinhole shots, *or* the pattern fix applied to Forest plus #7 | 56–171 | 485–600 |

Mid estimates reach ≈ 656 s with the low-risk items plus the tile path. The
last ~56 s needs one structural change to per-sample work (#8 or shading
reuse across samples). All of it is projected and overlapping, and must be
re-measured with A-B-B-A after each integration (savings interact).

## 4. What under 5 minutes (300 s, −64%) would take

Per-sample work is ≈ 682 s; per-frame GPU ≈ 121 s. 300 s is impossible while
every spatial sample re-runs full vertex, raster, material shading and resolve.
It needs all of:

- **Decouple shading from visibility samples.** Shade once per pixel (or per
  surface sample) and reuse across the spp passes: MSAA-style coverage for
  pinhole shots, and a shading cache keyed by primitive and barycentric for
  thin-lens shots. Target: per-sample cost ÷ 3.
- **Cut geometry per pass.** 9.67 M non-indexed triangles, 2–7 M per pass:
  indexed and quantized vertices, meshlets with per-pass cone and occlusion
  culling, and screen-space LOD for the needle/grass mass where 17–42% of
  triangles are sub-pixel.
- **Temporal reuse of the beauty image** with disocclusion detection, judged
  against converged references, not the steadiness score.
- Keep indirect at its cadence (≈ 85 s) and the fixed costs (≈ 31 s).

That is a new renderer architecture (EB Hybrid), not an optimization of the
current one, and every part carries quality risk that must be measured
against the strict reference mode.
