# River Valley · Film Lab

Open [the review](Results/Review.html) or [the native master](Results/master/River-Valley.mp4). This experiment uses the Phase 5 Metal renderer, procedural scene, scanned materials and shallow river as its starting point. Previous labs stay independent.

## Reproduce on the M1 Pro

Use the Phase6 directory with the existing project assets, macOS, Xcode, Node, Python 3, FFmpeg and FFprobe. Use a fresh copy of Phase6 without build or generated Results files to preserve the archived measurements. The build prepares imported assets and an embedded simulation for interactive playback. The timed exporter overrides the embedded simulation with its own disk cache.

```sh
mkdir -p Results
bash build.sh
exe="$PWD/build/EB Film Lab.app/Contents/MacOS/eblab"
(cd Results && "$exe" scout && "$exe" study6)
system_profiler SPDisplaysDataType SPHardwareDataType | grep -Ei 'chip|cores|refresh|resolution|memory|model name|proMotion' > Results/system.txt
sw_vers >> Results/system.txt
caffeinate -i python3 Tools/job.py cold warm scaled edit
python3 Tools/finish.py cold warm scaled edit
python3 Tools/verify.py cold warm scaled edit
python3 Tools/retake.py
python3 Tools/verify.py master
bash Tools/dive.sh
python3 Tools/detail.py
bash Tools/previews.sh
node Tools/report.mjs
```

Retain the two small archived calibration files Results/initial-drift.json and Results/second-drift.json for the report. The study contains three rotated trials for each of three settings per midpoint, followed by one native 32-sample comparison still. No interframe accumulation is used. MetalFX Spatial operates on the resolved display image. The film uses the hybrid renderer in mode 6 with scene 12, weather 0 and culling 1. The camera schedule is in Lab/Expedition.swift. All world times use the absolute frame index at 24 Hz. Random seeds are fixed in Core and Tools/water.cpp, including scene and impact seed 120491.

## Checkpoints

Each run owns a directory. Run only one job at a time. Repeat an interrupted job name to resume. A take can be reused only if its settings, binaries, resource digests, simulation key and output checksum match. An incomplete take is replaced from the start of its shot. Warm renders into a fresh folder and validates the cold simulation. Edit clones warm takes once and offsets only the final camera. The first run in each folder is the benchmark. Repeating completed names records a resume and updates run.json, so use separate result trees for new benchmark series. Timestamped job logs remain available. The report checks the original reuse pattern.

The job timer covers render submission through the joined movie. The metadata pass has its own timer and both durations are summed in delivery.json. Final checks and the web preview are outside export time. The macOS thermal state is sampled per frame. RSS is the process high-water mark. Metal allocations overlap it. Build and asset hashes, power, disk, pressure and swap samples are in each run.json. Rebuild costs inside fresh shot processes are included.

## Limits

The project measures an offline film. Navigation in Film Lab is a shot preview. The solver evolves a height field with repeated local spray forcing. The camera cloud effect is procedural, animal trajectories are authored, the final sun updates direct shadows over fixed indirect lighting, and geometry remains stylized. The native master uses lossy 8-bit 4:2:0 H.264 with a target of 85 Mb/s and no audio. The app is locally ad-hoc signed.
