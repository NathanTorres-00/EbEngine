# Realism agent hand-off (2026-12-30)

Owner dirs: Research/, Reference/, Lighting/, Materials/, Simulation/, Shaders/Look/,
MacValidation/stages/realism/, Experiments/realism/, Evidence/realism-*. Nothing outside
native/CloudResearch was edited; native/Phase6731 and Phase673 untouched (changes are patch files).
No git state was changed. Large outputs live in `Experiments/realism/out/` (ignored by
`Experiments/realism/.gitignore`; `Reference/.gitignore` ignores build/out).

## What was done (all numbers measured on the Linux cloud CPU unless labelled)

| # | Deliverable | Evidence | Key result |
|---|---|---|---|
| 1 | `Reference/ebref.h` CPU reference path tracer + 14 test groups | realism-reference-001 | Deterministic for any thread count; two estimator bugs found and fixed with regression tests (RR weight inflation; tight majorant with chromatic absorption) |
| 2 | Waterfall central ridge: profiles, plots, decoupled design | realism-waterfall-ridge-001 | Gaussian envelope ridge index 0.60, inner-sheet coverage 0.51 -> <= 0.01 with mass-conserving bank profile (total flow ratio 1.0002) |
| 3 | Waterfall strand look: production geometry port vs volumetric reference | realism-waterfall-sheet-001 | Current has ~70% more fine lateral power and ~30% more fine contrast than the volume; candidate removes strands, RMSE 0.178 -> 0.147, but is smoother than the reference and lacks spray glow |
| 4 | Bubbles: exact tracer vs ports, corrected shader | realism-bubble-001 | Dark bead = lost exit-to-background water path: core G/R 1.26 vs exact 1.91; candidate 1.90; in-bubble RMSE 0.119 -> 0.069 |
| 5 | Lupine petal variance and prefiltering | realism-lupine-001 | Texture is resolved at the 4K macro footprint (0.27% noise at 44 spp): prefiltering cannot cut the hero samples. LOD fade shifts distant petals +9.8%; candidate < 0.3% and 1-2 spp suffice beyond 0.8 mm |
| 6 | Atmosphere LUTs (Hillaire 2020) vs brute force + Metal candidate | realism-atmosphere-001 | Sun 22 deg mean 4.5% / max 12% vs Monte Carlo; engine haze ~120-500x clear air (scale proxy) |
| 7 | Research/SURVEY.md | - | Sources read, pursue/park/reject, licences |

Write-ups: Reference/README.md, Simulation/waterfall/README.md, Materials/bubble/README.md,
Materials/lupine/README.md, Lighting/atmosphere/README.md. Milestones: Experiments/realism/NOTES.md.

## Patches (candidates; apply to a copy, never to native/Phase6731 in place)

All apply cleanly in this order from the repo root (`patch -p1` or `git apply`):
1. `Simulation/waterfall/patches/ridge-core.patch` (Core/Cascade.h, Core/Life.h)
2. `Shaders/Look/waterfall-sheet.patch` (Valley.metal; supersedes `ridge-veil.patch` — use one of them)
3. `Shaders/Look/bubble-lens.patch` (River.metal bubbleRay + helpers, Valley.metal bubble ring)
4. `Shaders/Look/lupine-prefilter.patch` (Valley.metal petal branch, dfdx/dfdy at the top of valleySurface)
The patched Core compiles on Linux (clang, -DEB_CREST -DEB_OPTICS, Geometry/shim). **None of the Metal
has been compiled** (requires-apple-silicon); it was written to match the surrounding code.
`Lighting/atmosphere/atmosphere.metal` is standalone and not wired in.

## Mac validation

`MacValidation/stages/realism/{10-waterfall-ridge,20-bubble-lens,30-waterfall-sheet,40-lupine-prefilter,50-atmosphere}.sh`
(+ `common.sh`, sourced). Each re-runs its CPU study with hard numeric gates, then compile-checks the
concatenated Metal source exactly as `Lab/Renderer.swift reload()` builds it (mask 8388544, STAGE 12) with
`xcrun metal`, alone and combined; `EB_REALISM_RENDER=1` additionally builds a separate app inside the
temporary tree for a side-by-side review (visual acceptance is a human review; the images are expected
to differ from Study C). On Linux the scripts run the CPU gates and print SKIP for the Metal steps.
Outputs default to `Experiments/realism/out/macvalidation` (set `EB_VALIDATION_OUT` to redirect).
Needs on the Mac: clang++, python3 with numpy, Pillow, matplotlib, `patch`.

## Exact commands

```sh
cd /home/user/ebengine
native/CloudResearch/Reference/build.sh test                         # ~5 s build+tests
native/CloudResearch/Simulation/waterfall/build.sh                   # port binaries (needs Geometry/shim)
python3 native/CloudResearch/Simulation/waterfall/ridge.py           # seconds
python3 native/CloudResearch/Simulation/waterfall/sheet_study.py     # ~3 min (reference 128 spp, 256x144, 2 cores)
EB_SEED=99 native/CloudResearch/Experiments/realism/out/bin/falls_ref \
  native/CloudResearch/Experiments/realism/out/falls/refhalf-seed99 128 2 256 144   # noise floor, ~3 min
python3 native/CloudResearch/Materials/bubble/analyze.py             # ~1 min
python3 native/CloudResearch/Materials/lupine/analyze.py             # ~2 min
python3 native/CloudResearch/Lighting/atmosphere/analyze.py          # ~2.5 min
python3 native/CloudResearch/Lab/evidence.py validate
```
Python tests (discovered by Tests/run-all.sh): Simulation/waterfall/test_ridge.py, test_sheet.py (30 s),
Materials/bubble/test_bubble_study.py (9 s), Lighting/atmosphere/test_atmosphere.py (37 s, `.slow`);
C++ tests via Reference/run-tests.sh.

## Measured vs not

- Measured (cloud): every profile, error and variance number above; CPU wall times in each result.json
  (fixture costs, never GPU costs).
- Hypothesized: the aerated-sheet physics (aeration law, bubble radius 1.5 mm, g = .85, breakup
  statistics, spray densities), pool bed height/colour constants in the bubble patch, the atmosphere's
  scene-to-world distance scale. The volumetric waterfall is a physical *model*, not footage.
- Requires Apple silicon: Metal compilation, the film look, any GPU cost of the patches.

## Failed or limited, and why

- Waterfall candidate is too smooth and ~33% too dark against the reference: a raster cutout cannot do
  forward-scattered transmission of what is behind, the spray halo or the translucent sunlit crest.
- First volumetric references had fireflies (two ebref bugs, fixed) and a too-noisy 64 spp render;
  replaced by 256x144 at 128 spp with a second-seed noise floor.
- First sky-view mapping used the wrong horizon angle (26% horizon error; fixed, 0.3%).
- A first lupine noise prefilter (one-parameter fit) biased the macro footprint; replaced by a
  two-parameter fit switched on above half a cell and half-pixel filtering.
- ReSTIR's paper page was unreachable (outage redirect); its survey entry is from general knowledge.

## What the next agent should do

1. Run the five realism stages on the M1 Pro; fix any Metal compile errors (none were compiled here).
2. Build the volumetric falls/spray pass (froxels or a ray-marched density from `sheet_model.h`, shadowed by
   the cliff) — the measured gap of the raster candidate is volumetric.
3. Wire `atmosphere.metal` in with an art-directed distance scale; compare the distant-terrain colour.
4. Hand the lupine sample budget to DOF/indirect work (Perf agent's sampling study); keep the prefilter for
   wide shots.
5. Port ebref fixtures to EB Path once it has ray queries for spheres (exact bubbles in the underwater shot).
