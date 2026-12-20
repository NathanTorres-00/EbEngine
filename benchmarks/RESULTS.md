# EB Engine 2.0 Alpha 04 · Apple M1 Pro

The comparison uses the original Git tag `valley-1.9` and the final split-pipeline implementation. Both use 1920 × 1080 output, High clouds, Chromium Headless Shell 158.0.8127.18 and an Apple Metal 3 adapter with timestamp support. Balanced reconstructs full-sized output from a 75–85% scene pass. This measures the overall tradeoff including a change in resolution and sample count. It does not establish a same-quality speedup.

## Recorded results

| View | Mode | 1.9 GPU p95 | Alpha GPU p95 | Alpha FPS | Frames over 25 ms |
| --- | --- | ---: | ---: | ---: | ---: |
| valley | Fixed | 13.04 ms | 10.09 ms | 60.00 | 0 |
| valley | Pan | 15.73 ms | 12.19 ms | 59.80 | 1 |
| bluff | Fixed | 9.76 ms | 5.51 ms | 60.00 | 0 |
| bluff | Pan | 11.60 ms | 6.36 ms | 60.00 | 0 |
| meadow | Fixed | 14.16 ms | 9.44 ms | 60.00 | 0 |
| meadow | Pan | 15.94 ms | 12.59 ms | 60.00 | 0 |
| crown | Fixed | 10.75 ms | 12.58 ms | 60.00 | 0 |
| crown | Pan | 13.63 ms | 13.24 ms | 60.00 | 0 |
| river | Fixed | 12.06 ms | 11.08 ms | 60.00 | 0 |
| river | Pan | 12.13 ms | 12.91 ms | 60.00 | 0 |
| grove | Fixed | 11.73 ms | 9.71 ms | 58.00 | 1 |
| grove | Pan | 12.79 ms | 12.65 ms | 60.00 | 0 |
| flowers | Fixed | 13.24 ms | 15.67 ms | 60.00 | 0 |
| flowers | Pan | 15.14 ms | 15.66 ms | 60.00 | 0 |
| shore | Fixed | 13.24 ms | 10.81 ms | 60.00 | 0 |
| shore | Pan | 15.67 ms | 13.30 ms | 60.00 | 0 |

The final suite meets 13 ms GPU p95 in 12 of 16 samples. The opening pan reduces p95 by 22.5%. The regression checker flags the fixed views of Crown and Flowers for higher GPU p95, plus Grove for one long interval that dropped its short-window average to 58 FPS. Earlier runs also show variability. The Grove stall cannot be attributed to an individual pass from these timestamps.

The scripted 20-second route averaged 59.95 FPS with one interval over 25 ms and 14.29 ms GPU p95. This is a camera test, not the free-navigation system scheduled for a later sprint.

## Engineering decisions

- In the first instrumented Valley pan, scene geometry and materials, presentation, and the temporal/composite stage had the longest median GPU intervals. Other views change the order. Apple GPU timestamps overlap and give no isolated cost for fused effects. The final Valley pan medians were 5.3, 2.8 and 2.6 ms respectively.
- GPU grass culling remains optional. Early CPU versus GPU pan p95 was 12.19 vs 14.16 ms in Valley and 14.70 vs 15.27 ms in Meadow. This experiment checks a few dozen patches. The CPU already culls patches efficiently, while the indirect path still issues draw commands for empty groups.
- In the first partitioned build the opening pan submitted roughly 5.04 million triangles over 224 draws. The simpler final setting with unsplit terrain and rock clusters submitted 5.41 million over about 142 draws. The aspirational 15–30% geometry reduction was not demonstrated. The timing improvement is from the combined rendering changes.
- The final four-profile pan comparison measured GPU p95 at 11.40 ms for the depth profile, 13.83 ms for Native, 12.78 ms for adaptive MSAA and 11.80 ms for Balanced. Depth culling runs only while stationary, so its pan uses the indirect frustum path.
- The first Electron desktop prototype used version 45.8.2 at 1920 × 1080. It averaged 69.91 FPS over 15 seconds, with nine intervals over 25 ms and GPU p95 of 14.35 ms. Window refresh scheduling differs from the headless browser. The desktop prototype depends on the dev server.

## Individual controls

The fixed-scale sweep returned 64 single-setting observations and one reference without browser errors. The remaining eight settings govern feedback or require a dependent mode. The reference median GPU time was 10.16 ms. With dense grass disabled it was 5.05 ms, the lowest observation. This is a useful lead for future work. Short samples with variable GPU clocks cannot assign the difference to grass alone. Reprojection handles camera motion, with depth and brightness tests for changing water and foliage. There are no object motion-vector buffers.

## Sustained playback

The final five-minute stationary test returned **53.07 FPS** over 15,926 intervals. GPU p95 was 14.09 ms, frame p95 was 16.8 ms and 576 intervals exceeded 25 ms. Only two of those long intervals preceded frame index 14,907. Late CPU submission spikes reached 82.7 ms even at the 75% resolution floor. System load was extremely high when checked later, but this does not establish the cause during the run. The earlier Sprint 03 test recorded 59.986 FPS over 17,996 intervals, one over 25 ms, with 11.49 ms GPU p95. The sustained 60 FPS release gate remains open.

See [final recording](../measurements/sustain04.json) and [earlier recording](../measurements/sustain03.json). The frame p95 alone masks the end-of-run stalls. The two different builds and operating conditions prevent causal attribution to a specific change.
