# EB Engine 3.0 cloud research · final engineering report

Branch `claude/project-thread-22wwpo`, 2026-12-30. Brief: [CLOUD_AGENT_PROMPT.md](../../CLOUD_AGENT_PROMPT.md).
Living status: [PROGRESS.md](PROGRESS.md). Resume here: [CONTINUATION.md](CONTINUATION.md).

## Summary

All 12 deliverables of brief §14 exist in `native/CloudResearch/`, with 52 evidence records that
validate (0 failed) and 17 test suites that pass on the cloud machine (one slow atmosphere suite
is skipped in quick mode and passes on its own). The most important findings
are diagnostic rather than speed-ups. A4's 833.9 s film is GPU-bound. About 682 s of that is
per-sample work that re-rasterizes and re-shades the whole scene for every spatial sample
(estimated). A4 equals Release E's 835.0–843.7 s; it is not "30.9% faster" in any
code-attributable sense. The same build's three films spread 17.4% (historical), so no change
under ~5% can be claimed without the A-B-B-A harness built here.

The best-supported speed candidate is a corrected lupine sample pattern, projected at only
≈ 15.9 s. Round one claimed 48–68 s; round two cut that (see Integrity corrections). The
projected path through the ranked roadmap reaches ≈ 703 s; 600 s needs one structural change
that is only hypothesized.

On realism, CPU references found real defects:

- the engine's raster and path-traced leaf transmittances disagree 5.3×;
- 49% of the far terrain sits in closed depressions;
- the bubble lens loses the exit water path;
- the waterfall's fine strands come from the cutout shading.

A browser workspace prototype with a real CPU preview renderer also exists. **No Metal or Swift
was compiled, no stage ran on a Mac, and no M1 Pro measurement was made.** Every M1 Pro number
here is historical (quoted) or projected.

## Deliverables (brief §14)

| # | Deliverable | Paths |
|---|---|---|
| 1 | Architecture assessment | `Architecture/AUDIT.md` |
| 2 | Ranked optimization roadmap | `Architecture/ROADMAP.md` |
| 3 | Rendering performance model | `Architecture/PERFORMANCE-MODEL.md`, `model.py`, `delivery_model.py`; `Evidence/perf-model-{historical,estimated,projected}-001`, `perf-delivery-model-001` |
| 4 | Working implementations | `Geometry/` (simd shim, BVH refit), `Sampling/` (lupine fixtures v1/v2), `Reconstruction/` (disocclusion, temporal reprojection), `Benchmarks/water/`, `Reference/ebref.h`, `Simulation/`, `Materials/`, `Lighting/`, `Shaders/Perf/`, `Shaders/Look/` (Metal/Swift candidates are uncompiled) |
| 5 | Automated correctness tests | `Tests/run-all.sh` and every `test_*.py`, `Reference/run-tests.sh`, `Workspace/Tests/*.test.mjs` |
| 6 | Reproducible performance benchmarks | `Benchmarks/water/bench.py`, `Geometry/test_bvh.py`, `Lab/sweep.py`, `Lab/regress.py` + `Lab/history.jsonl`, the `command` field of every `Evidence/*/result.json` |
| 7 | Visual quality experiments | `Simulation/waterfall/`, `Simulation/terrain/`, `Simulation/camera/`, `Materials/{bubble,leaf,lupine}/`, `Lighting/atmosphere/`, `Reference/refs/`, `Research/SURVEY.md` |
| 8 | Image and motion comparison tools | `Lab/metrics.py`, `Lab/metrics.hpp`, `Lab/temporal_demo.py`, `Lab/evidence.py` |
| 9 | Research dashboard | `Dashboard/index.html`, `Dashboard/build.py` |
| 10 | Mac validation package | `MacValidation/run-validation.sh`, `MacValidation/stages/{perf,realism,lab}/`, `MacValidation/README.md`, `MacValidation/QUICKSTART.md` |
| 11 | Integration recommendations | this report ("What should be integrated"), `Architecture/ROADMAP.md`, `Experiments/*/HANDOFF.md` |
| 12 | Final engineering report | this file, `CONTINUATION.md`, `PROGRESS.md` |

The workspace prototype (brief §15–23) is in `Workspace/` (see its README).

## What was investigated

- **The film pipeline.** We read the source of `native/Phase6731` and `native/Phase674/Speed`.
  We decomposed A4 from the committed records. We attributed the Study C → A4 gain, and studied
  why still gains vanished in pilots and how repeatable the measurements are.
- **Geometry.** Exact triangle counts, frustum load, depth complexity and the sub-pixel share,
  taken from the real `Core/Scene.cpp` compiled on Linux.
- **Sampling.** The engine's thin-lens per-pass pattern, studied on a procedural lupine fixture:
  three seeds, SSIM, the Forest lens and a 24-frame moving sequence.
- **Reconstruction.** False "fresh" indirect cells, and temporal reprojection with
  disocclusion-masked ghost metrics.
- **Simulation and delivery.** The water solver on Linux (determinism and optimizations), and a
  discrete-event model of the delivery pipeline.
- **Realism.** Waterfall ridge and strands, a volumetric falls pass, bubbles, lupine petal
  variance, atmosphere LUTs, leaf transmission, terrain erosion and camera motion. Each was
  checked against a CPU reference path tracer or analytic models.
- **Lab.** Metrics, evidence validation, sweeps, regression history and temporal tools.
- **Workspace.** A browser prototype of the ten EB Engine 3.0 workspaces.

## What was implemented

- **Perf.** We implemented:
  - a simd shim that compiles `Core/Scene.cpp` unmodified;
  - a foliage BVH refit benchmark;
  - lupine fixtures v1 and v2 (sequence mode included);
  - a disocclusion model and a temporal reprojection prototype;
  - water solver builds (OPT1, OPT2) with hash checks;
  - performance and delivery models;
  - Metal/Swift transforms (`variants.py`, `adaptive.metal`);
  - the strict A4 reference gate (`strict.py`, perf/15);
  - the A-B-B-A harness (`perfstage.py abba`);
  - perf stages 10–80.
- **Realism.** We implemented:
  - `ebref.h`, a reference path tracer with 14 test groups;
  - a converged reference set (`Reference/refs/`);
  - CPU ports of the waterfall, bubble, leaf, terrain and camera code;
  - a volumetric falls prototype (`falls_volume.cpp`);
  - two standalone Metal candidates, `falls-volume.metal` and `atmosphere.metal`;
  - patches against copies of Phase6731 (Core, Metal, Swift);
  - realism stages 10–80.
- **Lab.** We implemented:
  - `metrics.py` and `metrics.hpp`, including the ffmpeg film convention, kept separate;
  - `evidence.py` (validator, baselines, refusal to rank mixed labels or hardware);
  - `seed_historical.py`, `sweep.py` (Pareto front and budgeted optimizer), `regress.py`;
  - temporal flicker and ghost maps;
  - the dashboard;
  - lab stages 20, 25, 35 and 70.
- **Workspace.** We implemented:
  - a project model, command registry, undo/redo, autosave and recovery, and an EB 2.0 importer;
  - a Three.js viewport and ten workspace panels;
  - a render estimate checked by leave-one-shot-out (`estimate.ts`);
  - a deterministic CPU ray tracer for preview frames (`cpu-render.ts`);
  - a creative-milestone test that goes from an empty project to rendered frames.

## What worked

- **Measured counts match the Mac exactly.** The shim reproduces the Mac counts, 9,511,188
  (Release E) and 9,669,620 (Study C) triangles, but only with FMA contraction. Without it, 489
  triangles differ.
- **The performance model is consistent with A4.** The delivery model reproduces A4 serially
  (−0.03 s), but by construction, because it holds A4's own durations. Its explanation of why
  Packed1 and Bound1 failed in pilots (the stills run eight cold indirect rounds, while the film
  runs one) is estimated.
- **Lupine `prog` pattern at 40 spp.** It matches or beats engine-44 on all five still metrics
  in three seeds. In motion it is better on SSIM, worst frame and flicker. At 44 spp it is a
  quality gain at equal cost on the cloud CPU fixture; its Metal cost is unmeasured (perf/70).
- **BVH refit.** A refit costs about 3% of a single-thread CPU rebuild, with identical hits on
  200,000 rays. Its GPU cost for moving foliage is unmeasured.
- **Water OPT1 is bit-exact**, and 33% faster on Linux.
- **Temporal reuse with a variance clip** improves quality at equal spp (CPU fixture, ideal
  G-buffer masks). Engine-44 goes from SSIM 0.9402 to 0.9615.
- **Realism candidates measurably closer to their references** (references are hypothesized
  physical models, not footage):
  - bubble candidate2 brings the core luminance to 0.984 (close-up) and 0.986 (scene);
  - the leaf candidate's relative RMSE is 0.13–0.29, against 1.86–3.25 for the Valley rule;
  - the falls volume pass has RMSE 0.075, against 0.141 for the raster candidate, but it is
    farther from the reference than the raster candidate on 7 of 15 metrics (sub-4 px share,
    fine contrast, the std luma of all three bands, and the middle and bottom B/R);
  - the ridge-core patch brings the ridge index of the discharge envelope (0.0002) and of the
    inner-sheet coverage (−0.009) to within ±0.01; the crest offset (−0.069) and the veil
    reflectance (−0.072) overshoot to about −0.07;
  - the lupine prefilter cuts the distant petal shift from +9.8% to under 0.3%;
  - the atmosphere LUTs are within 4.5% mean (max 12%) of Monte Carlo at a sun elevation of
    22°; the worst case, a 5° sun, is 6.2% mean and 30% max.
- **Lab tools.** `film_metrics` equals a numpy recompute within 2e-5 dB. The sweep runner, the
  regression history and the sequence viewer all run end to end.
- **The workspace CPU renderer found a hidden defect.** The template cameras faced valley walls,
  and one crane move went underground. Nobody had seen it, because no pixels had been reviewed.

## What failed and why

| Item | Why |
|---|---|
| Lupine pattern at 32 spp; the one-expression R2 jitter | prog-32 loses SSIM in every seed and is worse in motion. engine-r2 and each half-fix alone need 64 spp. The gain needs both the Halton jitter and the progressive lens. |
| `prog` on the Forest lens | It raises max and p99.9 error in 2 of 3 seeds at 10 spp, and never matches engine-10's max error up to 16 spp. Apply it to the lupine shot only. |
| Cross-platform water determinism | Linux does not reproduce the Mac A4 flow hash (`e191b5b2…` vs `49b1d198…`; the inputs match). The values diverge in the 8th–9th digit, most likely in libm. The cause was not isolated within the time box. |
| Water OPT2 (2 threads) | Bit-exact but not faster on the shared 4-vCPU host. Not tuned. |
| Temporal reuse as a sample cut | engine-40 with a clip only matches engine-44 alone. prog-16rot with a clip falls short (PSNR 31.46). Without a clamp, PSNR drops 6–8 dB while SSIM rises (smearing). |
| Half-resolution defocus layer | No gain in the fixture. |
| Raster waterfall candidate | Too smooth, about 33% too dark, and farther from the reference on 4 of 15 metrics. A cutout cannot do forward-scattered transmission, spray halo or a translucent crest. |
| Wrenninge octaves for the falls | They keep only 1–20% of the light in a thick, conservative g = .85 sheet. |
| Round-one bubble candidate | It regresses on the close-up (core 0.887 vs current 0.919): the bubble is a diverging lens. Superseded by candidate2. |
| Terrain slope–area fit | Not determinable on this domain (R² < .05). Erosion mostly fills basins. |
| Screenshots of the workspace | The Playwright browser download is disabled in this environment. See "Dropped". |

## What remains uncertain

- **What causes the 17.4% film spread**, and the ≈ 244.5 s Study C residual. Load or power state
  is likely, but nothing on record verifies it.
- **How a sample splits into vertex, raster, fragment and resolve time.** Roadmap items #6–#8
  depend on it.
- **Whether CPU-fixture rankings transfer to 4K Metal renders.** The fixtures are procedural
  scenes with deterministic shading.
- **What causes the tile path's 22-level outlier.**
- **Whether the realism references are realistic.** They are hypothesized physical models, not
  footage. The leaf lamina targets were integrated by hand from typical spectra.
- **Workspace estimate on unusual shots.** The leave-one-shot-out error is +58% on Flight, and
  scene content does not change the estimate.
- **The strict reference settings are `unverified`.** A4's record has no environment block.
- **The GPU cost of every look patch.**

## What should be integrated (ordered)

Every item must first pass its named stage. Every timing claim also needs an A-B-B-A result with
`resolved = true` (perf/70 and perf/71 for a shot, perf/80 for a film) and the `comparable-strict-a4` label
from perf/15. Integration is a separate, reviewed change to a copy of the renderer.

| # | Change | Gate stages | Claim allowed after the gate |
|---|---|---|---|
| 0 | Strict spec with verified settings; Mac history entry | perf/15 (after `strict.py spec --settings-from …`), lab/25 | comparable baselines |
| 1 | `EB_PATTERN=halton` (`prog`) on the **lupine shot only**, 44 → 40 spp | perf/10 → perf/40 (default bit-identical) → perf/55 (lupine linear RMSE and max error ≤ engine-44 and SSIM ≥ engine-44 against a Halton-1024 reference at 4K; Forest at 10 spp reported as a guard) → perf/70 → perf/80 | up to ≈ 15.9 s, if resolved. perf/70 measures the pattern's cost at equal spp; perf/71 measures the 44 → 40 saving. |
| 2 | Leaf transmission energy fix (`leaf-transmission.patch`), so the raster and path-traced leaves agree | realism/70 compile + side-by-side review; perf/80 for cost | bug fix (look) |
| 3 | Bubble lens candidate2 (`bubble-lens-2.patch`) | realism/20 | look |
| 4 | Waterfall `ridge-core.patch` + `waterfall-sheet.patch` (interim, until a volume pass exists) | realism/10, realism/30 | look |
| 5 | Lupine petal prefilter (`lupine-prefilter.patch`) | realism/40 | look (distant petals) |
| 6 | Camera smoothing (`expedition-smooth.patch`) | realism/80 (compile; exposure gate with `EB_FILM`) | look |
| 7 | Frame pipelining and setup beside shot 0 (not yet written) | bit-identical film + perf/80 | ≤ 18.8 s (DES bound) |
| 8 | Water OPT1 | perf/20 + a Mac hash identical to its own unmodified build | ≤ ≈ 2.5 s if setup were all solver time (Linux ratio, 33%); 0 on a cache hit |
| 9 | Tile / visibility-buffer shading | perf/50 must explain the outlier (peak ≤ 3 levels) → perf/80 | 34–102 s projected |
| 10 | 3×3 fresh-cell test | needs a new Mac stage for missed disocclusions → perf/80 | 11–24 s projected |

Look patches 2–6 are image changes, not preservation. Judge them by human review against the
references, and time them with A-B-B-A only to show they cost nothing material.

## What should be discarded

- Packed1 and Bound1 (their still gains were cold-indirect artefacts).
- Lower lupine spp with the current pattern.
- The one-expression `engine-r2` pattern.
- `prog` outside the lupine shot.
- The half-resolution defocus layer.
- Water OPT2 on a shared host.
- Wrenninge octaves for thick sheets.
- The round-one `bubble-lens.patch` (superseded) and `ridge-veil.patch` (use
  `waterfall-sheet.patch` instead).
- The 6-axis optical depth, the first diffusion variant and the terrain Flint fit.
- The round-one workspace estimate fit.
- Bruneton precomputed scattering and radiance fields (SURVEY verdicts).
- The steadiness score as a quality judge.
- Nine-still timings as speed evidence.

## What requires hardware validation

- Every Metal and Swift compile (perf/10, realism 10–80).
- Every timing.
- GPU counters and the per-sample split (perf/60).
- The tile outlier (perf/50).
- Pattern quality at 4K (perf/55).
- A Mac-made `flow.bin` for the strict gate.
- `film_metrics` on the real A4 masters (lab/70).
- Workspace screenshots and pixel review (lab/35).
- The GPU cost of the falls volume pass and of the other look patches.
- Exposure continuity across cuts (realism/80 with `EB_FILM`).

## Unexplored opportunities

- **MSAA coverage or shading reuse across samples** (#8, hypothesized 68–273 s). This is the only
  roadmap route past 600 s.
- **Back-face culling** for closed opaque meshes (#9).
- **Cheaper geometry:** indexed or quantized vertices and meshlets with cone/occlusion culling.
  Today the scene is 9.67 M non-indexed triangles and 928 MB.
- **Screen-space LOD** for the 17–42% of triangles below one pixel.
- **Tile-adaptive lupine** (`adaptive.metal`, v1 only).
- **Denoising:** OIDN or the MetalFX denoised upscaler as a labelled adaptive mode.
- **Wavefront path tracing** for EB Path.
- **Moving foliage and water sheets in the acceleration structure** (refit costed).
- **A GPU port of the falls volume pass.**
- **Wiring in `atmosphere.metal`** with an art-directed distance scale.
- **Erosion:** a breaching (carving) erosion variant.
- **Wildlife (brief §7.4)** was not touched.

## Recommended next steps

1. **Run the Mac package** (`MacValidation/QUICKSTART.md`):
   - levels 1–5 with `--keep-going`;
   - the realism stages;
   - lab/35 screenshots.
2. **Get comparable baselines.** Verify the strict spec, then record A runs under the A-B-B-A
   gates. Release E showed 1.0% spread is achievable.
3. **Settle the per-sample split with perf/60** before building #6–#8.
4. **Lupine pattern:** if perf/55 confirms 40 spp, run perf/71 (arm A at 44 spp, arm B at 40),
   then perf/80.
5. **Explain the tile outlier with perf/50.** It is the largest proven pilot gain.
6. **Keep `Dashboard/data.js` current** with `python3 Dashboard/build.py` after new evidence (rebuilt by the lead with all 52 records).

## Numbers

Labels follow README.md. A **demonstrated** result is a measurement in the cloud or a quoted
historical record. A **projection** is a forecast of M1 Pro time. No M1 Pro time was saved by
this work, because none was measured.

**The path to under 10 minutes is not demonstrated.** The roadmap projects ≈ 702.5 s (mid) after
items #1–#6. Its last step, #8, is hypothesized at 68–171 s (low–mid) and would bring the total
to ≈ 532–634 s. All steps overlap and must each be re-measured.

### Demonstrated

| Claim | Value | Label | Source |
|---|---|---|---|
| A4 film (one run) | 833.854 s | historical | lab-hist-filmstaya4, perf-model-historical-001 |
| Same build A3 / A1 | 925.92 / 978.62 s; range 17.4% | historical | lab-hist-filmstaya3/1, perf-model-historical-001 |
| Release E masters | 835.0–843.7 s; range 1.0% | historical | PERFORMANCE-MODEL §3, perf-model-historical-001 |
| Study C film | 1,206.73 s | historical | perf-model-historical-001 |
| A4 split | setup 7.63 + shots 822.35 + finish 3.84 s; GPU span 802.9 s | historical | perf-model-historical-001 |
| Lupine shot | 212.0 s (25.4% of A4) | historical | perf-model-historical-001 |
| Lupine frame fit | 129.4 ms + 20.67 ms × spp | historical-derived (estimated in records) | perf-model-historical-001 |
| Film GPU span Release E vs Study C | 533–539 vs 772 ms/frame; paired stills 1.8% apart | historical | perf-model-historical-001 |
| CPU–GPU gap per frame | 43.4 → 5.5 ms; overlap worth 54.7 s | historical / historical-derived | perf-model-historical-001 |
| A4 film quality (H.264 convention) | PSNR 52.2634 dB, SSIM 0.997424, min 0.976104 @ frame 479 | historical | lab-hist-filmstaya4 |
| Nine-still "before" | one run of 12.777 s | historical | lab-hist-stills-* |
| Tile path still peak | 22 levels (TileTest1) | historical | lab-hist-stills-tiletest1 |
| Static triangles | 9,511,188 / 9,669,620, exact with FMA; 489 differ without | measured (cloud CPU) | perf-geometry-stats-001 |
| Vertex buffer; lupine load | 928 MB; 4.59 M tris in frustum, depth complexity 24.6 | measured (cloud CPU) | perf-geometry-stats-001 |
| BVH refit vs build | 0.128 vs 4.361 s (ratio 0.029); 0 hit mismatches | measured (cloud CPU) | perf-bvh-refit-001 |
| False-fresh indirect cells | 51–88%; a 3×3 test raises missed cells from 1.5–2.5% to 1.9–5.6% | measured (cloud CPU) | perf-disocclusion-001 |
| Lupine engine-44 vs prog-32 vs prog-40 | mean of 3 seeds: PSNR_tm 35.84 / 36.16 / 37.25 dB; SSIM 0.9445 / 0.9400 / 0.9507. Worst seed: PSNR_tm 31.80 / 31.11 / 32.22 dB; SSIM 0.9177 / 0.9125 / 0.9242 | measured (cloud CPU fixture) | perf-sampling-lupine-002 |
| Lupine sequence, engine-44 vs prog-40 | SSIM 0.9402 vs 0.9499; worst 0.9339 vs 0.9422; flicker 0.0274 vs 0.0263 (floor 0.0138) | measured (cloud CPU fixture) | perf-sampling-lupine-seq-001 |
| Forest lens, prog-10 vs engine-10 | SSIM 0.9007 vs 0.8692; worse max/p99.9 in 2 of 3 seeds | measured (cloud CPU fixture) | perf-sampling-forest-001 |
| Temporal reuse with clip on engine-44 | SSIM 0.9402 → 0.9615; PSNR 33.39 → 34.22 dB; ghost RMSE 0.0259 → 0.0236 | measured (cloud CPU fixture) | perf-temporal-reprojection-001 |
| Water solver | hash mismatch vs Mac; OPT1 8.35 → 5.58 s median (−33%) | measured (cloud CPU) | perf-water-solver-001 |
| Waterfall sheet vs 768 spp ref | RMSE 0.173 → 0.141; mean-removed top band 0.149 → 0.163 (worse); current ≥ 238% more sub-4 px share | measured (cloud CPU) vs hypothesized model | realism-waterfall-sheet-002 |
| Waterfall ridge index | 0.60 (envelope), 0.51 (coverage) → within ±0.01 | measured (cloud CPU) | realism-waterfall-ridge-001 |
| Falls volume pass | RMSE 0.075; 7.2 s per 256×144 frame on one cloud core | measured (cloud CPU) | realism-falls-volume-001 |
| Bubble core luminance (exact 1.0) | close-up: current 0.919, round-one candidate 0.887, candidate2 0.984; scene candidate2 0.986 | measured (cloud CPU) | realism-bubble-002 |
| Leaf transmittance (green) | raster 0.242, path tracer 0.046 (5.3×), lamina 0.078; candidate rel. RMSE 0.13/0.23/0.29 vs 1.86/2.19/3.25 | measured (cloud CPU) vs hypothesized lamina | realism-leaf-001 |
| Lupine petal | 0.27% texture noise (relative std) at 44 spp; LOD shift +9.8% → < 0.3% | measured (cloud CPU) | realism-lupine-001 |
| Atmosphere LUT vs Monte Carlo | sun 22°: mean 4.5%, max 12%; worst case sun 5°: mean 6.2%, max 30%; sun 60°: mean 2.8%, max 7.4% | measured (cloud CPU) | realism-atmosphere-001 |
| Terrain | 49% closed depressions; erosion change 2.88 m, of which 2.53 m is infill | measured (cloud CPU) vs hypothesized erosion | realism-terrain-001 |
| Camera | Dive jerk 22.1 → 9.24 m/s³ (smootherstep); Branches 67 → 20; DOF −5.4% at lupine focus | measured (cloud CPU port) | realism-camera-001 |
| Reference set half-vs-half | 58.4 / 48.2 / 55.6 / 38.5 dB | measured (cloud CPU) | realism-reference-set-001 |
| `film_metrics` vs numpy | within 2e-5 dB | measured (cloud CPU) | lab-metrics-selfcheck-001 |
| Workspace CPU frame | median 4.0 s at 320×180, 4 spp | measured (cloud CPU) | lab-workspace-cpu-render-001 |
| Temporal demo (naive EMA) | flicker 0.059 → 0.024; ghost alpha −0.01 → 0.60 | measured (cloud CPU) | lab-temporal-demo-001 |
| Test suites (`--quick`) | 18 suites: 17 pass, 0 fail, 1 skipped (`Lighting/atmosphere`, slow); 335 s of suite time | measured (cloud CPU) | Lab/history.jsonl entry 3 |

Brief §10 metrics not evaluated here: CPU time per film, peak memory, encoding time, silhouette
preservation and motion consistency. The only memory figures are A4's own, historical: peak RSS
3.09 GB and Metal allocation 3.25 GB (`Phase674/Speed/measurements.json`, filmStayA4).

### Estimates and projections

| Claim | Value | Label | Source |
|---|---|---|---|
| Per-sample / per-frame GPU work | ≈ 682 / ≈ 121 s; non-GPU ≈ 31 s | estimated | perf-model-estimated-001, PERFORMANCE-MODEL §1–2 |
| Code-attributable Study C → A4 GPU gain | ≤ 64 s; residual ≈ 244.5 s not explained | estimated | perf-model-estimated-001 |
| Delivery overlap | frames 7.5 s; + setup 15.2 s; everything ≤ 18.8 s (2.3%) | estimated | perf-delivery-model-001 |
| Workspace render estimate | leave-one-shot-out 14.9% (worst −19.5% / +58.4%); round one 34.9% (worst 154%) | estimated | lab-estimate-loso-001 |
| Needed for 600 s / 300 s | 233.9 s (28.0%) / 533.9 s | projected | perf-model-projected-001 |
| #1 lupine pattern | 0 / 15.9 / 15.9 s | projected | perf-model-projected-001 |
| #2 pipelining; #3 fixed overhead | 3.9 / 6.3 / 7.9 s; 0 / 7.6 / 11.3 s | projected | perf-model-projected-001, ROADMAP |
| #4 tile shading | 34.1 / 61.4 / 102.3 s | projected | perf-model-projected-001 |
| #5 fresh-cell budget | 11.1 / 12.9 / 23.8 s | projected | perf-model-projected-001 |
| #6 resolve bandwidth | 13.6 / 27.3 / 47.7 s | estimated | PERFORMANCE-MODEL §5 |
| #8 MSAA coverage | 68 / 171 / 273 s | hypothesized | PERFORMANCE-MODEL §5 |
| Roadmap total, #1–#6 | ≈ 702.5 s (mid) | projected | ROADMAP §3 |
| With #8 (low–mid) | ≈ 532–634 s | projected on a hypothesized item | ROADMAP §3 |
| Every GPU cost of the patches and every Metal compile | — | requires-apple-silicon | MacValidation/ |

## Progress against the success criteria (brief §26)

| Criterion | Status | What exists |
|---|---|---|
| Faster cinematic rendering | projected only; nothing demonstrated | No M1 Pro time was measured or saved. Lupine pattern ≈ 15.9 s and roadmap ≈ 703 s (mid) are projections. |
| Higher visual fidelity | measured (cloud CPU, against hypothesized references) | Bubble candidate2, leaf, falls volume, ridge-core and lupine prefilter are closer to their references by the metrics above; none is integrated or seen at 4K. |
| More physically convincing environments | measured diagnostics (cloud CPU) | Terrain depressions (49%), atmosphere LUT error, leaf 5.3× mismatch, camera jerk; references are models, not footage. |
| Better GPU efficiency | nothing yet | The per-sample diagnosis (≈ 682 s) is estimated; the GPU split waits for perf/60. |
| Better memory utilization | nothing yet | Peak memory was not measured. The 928 MB vertex buffer is measured; the −66 MB of roadmap #6 is estimated. |
| More intelligent sampling | measured (cloud CPU fixture) | `prog` at 40 spp ≥ engine-44 in 3 seeds and in motion; worse under the Forest lens. Unverified at 4K (perf/55). |
| Improved rendering architecture | analysis only | Audit, performance model and the EB Hybrid outline (ROADMAP §4); nothing integrated. |
| Reproducible performance measurements | tooling built; cloud history only | A-B-B-A harness, strict A4 gate, `Lab/history.jsonl` (3 cloud entries); no Mac run. |
| Automated quality verification | measured (cloud) | 18 suites (17 pass, 1 skipped in quick mode), evidence validation 52/0, `film_metrics` within 2e-5 dB. |
| A functional rendering research environment | measured (cloud) | Metrics, evidence validator, sweep runner, regression history, dashboard, `ebref`. |
| A clear path toward native integration | written; not validated | Ordered integration list with gate stages; the Mac package has only had a Linux dry run. |
| A professional creative workspace prototype | prototype; structure tested only | Ten workspace panels, 49 structural tests, CPU preview frames; no pixel review (lab/35). |
| An increasingly capable independent rendering engine | CPU tools only | `ebref` reference tracer and the workspace CPU renderer; the native engine is unchanged. |

## Integrity corrections

Round one overstated several results. Advisor review 2 ([ADVISOR-2.md](ADVISOR-2.md)) flagged
them, and the round-two handoffs corrected them. The round-one evidence records are kept; each
carries a `corrections` block or is superseded by a -002 record.

| Round one said | Round two says | Where |
|---|---|---|
| Lupine: "a one-expression change; Halton 32 beats engine-44 on every metric; saves 48–68 s" | The winner is the multi-line `prog` pattern. The one-expression R2 loses at 32 (PSNR 36.97 vs 37.94, max 0.711 vs 0.660). SSIM was never computed for Halton-32; with it, prog-32 loses SSIM in all 3 seeds. The supported budget is 40 spp, so the projection is **≈ 15.9 s**. Round one's "48–68 s" was 47.6–67.5 s. | perf-sampling-lupine-001 `corrections`, -002, ROADMAP #1 |
| "≥ 245 s unexplained (load/power)" | Not explained by recorded still deltas; load or power is likely but unverified. The better evidence is the GPU span: 533–539 vs 772 ms per frame, while paired stills are 1.7–1.8% apart. | AUDIT §1.4, PERFORMANCE-MODEL §4 |
| One mixed-label `perf-model-001` | Split into `-historical-001`, `-estimated-001` and `-projected-001` | Evidence/ |
| Disocclusion 47–88% | 51–88% (river-like 51%) | perf-disocclusion-001 `corrections` |
| Low-risk items + tile path reach ≈ 656 s | ≈ 703 s (mid) | ROADMAP §3 |
| Waterfall: "RMSE 0.178 → 0.147; current has ~70% more fine power" | That reference (128 spp) was noise-dominated. Against 768 spp: RMSE 0.173 → 0.141, mostly top-band brightness. The candidate is farther on 4 of 15 metrics. The "~70%" was 63% by round one's own numbers and far too low: the current shading has ≥ 238% more. | realism-waterfall-sheet-002 |
| Bubble candidate core 0.98× exact | Scene only. On the close-up it regresses (0.887 vs current 0.919). Candidate2 fixes both views (0.984 / 0.986). | realism-bubble-002, `bubble-lens-2.patch` |
| Workspace estimate "reproduces A4 within 0.8%" | That check was in-sample, with the slope set by one shot. Leave-one-shot-out gives 14.9% (worst +58%). The round-one fit had 34.9% (worst 154%). | lab-estimate-loso-001 |
| Implicitly, that Linux could stand in for Mac water output | **Water hash mismatch.** The unmodified solver on Linux gives `e191b5b2…`, not the Mac's `49b1d198…`. Linux flow files are not reusable; only a Mac-made `flow.bin` can pass the strict gate. | perf-water-solver-001, MacValidation §5 |
| README label table without `historical-derived` | Added (commit b238b1a) | README.md |

Two errors were found and fixed by the agents themselves:

- **Realism.** Two ebref estimator bugs (an RR weight inflation, and a tight majorant combined
  with chromatic absorption). A 26% horizon error in the first sky-view mapping. A biased first
  lupine noise prefilter.
- **Lab.** The template cameras faced walls and went underground; this was found by the CPU
  renderer.

## Dropped, and who ran

- **Pixel review of the workspace was dropped.** Playwright's browser download host is disabled
  in this environment, and the lead decided not to try other downloads (ADVISOR-2). No
  screenshots were taken or fabricated. The jsdom smoke test checks structure only. Mac stage
  `lab/35-workspace-screenshots.sh` covers the pixel review.
- **Which models ran.**
  - The lead and integrator was Opus 5.5.
  - The perf, realism and lab/workspace workers ran on Opus.
  - Both advisor reviews (ADVISOR-1, ADVISOR-2) and the review loop ran on Opus.
  - The requested Fable advisor was unavailable in this environment and did not run.
