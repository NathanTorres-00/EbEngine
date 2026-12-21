# Phase IV · EB Studio · M1 Pro

The editor reached the 60 FPS target on average across all 18 camera tests. Two longer runs each had one frame exceeding 25 ms. The most demanding pan was Flowers, leaving 1.14 ms between the 95th percentile GPU time and a 16.67 ms frame budget.

Chromium 158 headless with hardware WebGPU on Apple Metal 3, Balanced quality, 1920 × 1080 output with editor panels open. Internal resolution adapts. At 75% the scene renders at 1440 × 810. These warm runs measure playback with edits present. They exclude import, scene loading and active sculpt latency. Arbitrary assets, native-resolution rendering and the desktop shell are outside these measurements.

| Workload | Median scale | Average FPS | GPU p95 (ms) | Frames over 25 ms |
|---|---:|---:|---:|---:|
| Edited Shore, 10 s | 80% | 60.00 | 11.93 | 0 |
| Empty template with three primitives and point light, 8 s | 85% | 60.00 | 1.11 | 0 |
| Traversal, 20 s | 75% | 59.95 | 13.50 | 1 |
| Hold, 60 s | 80% | 59.99 | 12.65 | 1 |

![Shore with six new objects, a vegetation layer and a transform gizmo](../renders/Studio11-Workload.jpg)

## Camera checks

Each fixed and pan sample lasted approximately five seconds and averaged 60.00 FPS. Median scale was 75% for each camera. No frame exceeded 25 ms in these tests.

| Camera | Fixed GPU p95 (ms) | Pan GPU p95 (ms) |
|---|---:|---:|
| Valley | 12.98 | 14.22 |
| Bluff | 7.34 | 10.16 |
| Meadow | 13.37 | 14.16 |
| Crown | 12.13 | 13.30 |
| River | 11.60 | 12.98 |
| Grove | 12.58 | 13.37 |
| Flowers | 14.29 | 15.53 |
| Shore | 11.73 | 13.11 |
| Submerged | 11.21 | 12.45 |

[Camera data](../measurements/alpha11.json) · [Editor data](../measurements/edits11.json) · [Traversal](../measurements/route11.json) · [Hold](../measurements/hold11.json)

## Reproduction

Build with npm run build and serve dist with Vite preview on port 5198. Set EB_CHROME to a hardware-accelerated Chromium executable and EB_PLAYWRIGHT to the Playwright module. Run sequentially.

```sh
node benchmarks/valley.cjs editsRepeat editor
node benchmarks/valley.cjs cameraRepeat valley,bluff,meadow,crown,river,grove,flowers,shore,submerged
node benchmarks/valley.cjs routeRepeat route
node benchmarks/valley.cjs holdRepeat sixty
node benchmarks/studio.cjs 5176
```

The final command targets the dev server. It checks search, favorites, grouping, drag transforms, undo, painting, OBJ, texture, HDR and EBV import, then save and reopen. The optional Blender check uses /tmp/eb11-fixture.blend when present. The local run included this check using Blender 5.2.3.
