# Lupine petal: variance under the macro footprint and prefiltering

Evidence: [realism-lupine-001](../../Evidence/realism-lupine-001/result.json) (measured, cloud CPU).
Patch: [Shaders/Look/lupine-prefilter.patch](../../Shaders/Look/lupine-prefilter.patch).
Mac check: [MacValidation/stages/realism/40-lupine-prefilter.sh](../../MacValidation/stages/realism/40-lupine-prefilter.sh).

`src/lupine.cpp` ports the petal branch of Valley.metal (ids 7.5-9, with the 262144 pigment,
ridge and pollen block) and its lighting onto a tilted petal plane and measures, per pixel
footprint `fw` (the engine's `dist * target.w`), the within-pixel variance of the shading (what
film samples must average for the texture alone) and the bias of the pixel mean against the
full-detail material box-filtered with 1024 samples.

## Findings

1. **At the hero footprint the texture is resolved.** In the 4K macro shot `fw` is 0.14 mm
   (lens 4.0) to 0.23 mm (lens 2.45). One-sample shading std is 1.1-1.8% of the mean, ~0.27%
   after 44 samples. The 470 rad/m ridges and 1500/m cells span 3-7 pixels there. Material
   prefiltering cannot reduce the lupine's 44 samples; that budget is set by depth of field,
   geometry and indirect noise (Perf agent's sampling study), not by petal aliasing.
2. **The LOD fade biases distant petals.** `detail = 1 - smoothstep(.3 mm, 1.6 mm, fw)` fades
   every term towards zero instead of towards its mean, so the base darkens by ~9% (cells) while
   the translucency brightens by ~9% (ridges). Against the backlit sun the petal mean rises
   +2.6% at 0.8 mm, +9.8% at 1.8 mm. Image test at 1.8 mm: current 44 spp 20.7 dB, candidate
   4 spp 35.9 dB (mean ratio 1.114 vs 1.002).
3. **Candidate.** Exact box filter of `sin^8` and `sin^12` from their finite Fourier series
   (4 and 6 harmonics, error 1.2e-4 against numeric averaging), the value noise pulled to its
   mean with its measured box response `(1 + w^2/(2.47 + 1.14 w))^-1/2`, switched on above half
   a cell, pollen threshold widened. It filters over half the pixel footprint because film
   samples already average inside the pixel. At the macro footprint it is identical to the
   current shader (no change in the hero shot); from 0.8 mm it matches the current shader's
   44-sample error with 1-2 samples.

## Limits

Planar petal, pinhole, no DOF, no indirect light, no geometry edges. The derivatives are the
exact plane Jacobian; on the GPU they are `dfdx/dfdy` of the world position, taken once in
uniform control flow at the top of `valleySurface`.

```sh
native/CloudResearch/Reference/build.sh test        # builds lupine and runs its selftest
python3 native/CloudResearch/Materials/lupine/analyze.py   # ~2 min on 2 cores
```
