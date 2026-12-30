# Air bubbles in water: why the centres look dark, and a corrected shader

Evidence: [realism-bubble-001](../../Evidence/realism-bubble-001/result.json) (label `measured`, cloud CPU).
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

## Reproduce

```sh
native/CloudResearch/Reference/build.sh test           # builds bubble + tests (MC cross-check)
python3 native/CloudResearch/Materials/bubble/analyze.py   # renders, measures, plots, evidence
python3 -m unittest discover -s native/CloudResearch/Materials/bubble
```
