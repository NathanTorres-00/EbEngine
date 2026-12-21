# EB Engine for macOS · Alpha 13

[Agent panel](../renders/Native13-Agent.jpg) · [Raw measurements and long-frame samples](../measurements/desktop13.json)

## M1 Pro results

Packaged arm64 Electron 45.8.2 with Chromium 156.0.8078.159, WebGPU, Apple Metal 3. River Valley Photoreal with the editor visible. Output canvas measured 1920 × 1080. Balanced quality ran at a median 75% internal scene scale (1440 × 810). The benchmark fits the editor window to the display using browser zoom. Frame rates measure the renderer's animation callbacks. They do not measure physical display presentation.

| Test | Seconds | Mean FPS | Frame p95 ms | GPU p95 ms | Frames >25 ms |
|---|---:|---:|---:|---:|---:|
| Valley | 10 | 73.61 | 17.60 | 12.12 | 1 |
| Agent open with one on-device inference | 10 | 72.17 | 17.50 | 12.32 | 3 |
| Agent lighting and water preview | 10 | 74.09 | 17.50 | 12.26 | 2 |
| Traversal | 20 | 71.60 | 17.40 | 13.24 | 1 |
| Wildflowers | 10 | 67.59 | 17.50 | 13.76 | 2 |
| Edited Valley with tree, box and point light | 60 | 74.30 | 17.50 | 12.12 | 6 |

All averages cleared 60 FPS. The 95th percentile frame interval exceeded 16.67 ms in each run. There were 15 frames above 25 ms across the six tests. GPU p95 alone understates frame pacing variation. These are warmed results for specific scenes. Import latency, startup, arbitrary scenes, sustained thermal behavior beyond one minute and full-resolution 4× MSAA are outside this test.

The inference window includes one local request and ordinary frames after it returns. The preview asks for early morning, river mist and a 60 FPS target. The app measures the scene before the preview, then the harness times a separate preview. The model can propose additional edits. Review each line before applying. Preview and undo were checked against the original control values.

## Runtime check

A separate WKWebView feasibility run against the Alpha 11 preview returned 60.67 FPS, two intervals above 25 ms and 10.87 ms GPU p95 over ten seconds at 1920 × 1079. Different builds, window sizing and refresh scheduling limit comparison. Both runtimes rendered WebGPU. Electron keeps the existing Chromium rendering and WebCodecs workflows, native menu integration and offline bundle together. The desktop distribution includes a Swift helper for Apple Foundation Models.

## Repeat locally

From the project root on the Apple Silicon build machine, run the following commands. The benchmark replaces the Alpha 13 measurements and screenshot. It uses temporary user data and output folders.

```sh
npm run desktop:build
"desktop/dist/EB Engine.app/Contents/MacOS/EB Engine" --bench
"desktop/dist/EB Engine.app/Contents/MacOS/EB Engine" --bench --smoke
```

For the optional Blender conversion check, supply EB_TEST_BLEND pointing to a small trusted packed .blend fixture for the smoke command. The smoke test uses a temporary project destination in place of the native picker. It also tests recovery and a two-output PNG queue. The production app lets you choose the destination.
