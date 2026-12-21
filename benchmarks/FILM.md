# EB Engine 2.0 · Phase VI performance

[Watch River Light](../renders/River-Light.mp4) · [4K still](../renders/River-Light-4K.png) · [Camera project](../examples/River-Light.ebproject) · [Object animation project](../examples/Orbit-Study.ebproject)

## Apple M1 Pro · desktop

The four-shot timeline averaged **90.24 FPS** over 60 seconds. Seven of 5,415 intervals exceeded 25 ms. Its 95th percentile interval was 17.00 ms, slightly above the 16.67 ms budget. The editor sustained the target on average with some uneven frames.

The packaged arm64 app used Electron 45.8.2, Chromium 156.0.8078.159 and WebGPU on Apple Metal 3. The harness checked a 1920 × 1080 output canvas both before and after opening Timeline. Browser zoom fits the editor to the screen. Balanced adaptive quality varied internal rendering between 75% and 85% per dimension. An 80% scale means 1536 × 864 scene rendering. These warmed runs measure animation callbacks. The GPU column measures timestamp intervals. Neither is a measurement of physical display presentation.

| Run | Seconds | Median scale | Mean FPS | Frame p95 ms | GPU p95 ms | Frames >25 ms |
|---|---:|---:|---:|---:|---:|---:|
| Valley | 8 | 85% | 88.24 | 17.10 | 10.09 | 1 |
| Moving camera | 10 | 75% | 89.06 | 17.00 | 11.01 | 0 |
| Meadow | 8 | 80% | 86.62 | 17.00 | 10.62 | 1 |
| Waterline | 8 | 85% | 82.88 | 17.19 | 10.87 | 0 |
| Timeline loop | 60 | 80% | 90.24 | 17.00 | 11.40 | 7 |
| 25 trees and 25 boxes added | 10 | 75% | 82.63 | 17.20 | 10.75 | 0 |
| Recovered scene | 8 | 85% | 79.05 | 17.20 | 11.14 | 2 |

The [initial loop](../measurements/desktop15-first.json) used 16 lens samples and updated the timeline at every rendered frame. It averaged 71.60 FPS, with 51 of 4,297 intervals over 25 ms. The [second run](../measurements/desktop15.json) used eight lens samples and throttled playback UI updates to about 15 Hz. The sessions were separate and the baseline Valley speed also changed. These runs do not isolate the contribution of either optimization. Exports still use 16 lens samples.

The renderer tracked 56 programs from the first Valley run through the timeline loop. The camera modes share the existing composite pipeline. The 50 added objects brought the count to 58. The renderer tracked 471.3 MiB and 58 programs both before and after reopening the 50-object scene. These snapshots cover renderer allocations, with limited evidence about long-term memory growth or thermal stability.

## Verification and reproduction

After building as described in the [project guide](../README.md), run these from the project root, one at a time. The commands replace the corresponding measurements or showcase files.

```sh
npm test
"desktop/dist/EB Engine.app/Contents/MacOS/EB Engine" --bench --film
"desktop/dist/EB Engine.app/Contents/MacOS/EB Engine" --bench --film --showcase
node benchmarks/film.cjs 5176
node benchmarks/studio.cjs 5176
```

The browser tests require the local server, Playwright and hardware-accelerated Chromium. EB_PLAYWRIGHT and EB_CHROME can override their locations. Use EB_SHOTS to redirect the legacy studio screenshots. Native export checks use a temporary queue folder. River Light decoded as H.264 at 1920 × 1080, 24 FPS and 384 frames over 16 seconds. The still was 3840 × 2160. The sequence test wrote 24 PNGs from a one-second clip. Export jobs advance on a fixed clock. Interactive FPS does not predict export speed.
