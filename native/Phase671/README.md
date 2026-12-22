# Phase 6.7.1 · River Valley frame graph

[Interactive review](Results/Review.html) · [Synchronized film](Results/comparison.mp4) · [Stage 4 master](Results/graph1/Results/15/River-Valley.mp4) · [Evidence](Evidence/qualification.json)

## Decision

Keep the 6.7.0 control intact. Use stage 4 for further graph work. Its fastest export beat ten minutes, but its median was 44.46 seconds slower than the fresh control median. The three consecutive sub-600-second requirement remains open for the performance revisit in phase 6.7.19. Every run met the 900-second production ceiling. Reserve at most 223.87 seconds of that budget based on the slowest stage 4 trial, before allowing for variation. No quality settings were reduced.

| Cold 60-second film | Trial 1 | Trial 2 | Trial 3 | Median |
| --- | ---: | ---: | ---: | ---: |
| 6.7.0 control | 538.69 | 598.40 | 746.47 | 598.40 |
| Stage 4 graph | 593.06 | 642.86 | 676.13 | 642.86 |
| Stage 5 prepare ahead | 682.28 | 654.51 | 636.18 | 654.51 |

Times in seconds on the 16 GB Apple M1 Pro, macOS 26.6.2, Swift 6.3.3. Each of the first three pairs ran control then graph. Stage 5 ran subsequently, so its times are exploratory. Control 1 overlapped some build work. Other applications were active, and control times varied by more than three minutes. All recorded thermal states were nominal. These results do not isolate the cause of variation. Full timing distributions, per-shot totals, Metal allocation, RSS, system memory and swap samples are in the evidence. Metal and RSS overlap. The control's summed GPU durations can count concurrent intervals twice. Graph GPU spans use the first start and last end in each frame. Compare elapsed export times across versions.

A new project directory per trial includes source checks, simulation, scene loading, probes, all eight shots, hardware encoding, joining and color tagging. No reused frames or flow. OS and driver caches remained available. Build, imported assets, independent verification and review are outside the timer. After each verified trial, identical generated flow caches share disk storage. All nine masters passed independent decode, sequence, frame count, timestamp, color and duplicate checks at native 3840 × 2160, 24 fps, 1,440 frames. Samples remained 8/8/10/22/10/10/12/9.

## Milestones

| Cumulative change | Weighted still estimate in seconds | Waterfall clip ms/frame | Side by side |
| --- | ---: | ---: | --- |
| 6.7.0 | 498.47 | — | [Native reference](Results/Base/shot-5.png) |
| 1. Scheduled passes | 554.60 | 622.20 | [Clouds](Results/Graph/pair0.png) |
| 2. Memoryless depth and underwater visibility pruning | 561.30 | 610.34 | [Trout](Results/Depth/pair8.png) |
| 3. Serial writer with two leased outputs | 555.04 | 618.61 | [River](Results/Writer/pair4.png) |
| 4. Two samples per batch, up to three submissions pending | 550.67 | 607.13 | [Falls](Results/Queue/pair5.png) |
| 5. Prepare one animation buffer ahead | 752.90 | 774.66 | [Flight](Results/Pipeline/pair6.png) |

Five repetitions per view, with the first eight medians weighted by shot length. Still estimates exclude encoding and setup. Video clips cover frames 1044–1067 and include the first frame in the mean. The gallery also reports whole clip wall times including startup and drain. The writer and animation overlap only operate during film exports. The separate diagnostic trace serializes passes. Its waterfall medians put geometry at 273 ms and water resolve at 263 ms, the largest targets for further work.

The graph validates dependencies, removes unused nodes and tracks first and last use. It schedules shadow refresh, visibility, indirect light, filtering, reflection, scene geometry, water accumulation, grading and readback. Geometry draws static and animated content together. Initial scene construction, acceleration structures, probe baking and CPU uploads remain outside the graph. A single ordered Metal queue preserves blending order. Depth stays tile-local where supported, saving 33.95 MB of tracked surfaces. The second writer slot costs 33.18 MB. Stage 4 peaked at 2.235 GB Metal and 2.024 GB process RSS, with 8,136 submissions per film. Stage 5 adds a 33.55 MB buffer and consumed 1,432 prepared frames per film. It stays optional.

## Fidelity and recovery

All 45 milestone comparisons against 6.7.0 had at most one level of RGB variation. Each of six video comparisons covers all 1,440 decoded frames. Mean SSIM ranged from 0.999668 to 0.999947. The lowest individual score was 0.986261 at [frame 827](Results/frame827.png). SSIM includes lossy encoding. It cannot establish pixel identity.

Separate diagnostic executables replayed 41 unique frames including first and last frames of each shot and the lowest SSIM frames. These compare the control and stage 5 before encoding. Frame 779 exceeded one level on 191 of 24,883,200 channels. Four additional fresh runs each of the control, stage 4 and stage 5 showed that control-to-control variation also reached two levels. Preserve the exception. The remaining 40 replays differed by at most one level.

A separate test seeded seven verified stage 4 checkpoints, terminated the new export after 24 frames of shot eight and resumed. It reused the seven shots, rebuilt sunset and decoded all frames. The 53.17-second recovery is excluded from cold timings.

## Run locally

From this directory, with the project assets, macOS Metal toolchain, Node, Python 3 and FFmpeg available, run the following commands.

```sh
bash Tools/test-graph.sh
bash build.sh
bash Tools/export.sh
# To resume a specific job, use its printed directory name
bash Tools/export.sh export-YYYYMMDD-HHMMSS
```

The export wrapper selects stage 4. Stage 4 trials used the executable at commit 16ac80c, archived locally in build/Queue.app. The current build also supports stage 5. The review records both executable hashes. The earlier qualification timings apply to the measured binaries. Keep the 6.7.0 build in ../Phase67 for comparisons.

For a new study use an empty Results location, with sufficient space for masters and checkpoints. Run Tools/stages.py with Base Graph Depth Writer Queue Trace Pipeline and clip-Graph clip-Depth clip-Writer clip-Queue clip-Pipeline. Run node Tools/deltas.mjs and python3 Tools/matched.py with Graph Depth Writer Queue Trace Pipeline. Run python3 Tools/qualify671.py control1 graph1 control2 graph2 control3 graph3, followed by EB_GRAPH=5 python3 Tools/qualify671.py pipeline1 pipeline2 pipeline3. Then run the Python scripts recovery.py, motion.py, clips.py and audit.py under Tools. Repeat audit.py with --repeat, run node Tools/repeat.mjs and finish with python3 Tools/review.py --final. The frame 779 repeats specifically investigate this study's exception. The recovery test requires the original measured executable or an identical build. Results and build directories remain local. The two phase directories together occupy about 49.3 GB, close to the 50 GB working target.
