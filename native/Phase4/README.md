# EB Valley Lab · Phase 4

[Interactive review](Results/Review.html) · [4K film](Results/native.mp4) · [Comparison reel](Results/review.mp4) · [Valley Lab](build/EB%20Valley%20Lab.app)

The separate Valley Lab bundle opens First Light. Choose Aerial, Forest or Macro. Pin an image, move the timeline or adjust focus and drag the wipe. The preview advances one rendered frame at a time. The movie exporter uses a fixed clock. The interactive app also keeps the earlier cliff and lighting diagnostics. Weather changes are launch presets.

## Method

Captured on an Apple M1 Pro with 16 GPU cores and 16 GB unified memory. The camera paths evaluate at 24 fps, frames 0 through 47. Each route is two seconds. The nine-frame benchmark warms frame 22, times frames 4 through 44 in increments of five and checks the return to 22 against the original BGRA bytes. The three short benchmark cycles rotate the order of stages at 720p. Timings are GPU command buffer intervals. The review reports the median and range across cycle medians. The condition sweep uses cycle one and one process for each other condition. All frames use a fixed mesh and world-space seed. Identical replay does not measure subpixel aliasing during movement.

Stage 3 reuses the Phase 3 River Light translation with the new shot paths and its original solar vector. Stage 4 replaces the landscape and omits planting. Stage 5 adds the forest and meadow. Stage 6 adds the sky, light variation and haze. Stage 7 adds root and litter detail, flowers, dew geometry, wind and the macro patch. The HD comparisons use stage 3 for the two wide shots. The macro uses stage 6 since the old river occupies the flower location. The change in terrain and light means these are visual and workload comparisons.

The ridge forms use multiscale noise. Tree branching and scatter are seeded. Near-field shadows and the original local irradiance probes remain static as the wind moves the vegetation. The sky is directionally shaded and wind is vertex displacement. The dew uses reflective shading. Precipitation, seasonal growth and water dynamics are outside these studies. The full scene remains resident. A useful next experiment is streaming distant forest clusters and comparing temporal stability against the fixed mesh.

Each film measurement is one fresh process on ordinary OS caches. The JSON records export and process times, per-frame GPU and wall times, end-of-run Metal allocations, process high-water RSS and thermal state. The measures overlap in unified memory. They do not capture peak Metal allocation or lifetime swap activity. Film exports use VideoToolbox H.264 at 24 fps. These short tests do not measure sustained thermals or the complete 60-second workload. The separate master sweep uses 24 samples per pixel.

## Reproduction

Use macOS with Xcode, Node, FFmpeg and ffprobe. Run from native/Phase4 in a fresh copy to preserve the archived measurements. Generated media and the app stay local. Keep the Results subfolders with the review.

```bash
bash build.sh
bash Tools/collect.sh
bash Tools/film.sh
bash Tools/master.sh
exe="$PWD/build/EB Valley Lab.app/Contents/MacOS/eblab"
(cd Results && MTL_DEBUG_LAYER=1 "$exe" smoke)
bash Tools/pairs.sh
bash Tools/reels.sh
node Tools/check.mjs
node Tools/report.mjs
```

The report also uses two historic draft images in Results/look. Keep them when rerunning. EB_SCENE selects 3 through 7. EB_WEATHER selects 0 through 7 in contact sheet order. The valley command accepts width, samples and lighting mode. The travel command adds the route number from 0 to 2. Mode 6 uses thin lens sampling and twelve scattering steps. The aerial aperture is zero. All three views use separate reflection culling.

The first contact sheet row shows First Light, High Noon, Golden Hour and Gathering Storm. The second shows After the Rain, Moonlight, Winter and Autumn. Use the review dropdown to compare each view.
