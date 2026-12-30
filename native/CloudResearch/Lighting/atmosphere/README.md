# Physical sky and aerial perspective (Hillaire 2020 LUTs)

Evidence: [realism-atmosphere-001](../../Evidence/realism-atmosphere-001/result.json) (measured, cloud CPU).
Metal candidate: [atmosphere.metal](atmosphere.metal) (standalone, not wired in; compile gate in
[MacValidation/stages/realism/50-atmosphere.sh](../../MacValidation/stages/realism/50-atmosphere.sh)).

`src/atmosphere_model.h` is an original implementation of the method in Hillaire, EGSR 2020:
transmittance LUT 256x64 (Bruneton parametrisation), multiple-scattering LUT 32x32 (isotropic
2nd order, `Psi = L2 / (1 - f_ms)`, 64 directions), sky-view LUT 192x108 with a horizon-concentrated
mapping, and a truncated integrator for aerial perspective (froxels in the Metal version).
`src/atmos.cpp` validates it against brute force: 512-step optical depth, a 512-step
single-scattering integral, and an analog Monte Carlo path tracer per channel (Rayleigh, Mie
Cornette-Shanks g = .8, ozone, Lambert ground .3, sun NEE, 16k paths per direction).

## Results (measured, camera at 500 m)

| | sun 5 deg | sun 22 deg (scene) | sun 60 deg |
|---|---|---|---|
| sky LUT vs Monte Carlo, mean / max rel. luminance | 6.2% / 30% | 4.5% / 12% | 2.8% / 7.4% |
| sky LUT vs the same integral without the LUT | 0.05% / 0.13% | 0.06% / 0.34% | 0.08% / 0.53% |
| single-scattering integral vs Monte Carlo | 1.1% / 4.5% | 1.0% / 3.8% | 1.0% / 4.6% |

Transmittance LUT max abs error 8.3e-3. Aerial perspective in-scatter within 8.4% of Monte Carlo
from 0.5 to 30 km, transmittance exact. The remaining error is the multiple-scattering
approximation itself (worst looking down at -2 deg, where ground-lit multiple scattering
dominates), consistent with the character reported in the paper. One bug was found on the way:
the first sky-view mapping used the complement of the horizon dip angle, which wasted the LUT's
resolution (max error 26% at the horizon before, 0.3% after).

## Against the engine

- **Haze is a scale proxy.** Valley.metal's veil (~2.7e-3 /m) is ~120x clear-air extinction
  (2.2e-5 /m green) and River.metal `fog()` (1.1e-2 /m) ~500x. At 1 km they keep 7% and 0.002% of
  the light; clear air keeps 98%. The set is ~200 m across, so this haze stands in for kilometres
  of air. A physical replacement must apply aerial perspective at a scene-to-world distance scale
  (`AtmoParams.planet.w`, to be chosen by art direction, e.g. 25-50 for the far terrain), so that
  distance tints by Rayleigh blue rather than a fixed grey-blue mix.
- **Sky shape and colour.** With the physical sky scaled to the engine's zenith luminance (sun 22 deg,
  cloud-free part of `sky()`): the engine zenith is 1.65x more saturated (B/R 9.1 vs 5.5), and its
  horizon is 0.4-0.65x as bright relative to the zenith. A physical sky has a brighter, whiter horizon
  and an aureole shaped by Mie scattering. Previews: `plots/sky-before.png` (engine), `sky-after.png`
  (LUT, engine units), `sky-reference.png` (Monte Carlo, 96x24, noisy).

These are intended differences once the candidate is wired in; the cloud layer stays the engine's.

```sh
native/CloudResearch/Reference/build.sh
python3 native/CloudResearch/Lighting/atmosphere/analyze.py    # ~2.5 min (5 timed validations)
python3 -m unittest discover -s native/CloudResearch/Lighting/atmosphere   # ~25 s, marked .slow
```
