# Ranked optimization roadmap · Study C / StayCA

Baseline: A4, 833.854 s (historical, one run; its own build spread 17.4%).
Savings are from
[`perf-model-projected-001`](../Evidence/perf-model-projected-001/result.json)
(low / mid / high, seconds vs A4); the full candidate table is stored in
[`model.json`](../Evidence/perf-model-001/model.json), whose mixed-label record
`perf-model-001` is superseded. Every saving is **projected** or weaker;
nothing here has been timed on the Mac. Scores: 1 (poor) – 5 (good).

## 0. Prerequisite: make speed measurable

Before any candidate is accepted, run the A-B-B-A harness
([MacValidation/README.md §4](../MacValidation/README.md#4-a-b-b-a-repeatability-harness)).
Release E shows 1.0% spread is achievable when power and GPU load are
controlled; StayCA's 17.4% was not. Without this, nothing below 5% can be
claimed. Cost: one evening of Mac time, no code.

## 1. Ranking (re-ranked in round two)

Round two changed the inputs of three rows: the lupine pattern (v2 with SSIM,
three seeds and a moving sequence: the supported spp is 40, not 32), fixed
overhead (discrete-event delivery model, Evidence/perf-delivery-model-001) and
a new temporal-reuse row (Evidence/perf-temporal-reprojection-001). The
round-one table promised 47.6 / 59.5 / 67.5 s for #1 from a one-expression
change; that was wrong twice: the winning variant is the multi-line `prog`
pattern, and with SSIM it needs 40 spp.

| # | Candidate | Saving s (low/mid/high) | Quality impact | Complexity | Memory | Apple fit | Risk | Evidence | Score |
|---|---|---|---|---|---|---|---|---|---|
| 1 | **Lupine sample pattern**: the multi-line `prog` pattern (Halton jitter + progressive lens; `variants.py pattern`, `EB_PATTERN=halton`), lupine 44 → 40 spp | 0 / 15.9 / 15.9 | at 40: ≥ engine-44 on RMSE, PSNR, max, p99.9 and SSIM in 3 seeds, and on SSIM, worst frame and flicker in the 24-frame sequence; at 32 it loses SSIM and flicker. Forest lens: worse max/p99.9 at 10 spp, so apply it to the lupine shot only | multi-line Swift + helper | 0 | 5 | low–medium | medium (CPU fixture, 3 seeds + motion) | **3.3** |
| 2 | **Frame pipelining**: encode frame N+1 while N runs; double-buffer args/guides/flow texture | 3.9 / 6.3 / 7.9 | none (bit-identical intended) | medium Swift (resource double-buffering) | +~70 MB | 5 | medium (hazards) | high (gap measured; DES upper bound 7.5 s) | 3.1 |
| 3 | **Fixed overhead**: run the water setup beside shot 0's 10.6 s cold start; prepare next shots and join incrementally | 0 / 7.6 / 11.3 | none | medium | 0 | 5 | low | medium (DES on A4 records; low = 0 if the cold start needs the flow) | 3.0 |
| 4 | **Visibility-buffer / tile shading** (the Select/Whole path) once the 22-level outlier is explained | 34.1 / 61.4 / 102.3 | must reach peak ≤ 3 levels; tile path raised squared error 10–100× | done in Speed/, blocked | memoryless planes | 5 | high until outlier explained | medium (pilots −8–9%) | 3.0 |
| 5 | **Indirect fresh-cell budget**: 3×3 neighbourhood reuse test before granting 3× rays | 11.1 / 12.9 / 23.8 | risk of missed disocclusions (fixture 1.5–2.5% → 1.9–5.6% of cells); 51–88% of fresh cells are not disoccluded | small Metal change in `valleyPaths` | 0 | 5 | medium | medium (fixture) | 2.9 |
| 6 | **Resolve bandwidth**: memoryless `color`, fuse resolve inputs, fewer `sum` round trips | 13.6 / 27.3 / 47.7 | none if exact | medium-high (resolve reads neighbours) | −66 MB | 4 | medium | low (estimate from formats) | 2.8 |
| 7 | **Tile-adaptive lupine** (stencil-masked extra passes, `adaptive.metal`) on top of #1 | 0 / 31 / 68 | adaptive class; worst pixel rises; v1 only (one seed, no SSIM) | high | +few MB | 4 | medium | low (vertex share unknown) | 2.4 |
| 8 | **MSAA coverage for pinhole shots** (fewer full passes, per-pixel shading) | 68 / 171 / 273 | real trade: shading/AO/stochastic cut-outs no longer supersampled | high | +MSAA targets (memoryless on Apple) | 5 | high | hypothesized | 2.3 |
| 9 | **Back-face culling for closed opaque meshes** (terrain, rocks; not foliage) | unknown | none for closed meshes | trivial | 0 | 5 | low | hypothesized | 2.2 |
| 10 | **Temporal reuse of the beauty image** (history reprojection + 3×3 variance clip, disocclusion reset) | 0 / 0 / 15.9 | measured quality gain at equal spp (engine-44: SSIM 0.940 → 0.962, PSNR +0.8 dB, ghost RMSE lower); no supported spp cut (engine-40 + clip ≈ engine-44 alone, ghosting slightly worse) | medium (motion vectors exist for indirect) | +history target | 4 | medium (ghosting under defocus) | low–medium (fixture, ideal masks) | 2.1 |
| 11 | Half-resolution defocus layer for lupine | 0 / 0 / 18.5 | approximation | high | +layer | 4 | high | fixture: no gain | 1.2 — drop |
| — | Water solver OPT1 (bed-slope term hoisted; bit-exact) | 0 / 0 / ≤ ≈ 2.5 (7.63 s setup × 33% if it were all solver time) | none (hash-identical) | trivial | 0 | 5 | low | measured on Linux (−33%); Mac saving only on a cache miss, and 0 once #3 overlaps setup | hygiene, not ranked |
| — | Packed1, Bound1 (indirect traversal) | ≈ 0 in pilots | — | — | — | — | — | pilots | drop (still gains were cold-indirect artefacts) |
| — | Lower lupine spp with the current pattern | — | rejected for quality | — | — | — | — | Phase6731 README | drop |

Score = weighted mean (gain 0.35, evidence 0.2, risk 0.15, quality 0.15,
complexity 0.1, Apple fit 0.05), rounded; it orders the work, it is not a
measurement. A pure quality option rides along with #1: `prog` at the current
44 spp beats engine-44 on every still and sequence metric at equal cost on the
cloud CPU fixture; its Metal cost is unmeasured (perf/70).

## 2. Why this order

1. **#1 is still the cheapest per-second item, but small.** The engine's
   per-pass pattern (`Renderer.swift:586-601`) sets jitter x = (2j/N − 1) and
   lens radius √(j/N) from the same index, and jitter y = frac(0.618 j) =
   1 − θ/2π of the golden-angle lens disk; adding samples stops reducing error
   (fixture: 44 → 88 spp gains 0.8 dB). Fixing it needs *both* the Halton
   jitter and the progressive lens: each change alone needs 64 spp to beat
   engine-44 everywhere, and the one-expression R2 jitter is not enough.
   Validation: perf/40, perf/55 (lupine RMSE, max error and SSIM against a Halton-1024 reference; Forest at 10 spp reported, not gated), perf/70 (cost at equal spp), perf/71 (44 → 40 saving).
   Gate it to the lupine shot: under the Forest lens it raises max error.
2. **#2–#3 are low-risk engineering** worth ≈ 14 s mid, ≤ 19 s together
   (DES upper bound); overlap alone can never reach 600 s.
3. **#4 has the largest proven pilot gain** but cannot ship until the outlier
   is explained; stage perf/50 tests fast math off, `[[invariant]]` and
   probes the failing pixel per sample.
4. **#5** stays attractive because most fresh cells are false positives, but
   missed disocclusions must be checked on the Mac.
5. **#6–#8 need the per-sample split** (stage perf/60) before they are worth
   building: they only pay off if fragment or resolve work dominates the
   20.7 ms lupine sample.
6. **#10** is a quality tool first; it becomes a speed item only if a
   Mac-side test shows a spp cut that holds on worst frames and ghosting.

## 3. Path to under 10 minutes (600 s, −233.9 s, −28.0%)

| Step | Mid saving | Running total |
|---|---:|---:|
| A4 | | 833.9 |
| #1 lupine pattern, 44 → 40 spp | 15.9 | 818.0 |
| #2 + #3 pipelining and fixed overhead | 13.9 | 804.1 |
| #4 tile / visibility-buffer shading (outlier fixed) | 61.4 | 742.7 |
| #5 fresh-cell budget | 12.9 | 729.8 |
| #6 resolve bandwidth | 27.3 | 702.5 |
| #8 MSAA coverage on pinhole shots, or shading reuse across samples (low–mid) | 68–171 | ≈ 532–634 |

After round two's corrections the low-risk items plus the tile path reach
≈ 703 s (mid, projected), not ≈ 656 s. The remaining ≈ 103 s needs one
structural change to per-sample work (#8 or shading reuse across samples).
All of it is projected and overlapping, and must be re-measured with A-B-B-A
after each integration, labelled with the strict A4 gate (MacValidation §5).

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
  against converged references, not the steadiness score (fixture prototype:
  Reconstruction/temporal.py; without a neighbourhood clamp it smears).
- Keep indirect at its cadence (≈ 85 s) and the fixed costs (≈ 31 s).

That is a new renderer architecture (EB Hybrid), not an optimization of the
current one, and every part carries quality risk that must be measured
against the strict reference mode.
