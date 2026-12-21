# EB Engine 2.0.0 on Apple M1 Pro

[Final data](../measurements/final20.json) · [First run](../measurements/final20-first.json) · [Alpha 15](FILM.md) · [Shutter Study](../renders/Shutter-Study.mp4)

## Reading the results

The packaged Apple Silicon build uses Electron 45.8.2, Chromium 156.0.8078.159 and WebGPU on Apple Metal 3. The editor uses a 1920 × 1080 output canvas with zoom to fit the display. Scale is the median internal linear resolution. Balanced playback at 75% renders 1440 × 810 before presentation. The harness checks canvas size again with the timeline open and for each object trial.

The FPS measurement counts animation callbacks during warmed playback. It cannot establish when a frame reached the display. Frame intervals include time outside the renderer. GPU timing combines overlapping timestamp intervals once. The raw data includes callback delay, CPU timing, pass timings, memory and up to 50 long frames per test. A 60 FPS average can include visible stalls. The strict 16.67 ms column counts even small deviations such as a 16.7 ms interval. The last two columns count intervals over 25 ms and one thirtieth of a second.

## Measurements

| Scene | Frames | Scale | FPS | GPU p95 ms | Frame p95 ms | Frame p99 ms | Worst ms | >16.67 | >25 | >33.33 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Valley | 574 | 75% | 71.71 | 21.89 | 25.70 | 34.20 | 42.30 | 188 | 45 | 11 |
| Moving | 851 | 75% | 85.10 | 11.67 | 17.30 | 17.60 | 25.20 | 190 | 1 | 0 |
| Meadow | 692 | 85% | 86.42 | 10.03 | 17.10 | 17.60 | 25.10 | 137 | 1 | 0 |
| Water | 693 | 85% | 86.53 | 10.22 | 17.00 | 17.60 | 18.60 | 126 | 0 | 0 |
| Timeline | 5198 | 75% | 86.62 | 12.71 | 17.30 | 25.00 | 92.30 | 1024 | 43 | 10 |
| Large | 831 | 85% | 83.02 | 10.68 | 17.50 | 17.60 | 17.70 | 196 | 0 | 0 |
| Reopened | 624 | 80% | 77.84 | 11.93 | 17.50 | 22.60 | 33.40 | 163 | 3 | 1 |
| ObjectOff | 960 | 75% | 120.00 | 1.64 | 9.20 | 9.30 | 9.50 | 0 | 0 | 0 |
| ObjectOn | 962 | 75% | 120.19 | 1.97 | 9.10 | 9.30 | 12.10 | 0 | 0 | 0 |
| ValleyObjectOff | 1210 | 75% | 80.64 | 11.73 | 17.20 | 17.60 | 17.70 | 315 | 0 | 0 |
| ValleyObjectOn | 1127 | 75% | 75.07 | 12.58 | 17.30 | 19.10 | 196.30 | 342 | 5 | 2 |
| InteractiveObjectOn | 1246 | 65% | 83.04 | 11.19 | 17.40 | 17.60 | 42.30 | 299 | 4 | 2 |

**Interactive is the recommended working profile for animated objects in River Valley.** It rendered at 1248 × 702 and averaged 83.04 FPS. Balanced averaged 75.07 FPS with blur and 80.64 without. In the same Balanced comparison, the GPU p95 increased by 0.85 ms. Balanced had a 196.3 ms outlier with blur. The preceding frame spent 103 ms on the CPU and recorded 10.62 ms on the GPU. The capture does not identify which CPU operation blocked. Interactive still had four intervals above 25 ms. No profile establishes a locked 60 FPS in the valley.

The [intermediate run](../measurements/final20-unbounded.json) searched for neighbouring velocities across the whole image. The final build bounds that search to the projected region of the animated geometry plus a safety margin. The 1080p blur PNG was byte-identical. The number of intervals over 25 ms fell from 71 to 5 in the 15-second Balanced blur trial. The control trial without blur also improved, from 68.14 to 80.64 FPS. Separate sessions vary enough that the entire improvement cannot be attributed to the shader change.

River Light averaged 86.62 FPS with 43 intervals over 25 ms and a worst interval of 92.3 ms. Alpha 15 recorded seven intervals over 25 ms under its original adaptive policy. The final run missed that pacing baseline. These warmed runs exclude project loading, shader startup and profile changes.

The timeline test loops the four River Light shots for 60 seconds. Moving covers 10 seconds of camera travel. Large and Reopened exercise 50 added objects and recovery. ObjectOff and ObjectOn loop the two-second Shutter Study in an empty studio for eight seconds each. ValleyObjectOff and ValleyObjectOn run the same rig and camera raised five metres in Photoreal for 15 seconds each. All object cases use a 270° shutter, with camera blur and depth of field off. The off case preserves the same scene render and antialiasing.

The first run captured six intervals above 25 ms in 5,643 timeline frames, including a 144.9 ms pause. The prior frame recorded 6.3 ms CPU and 10.1 ms GPU. That evidence does not isolate the cause. The subsequent build avoids sorting already ordered timestamp intervals and adds callback delay telemetry. Stable quality also limits isolated preview time steps to 25 ms and catches up gradually. It allows sustained slower cadences after two intervals. This changes the camera jump after a stall and leaves the measured frame intervals intact. Export advances on a fixed frame clock.

## Repeat locally

Run from the project root on the Mac. The suite uses temporary app data. The film command replaces the final benchmark JSON. The motion command replaces both comparison PNGs and the two-second MP4.

```sh
npm test
npm run desktop:build
"desktop/dist/EB Engine.app/Contents/MacOS/EB Engine" --bench --film
"desktop/dist/EB Engine.app/Contents/MacOS/EB Engine" --bench --film --motion
```
