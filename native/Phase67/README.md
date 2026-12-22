# Phase 6.7.0 · River Valley performance foundation

[Milestone gallery](Results/Review.html) · [Synchronized playback](Results/comparison.mp4) · [Native optimized master](Results/candidate1/Results/15/River-Valley.mp4) · [Recorded evidence](Evidence/qualification.json)

## Qualification

Three alternating cold pairs on the 16 GB Apple M1 Pro passed the ten-minute target with unchanged sample counts. Each run used a new directory, recomputed the same flow data and rendered all eight shots without checkpoint reuse. The control used the original Phase 6.6 application. Build, prior asset import, verification and gallery work are outside the timer. Preparation, simulation, per-shot processes, encoding, joining and final color tagging are included. OS and driver caches remained available.

| Pair | Control | Optimized | Saved |
| --- | ---: | ---: | ---: |
| 1 | 805.87 s | 553.56 s | 252.32 s |
| 2 | 800.95 s | 550.18 s | 250.78 s |
| 3 | 802.20 s | 548.28 s | 253.92 s |

The median fell from 802.20 to 550.18 seconds, a 31.4% reduction. Relative to the historical 756.42-second film the reduction is 27.3%. Plan around the slowest optimized run, leaving 346.44 seconds of the 900-second budget before allowing for variability. The first control overlapped compilation and some candidate preparation overlapped gallery processing. The two subsequent pairs ran without that work. System swap fluctuated and the recorded thermal state remained nominal. Metal allocation dropped from approximately 2.39 to 2.23 GB. Process RSS and Metal allocation overlap.

## What changed

- A and B reproduce original settings and separately time passes by waiting after each. B measures diagnostic overhead.
- C removes unused 1440p and MetalFX surfaces on the native path. D queues up to two Metal submissions on a single ordered queue. Dynamic data remains unchanged until all work completes.
- E blits BGRA to a reusable shared buffer and writes its bytes synchronously to FFmpeg. The encoder remains 130 Mbps H.264 VideoToolbox with Rec.709 metadata. Blit time is included in rendering. GPU durations summed over overlapping submissions can exceed frame elapsed time.
- F reduces culling clusters to 32 triangles. It showed no independent speed win in the sequential screen. G gave the largest improvement by specializing static opaque shading so fragment discards are confined to other draws. Animated sheets and reflections retain their original discard logic.
- H skips the mirror only on fully submerged pinhole frames proven below the entire flow field. This avoids unnecessary work without reusing stale pixels across frames. We did not introduce temporal reconstruction, rescale the primary image or reduce the original 8/8/10/22/10/10/12/9 samples.
- I and I2 test reduced sample counts. Their worst channel differences reached 162 and 169 levels. J selected H among the measured cumulative combinations under a conservative one-level maximum difference on nine 4K stills. This is a bounded search, with no claim of global optimality. The timing estimates are shot-weighted still medians. Use K and L full exports for performance claims.

## Reproduction

Use macOS with the original project assets, Xcode tools, Python 3, Node and FFmpeg with VideoToolbox. Work from native/Phase67. Keep the sibling Phase66 build and original Results/test15 stills available. The control source snapshot is commit 3802de1. Source hashes in Evidence/control.sha256 are relative to that snapshot. Renderer commit 11704d6 contains the measured optimized code.

For one new cold export run the following commands. The optimized script creates a fresh directory. The legacy Tools/run.sh path defaults to level 0 without EB_OPT.

```sh
bash build.sh
bash Tools/optimized.sh
```

To reproduce the full study use a fresh Phase67 working copy without build or Results. Reserve at least 30 GB. Keep each output directory unique. If interrupted, validate finished trials before scheduling only the missing names. Never count resumed exports as cold.

```sh
mkdir Results
bash build.sh
caffeinate -i python3 Tools/qualify.py control1
python3 Tools/screen.py A B C D E F G H I I2
node Tools/compare67.mjs A B C D E F G H I I2
python3 Tools/select67.py
python3 Tools/pairs.py A B C D E F G H I I2 J
caffeinate -i python3 Tools/qualify.py candidate1:J control2 candidate2:J control3 candidate3:J
python3 Tools/motion67.py
python3 Tools/audit67.py
# Run the two control comparison commands in Visual audit below.
python3 Tools/review67.py
python3 Tools/check67.py
```

The last check verifies this specific winner and target. Inspect the selection before qualifying on different hardware. The gallery uses local PNGs and films under Results. These large files stay outside Git. All recorded still comparisons use the archived Phase 6.6 PNGs on the left. Full motion comparisons use fresh control exports. The side-by-side preview contains two 1280 × 720 views. Inspect native masters for critical detail.

## Visual audit

Across all 4,320 decoded frame pairs the mean structural similarity scores per film were 0.999606, 0.999237 and 0.999505. The minimum was 0.986272 on frame 827 of pair 3. As a cross-check, two unmodified controls averaged 0.999158. Encoding varies from run to run. These scores alone cannot isolate renderer changes.

The separate diagnostic runner re-rendered 20 native frames including each shot's minimum in every pair, neighboring branch frames and the waterline. No 8-bit RGB channel differed by more than one level. Frame 827 had three differing channels. Frames 1080–1082 were identical. The runner also checked the shared readback bytes against the original texture read. These samples support visual parity. They do not establish pixel identity across every uncompressed frame.

To reproduce the control-to-control measurement and the archive thumbnail, run these from Phase67 after exporting the pairs, before rebuilding the gallery and checking the evidence.

```sh
cd Results
ffmpeg -v error -i control1/Results/15/River-Valley.mp4 -i control2/Results/15/River-Valley.mp4 -filter_complex '[0:v][1:v]ssim=stats_file=repeat.txt:shortest=1' -f null -
ffmpeg -v error -y -ss 17 -i ../../Phase66/Results/15/River-Valley.mp4 -ss 17 -i control1/Results/15/River-Valley.mp4 -filter_complex '[0:v]scale=560:315[l];[1:v]scale=560:315[r];[l][r]hstack' -frames:v 1 control.png
cd ..
```
