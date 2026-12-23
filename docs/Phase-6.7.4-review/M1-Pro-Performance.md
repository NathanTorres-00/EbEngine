# M1 Pro · Cost and reinvestment

## Measured control

[Phase 6.7.3 evidence](../../native/Phase673/Evidence/qualification.json) records 659.80, 664.08 and 658.74 seconds. Median 659.80 s. Plan from 664.08 s. Peak tracked Metal allocation 3.17 GB. The historical 6.7.0 result near 9:10 used earlier content. It cannot establish current speed.

In film3, shots took 652.25 s. Summing GPU spans by frame gives 597.14 s. CPU, GPU and writer work overlap. Even removing all time outside the shots would still leave more than 600 s. Geometry and the full-screen resolve repeat per sample. Indirect lighting has a different cadence. Profile current execution before changing it.

| Camera | Frames inclusive | Samples | Film3 shot seconds |
|---|---|---|---|
| Valley | 0–191 | 8 | 84.86 |
| Canopy | 192–383 | 8 | 88.53 |
| Forest | 384–575 | 10 | 86.51 |
| Lupine | 576–767 | 22 | 107.08 |
| River | 768–959 | 10 | 93.39 |
| Dive, falls and trout | 960–1151 | 10 | 89.30 |
| Flight | 1152–1319 | 12 | 54.00 |
| Dusk | 1320–1439 | 9 | 48.60 |

## Savings required

| Target | Recover vs 664.08 s | Reduction | Wall ms per frame | Available through 840 s |
|---|---|---|---|---|
| Current | 0 | 0% | 461.2 | 175.92 s |
| 10 min | 64.08 s | 9.6% | 416.7 | 240 s |
| 9 min | 124.08 s | 18.7% | 375.0 | 300 s |
| 8 min | 184.08 s | 27.7% | 333.3 | 360 s |

Boundary values illustrate the required savings. A strict speed claim requires beating the boundary. Recovering 64.08 seconds only from the 107.08-second lupine shot would require cutting about 60% of its cost. Start there for sensitivity, then test savings across all shots.

## What to test first

1. S11. Tag which resolve operations affect each tile. Compare sky, water, occlusion and volume isolation with the current full-screen shader. Preserve off-camera reflections.
2. S12. In the 22-sample lupine shot, measure repeated material work on a shared surface. Keep separate shading where view direction, visibility, transparency, focus or time differs. Validate against grass, spray and glossy water.
3. S13. Compare current two-sample batches and three pending submissions with alternative tile and queue layouts. Capture actual spills and occupancy where available. Retest prepare-ahead only with evidence of a CPU gap.
4. S14–15. Combine winners and remove each one in turn. A lower sample count qualifies only in a labeled adaptive class. Prioritize the writer if new traces show a stall.

## Q423 allocation after qualification

| Work including shared overhead once | 600 s | 540 s | 480 s |
|---|---|---|---|
| Lighting, tracing and reconstruction | 60 | 75 | 90 |
| Water and optics | 55 | 65 | 80 |
| Wildlife | 35 | 45 | 55 |
| Vegetation and geometry | 45 | 55 | 65 |
| Materials | 25 | 30 | 35 |
| Camera and atmosphere | 20 | 30 | 35 |
| Total investment in seconds | 240 | 300 | 360 |

Each column reaches 840 s, leaving 60 s to the ceiling. Q423 supersedes the original roadmap split and earlier per-round estimates. Charge stabilization against its affected categories if starting from optimized B. Once stable-6731 is measured, subtract only its slowest qualified total from 840 and fund remaining work. Example: a 540 s fast build and 570 s corrected build leave 270 s after corrections. Do not add the old 30 s again. Re-time the full graph after every integration.

## Memory and fallback

Target 2–4 GB interactive, 3–5 preview, 4–6 optimized, 6–8 production, 8–10 cinematic and at most 12 reference when pressure permits. Log process footprint, Metal and swap independently. Reclaim idle resources, shrink speculative queues, tile or suspend the study on pressure. Never degrade a qualifying run silently. Larger profiles and 5-, 30- and 55-minute studies have separate evidence.
