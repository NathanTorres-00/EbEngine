# River Valley · Phase II on M1 Pro

[Interactive comparison](http://127.0.0.1:5176/renders/PhaseII.html) · [Movie](../renders/ValleyPhaseII.mp4) · [Settings guide](../README.md)

Chromium 158.0.8127.18 reported the Apple Metal 3 adapter with timestamp queries. The production preview ran at 1920 × 1080 output with the Balanced preset. For each view, Measure warmed up for 900 ms before each five-second segment. All 18 segments averaged 60.00 FPS rounded to two decimals with zero frame intervals over 25 ms. Each final pan's rolling profile had a median scene scale of 75% or 1440 × 810 before temporal resolve.

| Camera | Fixed GPU p95 (ms) | Pan GPU p95 (ms) | Alpha 04 pan GPU p95 (ms) |
|---|---:|---:|---:|
| Valley | 12.06 | 14.61 | 13.30 |
| Bluff | 7.34 | 8.45 | 6.62 |
| Meadow | 14.16 | 14.75 | — |
| Crown | 12.65 | 13.96 | — |
| Riverbed | 11.99 | 12.26 | — |
| Grove | 11.73 | 12.39 | 10.16 |
| Flowers | 14.88 | 16.13 | — |
| Shoreline | 11.60 | 13.83 | 12.91 |
| Submerged | 11.86 | 13.04 | — |

The [60-second stationary test](../measurements/phaseHold.json) averaged 60.00 FPS with 13.83 ms GPU p95. The [20-second trip to Grove and back](../measurements/phaseRoute.json) averaged 60.00 FPS with 14.94 ms GPU p95. Neither had a frame interval above 25 ms.

**Cost and limits.** All four comparable pans used more GPU time. Grove rose by 2.23 ms at the same median resolution. Bluff and Shoreline also dropped from 85% and 80% median scale respectively. Adaptive GI steps and mask resolution may change too. These samples describe the preset as used. They cannot isolate each shader's contribution. Flowers is within 0.54 ms of the 16.67 ms frame budget at GPU p95. Timed GPU intervals exclude presentation and some copies. Avoid assuming sustained full-resolution playback or equivalent performance in a larger viewport, on battery, or during other GPU work. The 1080p movie used Chrome 159 and offline export.

## Evidence and reproduction

Follow the [benchmark setup](README.md) for environment variables and port 5198. Use fresh names in place of repeat to preserve these captures. Run jobs sequentially.

- [Alpha 04 reference](../measurements/phaseBase.json) from tag valley-2.0-alpha.4 used cameras valley,grove,shore,bluff. The intermediate builds cover [05 lighting](../measurements/lighting05.json), [06 vegetation](../measurements/plants06.json), [07 river](../measurements/water07.json) and [08 atmosphere](../measurements/weather08.json).
- [Final views](../measurements/phaseII.json) used `npm run bench -- repeat valley,bluff,meadow,crown,river,grove,flowers,shore,submerged`. Follow with `npm run bench -- repeatRoute route`, `npm run bench -- repeatHold sixty` and `npm run bench -- repeatMovie video`. The last camera-range and disabled-impact input guards were checked in the subsequent control run.
- [Control checks](../measurements/phase-checks.json) use `node benchmarks/phase.cjs`. This replaces the PhaseII study images and tests changes, undo, camera snapshots, bypass and restore.
- [Control samples](../measurements/phaseEffects.json) use `npm run bench -- repeatEffects phaseEffects`. The test fixes adaptive quality off, settles each change for 600 ms and records a second of frames. Compare within each camera. Short samples, cached updates, interactions, impact timing and shared shader work limit precision. A control at zero can leave its shader active. The samples show total frame cost with a setting changed.
- With the dev server on 5176 use `node benchmarks/phase-report.cjs` to check the comparison page on desktop and a narrow screen.
