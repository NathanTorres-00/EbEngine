# Waterfall: central ridge and strand-like look

Two linked studies of the River Valley falls. Everything here is cloud CPU work on
Linux; the look on the film requires-apple-silicon (stages 10 and 30 in
[MacValidation/stages/realism](../../MacValidation/stages/realism/)).

| | Evidence | Patch |
|---|---|---|
| Central ridge | [realism-waterfall-ridge-001](../../Evidence/realism-waterfall-ridge-001/result.json) | [patches/ridge-core.patch](patches/ridge-core.patch) (Core) + [Shaders/Look/ridge-veil.patch](../../Shaders/Look/ridge-veil.patch) |
| Strand look | [realism-waterfall-sheet-001](../../Evidence/realism-waterfall-sheet-001/result.json) | ridge-core.patch + [Shaders/Look/waterfall-sheet.patch](../../Shaders/Look/waterfall-sheet.patch) (supersedes ridge-veil) |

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

Reading: the current look has ~70% more fine lateral power and ~30% more fine contrast than
the volumetric sheet (the 150/m and 390/m fibre noise, the 1.9x normal kick and the stacked
ribbons). The candidate removes the strands and is closer in tone and error, but it is now
*smoother* than the reference (half its fine power) and still ~33% too dark: the raster cannot
produce the spray halo, the forward-scattered (g = .85) transmission of what is directly behind,
or the glow of the sunlit crest. Those need a volume pass (see Research/). The difference from
Study C is intentional.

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
EB_SEED=99 native/CloudResearch/Experiments/realism/out/bin/falls_ref \
  native/CloudResearch/Experiments/realism/out/falls/refhalf-seed99 128 2 256 144  # noise floor
python3 -m unittest discover -s native/CloudResearch/Simulation/waterfall
```
