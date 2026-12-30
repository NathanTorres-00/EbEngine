# Air bubbles in water: why the centres look dark, and a corrected shader

Evidence: [realism-bubble-001](../../Evidence/realism-bubble-001/result.json), round two [realism-bubble-002](../../Evidence/realism-bubble-002/result.json) (label `measured`, cloud CPU).
Patch: [Shaders/Look/bubble-lens.patch](../../Shaders/Look/bubble-lens.patch) (River.metal `bubbleRay`,
new `poolMedium`/`poolSky`/`bubbleMirror` helpers, Valley.metal bubble ring).
Mac check: [MacValidation/stages/realism/20-bubble-lens.sh](../../MacValidation/stages/realism/20-bubble-lens.sh).

## What was measured

`src/bubble.cpp` renders one fixture five ways (512x288 scene with five bubbles of radius
3-14 mm, and a 256x256 close-up of a 6 mm bubble):

| Variant | What it is |
|---|---|
| exact | Deterministic recursive tracer: Fresnel splitting, total internal reflection, up to 14 interface events, oblate spheroid (a, .89a, a) matching the billboard squash in `River.metal attributes()`. Water segments use poolShade's own medium (riverWater, scatter x1.9, absorb x1.35, default-branch glow). Cross-checked against the Monte Carlo tracer in `Reference/ebref.h` (64 rays, worst |z| = 2.2). |
| current | CPU port of `River.metal bubbleRay` (submerged, isolated lens path) followed by poolShade |
| valley | CPU port of the Valley.metal bubble material (open core r^2 < .55, glow ring) |
| candidate / valleyfix | The corrected shaders in the patch |

The world texture, the bubble mask and 16 film samples (jitter passed through `v.params.xy`)
are emulated as the engine builds them.

## Finding

The dark, bead-like centre is a missing water path, not missing transmission.
`bubbleRay` returns the background's *surface* colour with the bubble's *entry depth*, so
poolShade applies haze and absorption only between camera and bubble. Everything behind the
bubble loses its blue-green in-scatter and keeps its red. In the scene fixture (measured):

| | core G/R | core luminance vs exact | in-bubble RMSE | frame PSNR vs exact |
|---|---|---|---|---|
| exact | 1.91 | 1.00 | 0 | - |
| current | 1.26 | 1.04 | 0.119 | 30.8 dB |
| candidate | 1.90 | 0.98 | 0.069 | 33.2 dB |
| valley (current ring) | 1.87 | 0.98 | 0.167 | 28.2 dB |
| valleyfix | 1.87 | 0.98 | 0.068 | 33.3 dB |

Luminance alone hardly changes; the chroma does. A G/R of 1.26 inside a pool whose water reads
1.9 is a brownish-grey disc that the eye reads as dark. The close-up gives the same picture
(current G/R 1.22, candidate 1.90, exact 1.89). The second error is the ring: the fixed teal
ramp `mix(.021,.066,.075 -> .31,.51,.55)` does not follow the scene. The exact rim mirrors the
bright underside of the surface (Snell window) at the top and the bed at the bottom.

## Candidate

1. Return the radiance *arriving at the bubble*: the traced background sample is carried through
   the exit-to-background water path with the same medium as poolShade (`poolMedium`).
2. Reflection mirrors the surface (window and TIR band, `poolSky`) above and the bed below
   (`bubbleMirror`), instead of a constant ramp. Off-screen exits fall back to the scene straight
   behind, carried through its own water path.
3. Keep the 4-tap footprint filter (temporal stability); blend with the unrefracted background only
   below 2 px radius instead of up to 68% for every bubble under 15 px.

The difference from Study C is intentional: cores take the surrounding water colour, rims respond
to the light above.

## What it does not show

- The screen-space lens cannot see off-screen geometry: the exact core shows a minified wide-angle
  view (the bright floor in the lower half), the candidate shows the scene behind. That is most of the
  remaining RMSE.
- `poolBed = -0.9 m` and `poolBedColour` are hypothesized constants (bubbles span y in [-0.86, 0] in
  Life.h). The valley-pass ring still receives the sun-path transmittance and caustic multiply that
  Valley.metal applies to every underwater surface.
- No Mac compile or render yet (requires-apple-silicon). Metal syntax was written by hand to match the
  surrounding code.

## Round two: the close-up regression and candidate2 (Evidence/realism-bubble-002)

Correction: the round-one summary reported the scene only. In the **close-up** the round-one
candidate is *darker* in the core than the current shader (core luminance 0.887 vs 0.919, exact 1.0),
even though its chroma and RMSE are better. Every metric, both views (ratios are variant / exact):

| close-up | core luma | core G/R (exact 1.89) | ring luma | in-bubble RMSE | frame PSNR |
|---|---|---|---|---|---|
| current | 0.919 | 1.22 | 1.183 | 0.135 | 19.1 dB |
| candidate | 0.887 | 1.90 | 1.003 | 0.078 | 21.6 dB |
| candidate2 | 0.984 | 1.89 | 1.003 | 0.076 | 21.9 dB |

| scene | core luma | core G/R (exact 1.91) | ring luma | in-bubble RMSE | frame PSNR |
|---|---|---|---|---|---|
| current | 1.035 | 1.26 | 1.135 | 0.119 | 30.8 dB |
| candidate | 0.982 | 1.90 | 0.976 | 0.069 | 33.2 dB |
| candidate2 | 0.986 | 1.91 | 0.976 | 0.068 | 33.3 dB |

**Cause (measured with `tools/core_diag.cpp`).** An air sphere in water is a diverging ball lens
(f = n R / 2(n - 1) with n = 1/1.333: f = -1.5a = -9 mm for the 6 mm bubble). Its core is a
*minified wide-angle* image of what lies behind. In the close-up's narrow view (tan half-angle .08)
the principal exit ray of 91% of core pixels leaves the screen (scene view: 39%); 98% of them hit
the wall, 2% the floor. Round one fell back to the small patch of wall straight behind the bubble,
whose radiance (luma ~0.144) is below the mean of the wide stretch of wall the exact lens averages
(0.164). The exact transmitted part is 0.162 of the 0.166 core luminance, so the fallback, not the
reflection, is the error.

**candidate2** keeps the exit direction, clamps its screen projection to the nearest on-screen point
and averages a wide 5-tap stencil there (spread 0.18 of the screen, chosen before measuring), then
carries the exit water path as before. That is the best estimate of the minified view the screen
holds; the floor and surface outside the frame remain unknown. Result: close-up core 0.984, scene
core 0.986, in-bubble RMSE better than round one in both views. Sensitivity to the spread
(close-up core / scene core): 0.06: 1.066 / 0.985, 0.12: 1.022 / 0.985, 0.18: 0.984 / 0.987, 0.25: 0.995 / 0.988, 0.32: 0.992 / 0.995. At .06 the stencil sits on the brighter edge texels and overshoots.

Physically, the image difference from round one is that a close bubble's core now shows the average
brightness of the wide scene behind it (as a real diverging lens does) instead of the darker local patch.
Patch: [Shaders/Look/bubble-lens-2.patch](../../Shaders/Look/bubble-lens-2.patch) (supersedes bubble-lens.patch;
same changes plus the off-screen branch). Not compiled (requires-apple-silicon); stage 20 now uses it.

## Reproduce

```sh
native/CloudResearch/Reference/build.sh test           # builds bubble + tests (MC cross-check)
python3 native/CloudResearch/Materials/bubble/analyze.py   # renders, measures, plots, evidence
python3 -m unittest discover -s native/CloudResearch/Materials/bubble
```
