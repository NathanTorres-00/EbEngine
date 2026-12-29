# River Valley · Phase 6.5

[Review the three profiles](Results/Review.html). The reference is the revised dive edition of Phase 6. Phase 6.5 keeps its shot schedule, seeds and camera centers. The lens aperture in the flower shot moves from 0.012 to 0.008. The trout start 0.32 units farther upstream to give the lens room.

## Rendering

The builds share terrain normals derived from neighboring heights, additional boulder subdivisions, mineral and wetness variation, overlapping feather geometry, revised fish shading, droplet geometry, spray and a more continuous ballistic waterfall. The shadowed fog pass integrates along the view ray. Screen-space contact shading uses nearby color as an approximation to short-range bounce. The base indirect probes remain fixed. Depth-of-field samples use a perturbed spiral aperture. The particle sources and animal paths remain procedural. This is an offline hybrid Metal renderer.

| Target | Contact taps | Fog steps | Samples by shot |
|---|---:|---:|---|
| 15 min | 8 | 12 | 8, 8, 10, 22, 10, 10, 12, 9 |
| 30 min | 14 | 21 | 16, 16, 18, 44, 18, 18, 22, 17 |
| 55 min | 22 | 34 | 27, 27, 30, 76, 31, 31, 38, 28 |

The targets describe complete 60-second 4K exports. The still study separately measures three renders at one marker per shot. An extra underwater view uses the waterfall budget. The stills are raw renderer PNGs. The Phase 6 column is decoded from the older H.264 master, so comparisons to it include differences in compression. The synchronized video uses four decoded films. The original calibration pass lives under Results/calibration and predates the bubble and waterfall refinements.

## Reproduction

Use a separate Phase65 directory alongside Phase6 with fresh build and Results folders to retain the measured runs. Use the same public assets, macOS with Xcode, Node, FFmpeg, FFprobe and Python 3. Run from Phase65.

```sh
mkdir -p Results
bash build.sh
system_profiler SPDisplaysDataType SPHardwareDataType | grep -Ei 'chip|cores|refresh|resolution|memory|model name|proMotion' > Results/system.txt
sw_vers >> Results/system.txt
bash Tools/study.sh 15 30 55
python3 Tools/stills.py
node Tools/difference.mjs
caffeinate -i bash Tools/run.sh 15 30 55
python3 Tools/summary.py
bash Tools/compare.sh
node Tools/report.mjs
```

Run a single profile with bash Tools/run.sh 30. Resume only interrupted jobs in place. The runner uses shot-level checksums and rejects changed project inputs. A resumed export has a different timing scope. The summary requires fresh cold measurements and rejects resumed timings. Every configuration starts with its own river cache, generated from the same terrain inputs. OS file and driver caches remain available. Timers include preparation, simulation, load, rendering, readback, hardware encoding, assembly and metadata finalization. Compile, asset import, system inventory, verification and preview generation are excluded. Peak RSS and Metal memory overlap.

Light Lab checkpoints include the original per-frame timings. Each shot process rebuilds its probes. GPU and CPU wait intervals overlap. The first and last ten-minute frame windows use cumulative shot-relative timing and can span different content. The calibrated marker comparisons also include warm-up effects in the first trial. Every delivery is decoded with FFmpeg and checked against the sequence of compressed pictures, 24 fps timestamps, dimensions, duration, BT.709 tags and neighboring luma thumbnails.

## Reading the comparison

The top times measure full exports. All three play for 60 seconds. The difference map compares uncompressed 4K marker PNGs in 8-bit display RGB before video encoding. The threshold counts pixels whose largest absolute channel change is at least 8 levels. The grayscale map amplifies that largest change by 12, clamps at 255 and uses area resampling for display. This illustrates where sampling changed the result. It cannot determine whether a viewer will notice a difference or prefer one profile. The nine markers are a sample of the film.
