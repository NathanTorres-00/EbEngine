# Phase 6.6 · River Valley

[Visual review](Results/Review.html) · [Native 4K film](Results/15/River-Valley.mp4) · [Synchronized comparison](Results/comparison.mp4)

The control is the archived [Phase 6.5 15-minute profile](../Phase65/Results/15/River-Valley.mp4). Both builds use the same eight camera paths and per-shot sample counts of 8, 8, 10, 22, 10, 10, 12 and 9. Each silent film has 1,440 frames at 24 fps and 3840 × 2160. The preview scales each half to 1280 × 720.

## What changed

1. Core/Cascade.h specifies launch heights and velocities for the falling geometry, spray and river input. A 192 × 256 height field advances at 96 Hz with a two-second lead-in. Surface foam advects with velocity. The falling water is procedural, and its spray uses a bounded ten-step volumetric integration. Local impact forcing repeats. This is a one-way coupling with the river.
2. Core/Scene.cpp uses the existing scanned height field for selected stone surfaces. The shader layers normal and occlusion detail, lichen, fractures and a wetness gradient. The foreground lupines use folded geometry with center and droplet variation.
3. Core/Life.h generates articulated wings and tail fans, banking, glide phases and a moving school with flexing fins and gill motion. The paths are choreographed. No animal collision solver is used.
4. Core/Alpine.h cuts warped gullies into the far terrain and varies conifer branch shapes. Distant contact shading fades to avoid repeating bands.
5. Metal/Transport.metal traces two secondary paths per eligible 320 × 180 cell using the static Metal acceleration structure. It includes a rough reflection estimate for water. A 5 × 5 depth-weighted spatial filter reduces noise. The final hybrid pass tests agreement with camera depth before applying the result. Animated assets and the actual displaced water are absent from the acceleration structure. The reference for this comparison is the revised renderer with this pass disabled, with the existing phase 6.5 probe method still enabled. This is not a converged reference render.

The mirror pass runs once per frame, twice on river and dive shots. Geometry and lens samples are still drawn at full resolution. Reuse is within-frame only and can reduce detail in reflections. The baseline comparison combines changes. Only the on/off test isolates the new path work.

## Reproduction

Run from a fresh Phase66 copy without build or Results, next to the preserved Phase65 folder and original public assets. Requires macOS with Xcode, Node, Python 3 and FFmpeg with VideoToolbox.

```sh
mkdir -p Results
bash build.sh
system_profiler SPDisplaysDataType SPHardwareDataType | grep -Ei 'chip|cores|refresh|resolution|memory|model name|proMotion' > Results/system.txt
sw_vers >> Results/system.txt
bash Tools/study.sh 15
python3 Tools/frames.py 0 1 2 3 4 5 6 7 8
node Tools/difference.mjs
caffeinate -i bash Tools/run.sh 15
python3 Tools/summary.py
python3 Tools/check.py
bash Tools/compare.sh
node Tools/report.mjs
```

The benchmark includes simulation from a fresh job cache, scene loading, probe preparation, shot processes, rendering, encoding, joining and metadata finalization. App build, original asset import, system inventory, validation and review are excluded. OS and driver caches were left available. Each shot has validated checkpoints. Repeat the job to resume an interrupted run, but only fully fresh measurements qualify for the summary.

The matched PNG study alternates three trials with and without the additional tracing pass per camera, timing render wall time before readback to disk. The trout still is an extra marker during the dive. The reported pixel-change percentage counts display RGB pixels with an absolute difference of at least eight levels in any channel. It measures change, not visual quality. The difference map amplifies the maximum channel difference sixfold before downsampling. Results/iteration1 retains an earlier art pass for comparison. Its images are excluded from the final numbers.
