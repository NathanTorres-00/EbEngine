# Phase 6.7.3 · Physical materials

[Review every pair](Results/Review.html) · [Synchronized film](Results/comparison.mp4) · [Evidence](Evidence/qualification.json) · [Material sheet](Results/materials/materials.png)

## Decision

Adopt. Every material in River Valley now goes through one surface definition and one lighting path, and the river shares one absorption and scattering medium above and below water. Three consecutive cold masters stayed under 900 seconds.

| Cold 60-second master | 6.7.2 | 6.7.3 | Under 900 s |
| --- | ---: | ---: | ---: |
| [1](Results/film2/Results/15/River-Valley.mp4) | 715.49 s | 659.80 s | 240.20 s |
| [2](Results/film3/Results/15/River-Valley.mp4) | 680.83 s | 664.08 s | 235.92 s |
| [3](Results/film4/Results/15/River-Valley.mp4) | 733.36 s | 658.74 s | 241.26 s |

All are 3840 × 2160, 24 fps, 1,440 decoded frames, 8/8/10/22/10/10/12/9 samples, with identical executable, shaders and flow. Thermal state stayed nominal. Peak Metal allocation rose from 2.23 to 3.17 GB. RSS reached 2.68 GB. The two phases ran at different times, so the table does not show that 6.7.3 is cheaper. In matched 24-frame clips it costs more per frame in every shot. Results/film1 is an earlier candidate (622.21 s) from before the leaf and lens-light fixes.

## What changed

- `Metal/Material.metal`: GGX with height-correlated Smith masking, energy-coupled diffuse, wet film, fuzz, thin-sheet transmission, thin film, and the shared water medium.
- `Metal/Valley.metal`, `Metal/Water.metal`: all materials, riverbed cobbles, river and pool. Sky light uses spherical harmonics of the real sky.
- `Lab/Transport.swift`, `Metal/Transport.metal`: traced light is reprojected between frames and restarts at each cut, so a shot reproduces from its first frame. It is looked up through the lens, which removed stair-steps on defocused leaf edges that 6.7.2 also had.
- `Core/`: narrow curved grass, needle sprays, ovate leaflets on near ash trees, rounder bank stones. Triangles rose from 6.12 to 9.51 million.

Vegetation shape, the AgX display transform, exposure and haze go beyond a pure material phase, so the film comparison is not an isolated material test. The [sphere sheet](Results/materials/materials.png) is: same geometry and light, old and new shader, with channel views. To pay for the rest, ambient occlusion taps went from 8 to 4, volumetric steps from 12 to 5 and spray steps from 10 to 6.

## Checks

- Energy and reciprocity pass for dielectric, metal, wet, fuzz, thin sheet and film. Dielectric and thin sheet peak at 1.039, inside the test tolerance but above exact conservation. The retired 6.7.2 lobe fails, at 1.011 to 1.086.
- The frame graph tests pass.
- Motion stability is mixed. Each number is how well a frame is predicted from its neighbours, in dB, 6.7.2 then 6.7.3. Higher is steadier, but finer detail also lowers it.

| Shot | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 6.7.2 | 46.0 | 41.5 | 35.5 | 43.1 | 33.7 | 28.4 | 34.5 | 42.3 |
| 6.7.3 | 42.8 | 40.6 | 34.4 | 40.5 | 29.9 | 30.4 | 36.7 | 42.6 |

Corrected on 23 December 2026. The original tool scored 5 frames per clip instead of 10. No conclusion changed. The [independent energy check](../Phase6731A/README.md) also found faults the checks above missed.

## Known limits

- The waterfall lip still arcs upward like a fountain. That is its simulated shape, for 6.7.8.
- Near conifers have saw-toothed needle sprays at 1:1 (6.7.14). Trout and birds keep their old anatomy (6.7.10 to 6.7.12).
- Underwater light shafts from 6.7.2 are weaker (6.7.9). Riverbed cobbles stretch on steep slopes (6.7.6).
- Review was by the author, without an independent reviewer.

## Reproduce

```sh
bash build.sh                 # needs the build inputs copied from Phase671/build
bash Tools/checks.sh && bash Tools/test-graph.sh
bash Tools/look.sh NAME       # nine native stills
python3 Tools/shimmer.py 0 1 2 3 4 5 6 7
caffeinate -i python3 Tools/film673.py film5 film6 film7   # unused names only
TROUT=1130 python3 Tools/report673.py
```

Films, stills and builds stay outside Git.
