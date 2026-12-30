# Terrain: ground shape vs fluvial erosion (round two)

Evidence: [realism-terrain-001](../../Evidence/realism-terrain-001/result.json) (measured; the erosion model is a
hypothesized landscape-evolution model, not survey data). Candidate Core patch:
[patches/erosion-bake.patch](patches/erosion-bake.patch) (compiles on Linux with the shim; `test_terrain.py` checks that
the patched `groundY` reproduces the bake).

## Method

- `tools/terrain.cpp` links the production `Scene.cpp` (unmodified, Perf agent's `Geometry/shim`) and samples
  `groundY` = `Alpine.h land()`. The study grid is 1024 x 1024 m at 4 m, box-filtered from 1 m samples (land() has 1 m
  detail that would alias). Only the far terrain (`far >= 1` in land()) is analysed: the valley corridor is art-directed.
- Reference: detachment-limited stream power E = K A^m S with m = .5 (concavity .5, mid of the observed .35-.6), the
  implicit O(n) solver of Braun & Willett (2013), priority-flood depression filling (Barnes et al. 2014) every step, and
  linear hillslope diffusion; K dt = 2e-4, D dt = 0.02 m^2 per step; 25 / 100 / 400 steps.
- Statistics: slope distribution, interior pits (strict local minima), closed-depression area (cells raised > 5 cm by a
  priority flood), hypsometric integral, D8 slope-area fit (Flint), correlation of the Laplacian with log drainage area.

## Results (far terrain, 55794 cells)

| terrain | slope p50 / p90 / p99 deg | pits | closed-depression area | hypsometric | Flint theta | corr(lap, log A) | mean change |
|---|---|---|---|---|---|---|---|
| engine | 32.9 / 54.8 / 66.6 | 3.40% | 0.488 | 0.37 | -0.01 (R2 0.00) | 0.34 | - |
| eroded 25 | 16.0 / 48.9 / 63.4 | 0.73% | 0.000 | 0.38 | 0.34 (R2 0.02) | 0.27 | 2.64 m (infill 2.53) |
| eroded 100 | 14.6 / 46.0 / 60.7 | 0.56% | 0.000 | 0.39 | 0.47 (R2 0.05) | 0.28 | 2.88 m (infill 2.53) |
| eroded 400 | 12.3 / 38.2 / 52.6 | 0.26% | 0.000 | 0.41 | 0.24 (R2 0.02) | 0.33 | 3.44 m (infill 2.53) |

1. **About half of the far terrain (49%) lies in closed depressions** (mean depth 5.2 m), and 3.4% of
   cells are pits. Fluvial terrain drains: water must leave every basin. This comes from the ridged multifractal `sum`
   (closed basins by construction) and the `gully` term, which is a warped noise channel, not a flow path.
2. The erosion model removes them (closed-depression area 0 after 25 steps), but **most of its height change is basin
   infill** (2.53 of 2.88 m at 100 steps): flat sediment floors, which is also where most of the slope reduction
   (p50 33 -> 15 deg) comes from. Channel incision is small at this age (0.35 m).
3. The slope-area relation is **not informative on this domain** (R2 < .05 for every terrain; binned estimates unstable),
   and corr(Laplacian, log A) does not separate the terrains (0.27-0.41). Neither is claimed.
4. Cost of the bake (measured, one cloud CPU core, 256 x 256): 0.4 s for 25 steps, 1.6 s for 100 (median of 5), 6.4 s for 400.

## Proposal

`patches/erosion-bake.patch` adds an optional 256 KB height-delta asset (`terrain-erosion.f32`, the 100-step bake minus
the original, bilinear, weighted by `min(1, far)`) to `land()`, loaded with the other maps; without the asset nothing
changes. Because geometry placement also calls `land()`, trees and rocks follow the new surface. The image change is
physical: drained valleys with flat floors where the noise had closed hollows. Next step (not done): a breaching
(least-cost carving) variant that cuts outlets instead of filling, which keeps relief and makes incised channels, and a
look review on the Mac (the patch is Core-only; it changes the BVH and every shot that sees the far range).

```sh
native/CloudResearch/Simulation/waterfall/build.sh     # Scene.cpp object (needs Geometry/shim)
native/CloudResearch/Simulation/terrain/build.sh       # terrain + terrain_patched
python3 native/CloudResearch/Simulation/terrain/terrain_study.py   # ~25 s
python3 -m unittest discover -s native/CloudResearch/Simulation/terrain
```
