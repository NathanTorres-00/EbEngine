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

---

# Round two (2026-12-30)

Same ownership and rules; nothing outside native/CloudResearch was edited (Phase6731/Phase673 untouched, changes are
patch files); no git state changed. All numbers are measured on the Linux cloud CPU unless labelled; the scenes the
references render are **hypothesized physical models**, not footage.

## Corrections to round one (ADVISOR-2)

| Round-one claim | Restated | Evidence |
|---|---|---|
| Waterfall: candidate removes strands, "RMSE 0.178 -> 0.147", current "~70% more fine lateral power" | Against the converged 768 spp reference the candidate is closer on 11/15 structure/tone metrics and **farther on the 4-16 px band, gradient anisotropy (robust), top-band B/R and middle-band spread**; >= 16 px undetermined within noise. RMSE 0.173 -> 0.141 is mostly top-band brightness (mean-removed top-band RMSE 0.149 -> 0.163, worse). "~70%" was 63% by round one's numbers and was **too low**: round one's 128 spp reference was noise-dominated and its clipped noise correction biased up; current has >= 238% more sub-4 px share than the reference. Reference noise floor reported (35.4 dB half-vs-half in the crop). | realism-waterfall-sheet-002, Simulation/waterfall/README.md §2b |
| Bubble: candidate core 0.98x exact | Scene only. **Close-up regression**: core 0.887 vs current 0.919 (exact 1.0). Cause: diverging ball lens (f = -1.5a), 91% of close-up core exits off-screen, fallback to the darker patch straight behind. **candidate2** (wide stencil at the nearest on-screen point) core 0.984 close-up / 0.986 scene, RMSE better than round one in both; insensitive to its spread over .12-.32 | realism-bubble-002, Materials/bubble/README.md, Shaders/Look/bubble-lens-2.patch |

Round-one evidence files are kept as written; -002 files supersede their summaries.

## New work

| # | Deliverable | Evidence | Key result |
|---|---|---|---|
| 2 | Reference set `Reference/refs/` (manifest, make_refs.py, test_refs.py, previews) | realism-reference-set-001 | Criterion: half-vs-half PSNR of two fixed-seed halves >= per-fixture threshold. lupine-petal 58.4 dB (>= 50), bubble-closeup 48.2 (>= 45), bubble-scene 55.6 (>= 45), falls 38.5 (>= 38, 768 spp). All re-render byte-identically |
| 3 | Volume pass: `Simulation/waterfall/src/falls_volume.cpp`, `volume_study.py`, `Shaders/Look/falls-volume.metal`, stage 60 | realism-falls-volume-001 | Normalised-diffusion source (furnace-exact, nothing fitted): falls RMSE 0.075 vs raster candidate 0.141, bands +6/+11/+13% bright, anisotropy 2.36 vs 2.61; Wrenninge octaves fail (keep 1-20% of the light). 7.2 s/frame on one cloud core (not GPU) |
| 4 | Leaf: `Materials/leaf/` (ebref lamina vs Valley and Transport ports), `leaf-transmission.patch`, `-angular.patch`, stage 70 | realism-leaf-001 | **Engine's raster and path-traced leaf transmittances differ 5.3x** (green 0.242 vs 0.046; lamina 0.078); raster yellower and near-Lambertian at grazing (0.85 vs 0.38). Candidate rel. RMSE 0.13/0.23/0.29 vs 1.86/2.19/3.25 |
| 5 | Terrain: `Simulation/terrain/` (groundY via Scene.cpp, erosion reference, `patches/erosion-bake.patch`) | realism-terrain-001 | 49% of the far terrain lies in closed depressions (3.4% pits); erosion removes them but its change is mostly basin infill (2.53 of 2.88 m); slope-area concavity not determinable. Bake 1.6 s |
| 6 | Cinematography: `Simulation/camera/` (audit, exposure_cuts.py, `expedition-smooth.patch`, stage 80) | realism-camera-001 | Dive smoothstep jerk step 22 m/s^3 (smootherstep 9.2); EB_INSERT Branches bobs with ground relief (jerk 67 -> 20 with a +-0.5 m ground mean); EB_INSERT Dew linear focus ramp; hidden cut in EB_INSERT Dive; DOF = thin lens minus s/(s-f) (-5.4% at the lupine focus); lupine background blur 74 px with 44 passes -> copies 11 px apart. Exposure fixed; cut continuity needs a film (stage 80) |

## Patches (apply to a copy, in this order; all apply together, checked)

1. `Simulation/waterfall/patches/ridge-core.patch` (Core) 2. `Simulation/terrain/patches/erosion-bake.patch` (Core, optional
asset; Core with 1+2 compiles on Linux) 3. `Shaders/Look/waterfall-sheet.patch` 4. `Shaders/Look/bubble-lens-2.patch`
(**supersedes bubble-lens.patch**) 5. `Shaders/Look/lupine-prefilter.patch` 6. `Shaders/Look/leaf-transmission.patch`
7. `Shaders/Look/leaf-transmission-angular.patch` (optional; every thin transmitter) 8. `Simulation/camera/expedition-smooth.patch`
(Swift). Standalone, not wired: `Shaders/Look/falls-volume.metal`, `Lighting/atmosphere/atmosphere.metal`.
**No Metal or Swift was compiled** (requires-apple-silicon).

## Mac validation

Stages 10-50 as before (20 now uses bubble-lens-2.patch and gates candidate2 in both views), plus
`60-falls-volume.sh`, `70-leaf.sh`, `80-camera.sh` (set `EB_FILM=<1,440-frame film>` for the exposure-at-cuts gate).
Each runs its CPU gates on Linux and prints SKIP for the Metal/Swift steps.

## Exact commands

```sh
cd /home/user/ebengine
native/CloudResearch/Reference/build.sh test
native/CloudResearch/Simulation/waterfall/build.sh && native/CloudResearch/Simulation/terrain/build.sh
python3 native/CloudResearch/Reference/refs/make_refs.py            # falls chunks ~3-7 min each on 2 cores
python3 native/CloudResearch/Reference/refs/make_refs.py --check
python3 native/CloudResearch/Simulation/waterfall/sheet_study.py --r2
python3 native/CloudResearch/Simulation/waterfall/volume_study.py   # ~5 min, 1 core
python3 native/CloudResearch/Materials/bubble/analyze.py            # writes realism-bubble-002
python3 native/CloudResearch/Materials/leaf/analyze.py              # ~40 s
python3 native/CloudResearch/Simulation/terrain/terrain_study.py    # ~25 s
python3 native/CloudResearch/Simulation/camera/camera_audit.py
python3 native/CloudResearch/Lab/evidence.py validate                # 52 checked, 0 failed
```
New tests (all pass): Simulation/waterfall/test_sheet_r2.py, test_volume.py; Simulation/terrain/test_terrain.py;
Simulation/camera/test_camera.py; Materials/leaf/test_leaf.py; Reference/refs/test_refs.py; Materials/bubble
test_bubble_study.py gained the close-up gate.

## Measured vs not; failed or limited

- Hypothesized: the leaf lamina targets (typical published spectra integrated by hand) and its scattering thickness
  (chosen by a scan), the erosion parameters, all sheet_model.h physics, sensor size for f-number equivalents.
- Failed and kept: Wrenninge octaves for the falls; the 6-axis optical depth (Jensen gap for a thin sheet); first
  diffusion variant without the phase-quadrature normalisation (furnace 0.71-1.00); the terrain Flint fit (R2 < .05).
- Timings in realism-bubble-002 were taken while other workers loaded the cores (scene max 6.8 s vs median 5.1 s) and
  include the extra candidate2 variant; falls chunk times vary 157-416 s for the same work.
- Exposure across cuts is not measured (no film frames here).

## What the next agent should do

1. On the M1 Pro: run stages 10-80; fix compile errors (nothing was compiled); review looks side by side.
2. Decide whether the leaf raster/path-tracer mismatch is a bug (almost certainly) and whether the raster's brighter
   backlight is an art choice; apply the energy half of leaf-transmission.patch at least to Transport or Valley so they agree.
3. Falls volume: port sheet_model.h to a GPU density kernel driven by the Cascade/Life flow, measure the four kernels'
   GPU time, and test a lower update rate for the 26-direction depths; fix the +6-13% brightness (absorption inside the
   diffuse field, finer directional grid).
4. Terrain: implement a breaching (carving) variant and look-review the far range.
5. Camera: run exposure_cuts.py on filmE3; list the EB_INSERT Dive cut; consider ray-based DOF or a gather blur for the lupine background.
