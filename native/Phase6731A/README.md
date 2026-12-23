# Phase 6.7.3.1A · Measurement and material energy

Milestones S02 and S04. Both are tested and need Codex's review before they count as accepted. Phase673 source is unchanged.

## S02 · Motion measurement

The 6.7.3 tool dropped infinite scores before choosing frames, which shifted its selection. It scored 5 frames per clip. `motion.py` matches frames by index, checks timestamps, and scores the 10 frames that have full neighbours. It refuses missing, repeated or displaced frames. Seven tests cover this, including flicker injected into a frame the old tool never looked at.

| Shot | 6.7.2 dB | 6.7.3 dB | Change |
|---|---:|---:|---:|
| 1 | 46.04 | 42.79 | -3.25 |
| 2 | 41.50 | 40.57 | -0.94 |
| 3 | 35.46 | 34.38 | -1.07 |
| 4 | 43.06 | 40.46 | -2.60 |
| 5 | 33.66 | 29.93 | -3.73 |
| 6 | 28.37 | 30.37 | +1.99 |
| 7 | 34.46 | 36.68 | +2.22 |
| 8 | 42.28 | 42.55 | +0.27 |

Higher is steadier. The direction of every shot is the same as first reported: 1 to 5 are less steady, 6 to 8 are steadier. Finer detail also lowers this score, so it does not separate shimmer from sharpness. S05 has to do that.

## S04 · Material energy

`Energy.metal` is appended to the film's own `Material.metal` and integrates it with separate sampling, a standard error per channel, and wider angles than the 6.7.3 test. The limit is 1% created energy.

| Case | 6.7.3 | Repaired |
|---|---:|---:|
| dielectric, sun | 1.057 | 1.006 |
| low index f0 0.02, sun | 1.058 | 1.007 |
| fuzz, sun | 1.051 | 0.978 |
| fuzz, surroundings | 1.137 | 1.000 |
| fuzz and wet, surroundings | 1.041 | 1.000 |
| thin sheet, sun | 1.057 | 1.006 |
| thin sheet, surroundings | 1.385 | 1.000 |
| thin sheet, fuzz, sun | 1.067 | 0.944 |
| thin sheet, fuzz, surroundings | 1.522 | 1.000 |
| film 215 nm, sun | 1.025 | 0.953 |
| film 315 nm, sun | 1.062 | 0.972 |
| film: petal, sun | 1.065 | 0.941 |
| film: petal, surroundings | 1.131 | 1.000 |
| film: trout belly, sun | 1.024 | 1.002 |
| film: waterfall, sun | 1.274 | 0.968 |
| film: waterfall, surroundings | 1.374 | 1.000 |
| film: spray, sun | 1.215 | 0.982 |
| film: spray, surroundings | 1.179 | 1.000 |

Two faults were new. The surrounding-light path had never been tested, and it created up to 52% extra on a fuzzy thin sheet. Reflection plus transmission had no shared limit, so waterfall and spray at their brightest returned more light than they received. White dielectrics gained up to 6% at grazing angles.

`Material.metal` here is the repair, for Codex to integrate. Across nine native stills it differs from 6.7.3 by 45 to 57 dB PSNR, and no change is obvious by eye in the waterfall or lupine frames. Still timings overlap those of the original.

Limits:

- Rough metal still loses up to about 70% of its light, because multiple scattering is not modelled. It is the wrong direction to break the rule, but it is not accurate. No film material uses rough metal.
- Film cases use the brightest values read from the shader by hand, not values captured from a render.
- Sampling and probability functions do not exist yet, so S04's sampler comparison waits for R07.
- The first version of this harness had a bug that reported 44% excess on thin sheets. The two-sided control was added to catch it.
- No clip or film has been rendered with the repair.

## Reproduce

```sh
python3 test_motion.py
python3 motion.py ../Phase673/Results/clips Evidence/motion.json
mkdir -p Results && swiftc -O energy.swift -o Results/energy
./Results/energy Material.metal Energy.metal Evidence/energy-6731A.json
```
