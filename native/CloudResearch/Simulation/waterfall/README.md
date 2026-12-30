# Waterfall: central ridge and strand-like look

Two linked studies of the River Valley falls. Everything here is cloud CPU work on
Linux; the look on the film requires-apple-silicon (stages 10 and 30 in
[MacValidation/stages/realism](../../MacValidation/stages/realism/)).

| | Evidence | Patch |
|---|---|---|
| Central ridge | [realism-waterfall-ridge-001](../../Evidence/realism-waterfall-ridge-001/result.json) | [patches/ridge-core.patch](patches/ridge-core.patch) (Core) + [Shaders/Look/ridge-veil.patch](../../Shaders/Look/ridge-veil.patch) |
| Volume pass | [realism-falls-volume-001](../../Evidence/realism-falls-volume-001/result.json) | [Shaders/Look/falls-volume.metal](../../Shaders/Look/falls-volume.metal) (standalone) |
| Strand look | [realism-waterfall-sheet-001](../../Evidence/realism-waterfall-sheet-001/result.json), restated in [-002](../../Evidence/realism-waterfall-sheet-002/result.json) | ridge-core.patch + [Shaders/Look/waterfall-sheet.patch](../../Shaders/Look/waterfall-sheet.patch) (supersedes ridge-veil) |

## 1. Central ridge (measured)

`ridge.py` ports the lateral profiles (checked against the unmodified `Core/Cascade.h` to 2e-5
by `tools/cascade_dump.cpp`). One Gaussian, `exp(-.44 (x-7)^2)` (sigma 1.07 m across a 3.8 m
fall), drives the crest offset `+.021 flow`, the strand width `.032 (.78 + .48 flux)`, the tint
and the inner-sheet coverage `smoothstep(.008, .08, flux/|v|)`. Central excess (mean within
0.3 m of the centre over the mean 0.6-1.5 m out, minus one):

| Term | Current | Proposed |
|---|---|---|
| Discharge envelope | 0.60 | 0.00 |
| Inner-sheet coverage at 0.8 s | 0.51 | -0.01 |
| Crest offset (time mean) | 0.47 (3.7 mm bump) | -0.07 (natural modulation) |
| Strand half width | 0.09 | 0 |

The inner sheet is the largest contributor: as the sheet speeds up, `flux/|v|` drops below
the smoothstep threshold at the sides first, so only a central band stays covered.

Proposed (physical reasons in the patch comments): a flat-topped discharge with 0.46 m bank
contraction, normalised to the same total flow (ratio 1.0002, so `Tools/water.cpp` receives
the same mass); brink depth following critical flow, `y_b ~ q^(2/3)`, with the same mean
offset; sheet thickness `b = q/|v|` in metres (unit flow 0.159 m^2/s from the 1.62 m/s brink
velocity); opacity `1 - exp(-1.5 alpha / r * b)`; strand width and tint no longer follow flux.
Plots: `plots/ridge-profiles.png`, `plots/veil-opacity-{before,after}.png`.

## 2. Strand look (measured, against a hypothesized physical model)

- `port/falls_port.cpp` links the production geometry generator (`Core/Scene.cpp life()`,
  compiled unmodified with `-DEB_CREST -DEB_OPTICS`, `EB_VEIL=1`, against the Perf agent's
  `Geometry/shim`) and rasterises the 94,042 falls triangles with 16 film samples, depth test
  and the engine's hashed discard. Shading "current" ports the Valley.metal cutout branch and the
  shared lighting; "candidate" is the aerated-sheet shader of the patch.
- `src/falls_ref.cpp` renders the physically motivated sheet with `Reference/ebref.h`:
  heterogeneous medium (bubble clouds `sigma = 1.5 alpha / r`, detached packets, spray, impact
  mist), sun NEE through the medium, River Valley sky, same cliff/pool backdrop and camera.
  2 cm voxelisation with exact majorant grid (0 violations).
- `src/sheet_model.h` holds the shared model: aeration 0.01 -> 0.34, Lagrangian breakup noise in
  (x, birth time) so features stretch with the fall speed, holes opening with age.

Result at 256x144 (ports box-downsampled from 512x288; reference 128 spp, noise floor from a
second seed):

| | lateral power < 4 px | fine contrast | falls RMSE vs ref | middle-band luminance |
|---|---|---|---|---|
| current | 0.17 | 0.230 | 0.178 | 0.197 |
| candidate | 0.05 | 0.185 | 0.147 | 0.210 |
| reference (denoised) | 0.10 | 0.178 | - | 0.314 |

Reading (round one; corrected in §2b): the current look has ~~~70%~~ 63% (by these numbers; the noise
correction behind 0.10 is biased, see §2b) more fine lateral power and ~30% more fine contrast than
the volumetric sheet (the 150/m and 390/m fibre noise, the 1.9x normal kick and the stacked
ribbons). The candidate removes the strands and is closer in tone and error, but it is now
*smoother* than the reference (half its fine power) and still ~33% too dark: the raster cannot
produce the spray halo, the forward-scattered (g = .85) transmission of what is directly behind,
or the glow of the sunlit crest. Those need a volume pass (see Research/). The difference from
Study C is intentional.

## 2b. Round-two restatement (every metric; Evidence/realism-waterfall-sheet-002)

The advisor review found that the round-one summary reported only the metrics that favour the candidate.
Restated here in full against the **converged 768 spp reference** of the reference set
(Reference/refs, `falls`: two independent halves of 3 x 128 spp, seeds [2027, 2029, 2031] and [99, 101, 103]).
Round one's 128 spp reference is the seed-2027 chunk, bit-identical: its numbers reproduce exactly
(`errors.*.vs_round_one_128spp`). The reference remains a **hypothesized** volumetric model (sheet_model.h), not
footage: "closer to the reference" means closer to that model.

Reference noise floor (measured, falls crop): half-vs-half PSNR 35.4 dB, rms noise
0.0215 of the converged mean (0.0526 for one 128 spp chunk, which is what
round one compared against); the noise alone has fine contrast 0.064.

| metric | current | candidate | reference | noise-corrected [90% row bootstrap] | half A - half B | closer |
|---|---|---|---|---|---|---|
| share_lt4px | 0.168 | 0.046 | 0.050 | 0.010 [0.004, 0.014] | 0.109 | candidate (candidate) |
| share_4to16px | 0.468 | 0.251 | 0.407 | 0.409 [0.328, 0.461] | 0.011 | current (undetermined within the reference's noise interval) |
| share_ge16px | 0.364 | 0.703 | 0.543 | 0.581 [0.527, 0.665] | 0.120 | candidate (undetermined within the reference's noise interval) |
| gradient_anisotropy | 3.263 | 0.850 | 2.607 | 2.685 [2.417, 3.285] | 0.141 | current (current) |
| fine_contrast | 0.230 | 0.185 | 0.196 | 0.185 | 0.025 | candidate |
| column_ridge_index | 0.120 | 0.077 | 0.023 | - | 0.000 | candidate |
| top_mean_luma | 0.197 | 0.286 | 0.366 | - | 0.001 | candidate |
| top_std_luma | 0.095 | 0.159 | 0.159 | - | 0.003 | candidate |
| top_b_over_r | 1.306 | 1.130 | 1.242 | - | 0.004 | current |
| middle_mean_luma | 0.197 | 0.210 | 0.314 | - | 0.000 | candidate |
| middle_std_luma | 0.052 | 0.034 | 0.046 | - | 0.008 | current |
| middle_b_over_r | 1.549 | 1.460 | 1.448 | - | 0.003 | candidate |
| bottom_mean_luma | 0.205 | 0.237 | 0.304 | - | 0.000 | candidate |
| bottom_std_luma | 0.058 | 0.052 | 0.048 | - | 0.007 | candidate |
| bottom_b_over_r | 1.534 | 1.462 | 1.456 | - | 0.002 | candidate |

| error vs reference (falls crop) | current | candidate |
|---|---|---|
| linear RMSE | 0.173 | 0.141 |
| RMSE, noise removed in quadrature | 0.172 | 0.140 |
| PSNR / SSIM (luma) | 22.86 dB / 0.604 | 24.61 dB / 0.732 |
| top-band luma RMSE | 0.226 | 0.182 |
| top-band luma RMSE, band mean removed | 0.149 | 0.163 |
| middle / bottom luma RMSE, mean removed | 0.068 / 0.075 | 0.057 / 0.072 |

What changes from round one:

- The candidate is **farther** from the reference on the 4-16 px band, on gradient anisotropy (robustly, outside the
  bootstrap interval), on the top-band blue/red ratio and on the middle-band luminance spread. On the >=16 px band the
  bootstrap interval cannot decide (round one's raw 128 spp reference made the candidate look farther there).
- The RMSE gain (0.173 -> 0.141) is mostly the brighter top band. With each band's mean removed the candidate is
  *worse* in the top band (0.149 -> 0.163) and only slightly better below.
- "~70% more fine power" was 63% by round one's own numbers, and it was **too low**: most of the fine power in round
  one's 128 spp reference was Monte Carlo noise, and its per-bin clipped noise correction was biased upward (unit
  test `test_sheet_r2.py`). Against the converged reference the sub-4 px share is 0.050 raw
  and 0.010 noise-corrected (90% interval 0.004-0.014); current's 0.168 is at least
  238% more (bound against the raw share). The candidate's 0.046 is close to the raw value.

Physical reading (unchanged in direction): the current look's vertical fibres (150/m and 390/m noise, 1.9x normal
kick, stacked ribbons) put far more fine, strongly vertical structure in the falls than a forward-scattering aerated
volume does; the candidate removes the fibres but over-smooths (anisotropy 0.85, i.e. no vertical streaking, against
the model's ~2.7) and makes the crest bluer-white. A raster sheet cannot carry streaks that come from volumetric
breakup; §3 measures a volume pass instead.

## 3. Volume pass for the falls and spray (round two; Evidence/realism-falls-volume-001)

`src/falls_volume.cpp` is a CPU prototype of a real-time-style volume pass, and
[Shaders/Look/falls-volume.metal](../../Shaders/Look/falls-volume.metal) its Metal form (not compiled here;
[stage 60](../../MacValidation/stages/realism/60-falls-volume.sh)). It shares the density field with the reference
(`src/falls_field.h`, extracted unchanged from falls_ref.cpp: the reference output is byte-identical), so this
measures the **lighting approximation only**; an engine version needs a GPU density built from the Cascade/Life flow.

Model (no parameter fitted to the reference): per frame, optical depth to the volume boundary along 26 directions on an
8 cm grid and towards the sun on the 4 cm grid; per cell, a source = unscattered surroundings (phase integrated over
each of 26 solid-angle cells, quadrature normalised) + the multiply scattered field carried along each direction with
weight (1 - exp(-tau)); that field uses normalised diffusion weights D = 1 / (2/3 + (1 - g) tau) over the directions and
the sun, i.e. the two-stream interior of a conservative slab with the standard 2/3 extrapolation distance. It passes a
furnace test exactly (uniform surroundings give 1.0; `test_volume.py`). The camera march reads one RGBA texture
(source + density) per h/2 step.

| variant | RMSE | SSIM | top | middle | bottom | aniso. | <4 px | 4-16 px | >=16 px | fine c. | mid B/R | CPU s/frame |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| reference (768 spp) | - | - | 0.366 | 0.314 | 0.304 | 2.607 | 0.050 | 0.407 | 0.543 | 0.196 | 1.448 | - |
| diffusion-grid-4cm | 0.075 | 0.908 | 0.387 | 0.348 | 0.344 | 2.358 | 0.021 | 0.541 | 0.438 | 0.137 | 1.569 | 7.2 |
| diffusion-grid-2cm | 0.074 | 0.910 | 0.384 | 0.352 | 0.345 | 2.574 | 0.016 | 0.637 | 0.347 | 0.140 | 1.573 | 88.3 |
| diffusion-grid-8cm | 0.080 | 0.886 | 0.389 | 0.343 | 0.339 | 1.665 | 0.024 | 0.300 | 0.676 | 0.127 | 1.571 | 1.3 |
| diffusion-sample-4cm | 0.075 | 0.906 | 0.385 | 0.350 | 0.344 | 1.953 | 0.024 | 0.543 | 0.433 | 0.133 | 1.553 | 13.3 |
| octave-1 | 0.352 | 0.024 | 0.003 | 0.003 | 0.004 | 0.746 | 0.073 | 0.436 | 0.491 | 0.758 | 1.757 | 12.8 |
| octave-4 | 0.305 | 0.225 | 0.046 | 0.038 | 0.048 | 2.151 | 0.033 | 0.447 | 0.520 | 0.378 | 1.645 | 21.2 |
| octave-8 | 0.286 | 0.314 | 0.069 | 0.054 | 0.065 | 2.196 | 0.029 | 0.439 | 0.532 | 0.313 | 1.629 | 29.0 |
| octave-4-axis6 | 0.292 | 0.286 | 0.061 | 0.050 | 0.057 | 1.978 | 0.033 | 0.379 | 0.588 | 0.300 | 1.941 | 5.7 |
| raster-current | 0.173 | 0.604 | 0.197 | 0.197 | 0.205 | 3.263 | 0.168 | 0.468 | 0.364 | 0.230 | 1.549 | - |
| raster-candidate | 0.141 | 0.732 | 0.286 | 0.210 | 0.237 | 0.850 | 0.046 | 0.251 | 0.703 | 0.185 | 1.460 | - |

Reading:

- **Octave (Wrenninge) multiple scattering fails here**: the sheet is optically thick (tau ~ 20-45), almost conservative
  (albedo 0.9996) and forward scattering (g .85), so single scattering and 4-8 octaves keep only 1-20% of the light
  (furnace: 0.06 minimum). Kept as a measured failure.
- The diffusion volume pass halves the raster candidate's RMSE (0.075 vs 0.141), gets the band
  means within +6/+11/+13% (too bright: the diffusion weights over-feed the interior) and restores vertical structure
  (anisotropy 2.36 vs reference 2.61, raster candidate 0.85). It is farther than the raster candidate on: share_lt4px, fine_contrast, top_std_luma, middle_std_luma, middle_b_over_r, bottom_std_luma, bottom_b_over_r
  (fine structure and spread: the 4 cm grid smooths sub-4 px detail; middle/bottom B/R +8%/+8%: the absorption path inside the
  diffuse field is ignored).
- Grid: 2 cm adds little (0.074) at 12x the cost; 8 cm loses vertical structure (anisotropy 1.66).
- Cost (measured, one cloud CPU core, whole 256x144 frame including the per-frame grids): 7.2 s (median of 5).
  Estimated GPU work per frame for this 4.3 x 3.9 x 3.1 m box: 121 M density fetches for the 26-direction depths,
  33 M for the sun, 22 M coarse-tau reads for the source, then 86 steps (1 fetch each)
  per camera ray through the box. The GPU time is requires-apple-silicon. The water moves 7 cm (1.7 fine cells) per
  frame at the lip, so the depths must be rebuilt every frame unless a lower update rate is shown to hold (untested).
- The visible difference from the current look is physical: no fibres, a soft white-blue sheet that darkens towards its
  thick centre, light leaking through thin breakup holes, and a faint halo of spray at the banks and the pool.

Two ebref bugs were found on this fixture and fixed with regression tests: Russian roulette
divided by a capped 0.95 survival and inflated long paths in conservative media (fireflies up
to 3,400), and a tight majorant with chromatic absorption made weighted delta tracking unstable
(10% majorant slack now).

## Reproduce

```sh
native/CloudResearch/Simulation/waterfall/build.sh       # port binaries (needs Geometry/shim)
native/CloudResearch/Reference/build.sh test             # reference + fixtures + tests
python3 native/CloudResearch/Simulation/waterfall/ridge.py
python3 native/CloudResearch/Simulation/waterfall/sheet_study.py   # ~3 min reference render
python3 native/CloudResearch/Reference/refs/make_refs.py falls    # round two: both reference halves (~6 min)
python3 native/CloudResearch/Simulation/waterfall/sheet_study.py --r2   # restatement (seconds)
python3 native/CloudResearch/Simulation/waterfall/volume_study.py      # volume pass, ~5 min on 1 core
EB_SEED=99 native/CloudResearch/Experiments/realism/out/bin/falls_ref \
  native/CloudResearch/Experiments/realism/out/falls/refhalf-seed99 128 2 256 144  # noise floor
python3 -m unittest discover -s native/CloudResearch/Simulation/waterfall
```
