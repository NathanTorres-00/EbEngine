# Phase III · Exploring River Valley on Apple M1 Pro

[Movement tests, gallery and camera comparisons](http://127.0.0.1:5176/renders/Explore09.html) · [Camera path export](../renders/Valley09.mp4) · [Controls](../README.md)

## Movement

The production preview used Chromium Headless Shell 158.0.8127.18 on Apple Metal 3 with hardware timestamp queries. The [movement runner](explore.cjs) drove the same menus and keyboard handlers as the studio. Each route warmed up for 650 ms. All eight runs averaged 60.00 FPS to two decimal places, with no intervals above 25 ms. The display canvas was 1920 × 1080. Balanced can vary scene scale from 75% to 85% and adjust shadow and GI work.

| Route | Sample duration (s) | GPU p95 (ms) |
|---|---:|---:|
| Walk from Meadow | 4.5 | 14.48 |
| Wade at Shoreline | 4.5 | 13.89 |
| Orbit from Grove | 4.5 | 15.73 |
| Run from Meadow | 3.3 | 14.17 |
| Two saved views | 7.0 | 15.53 |
| 500 m region | 6.2 | 9.92 |
| 1 km region | 8.4 | 8.52 |
| Ascending flight | 3.5 | 14.88 |

The [raw movement data](../measurements/explore09.json) include sampled poses, tracked memory, per-pass costs and cell counts. The two streaming tests followed a corridor from the opening toward the uplands. Streaming recycled 25 grass cells through 574 fills across all eight runs. Ground cover shuts off when more than 24 m above the floor. The far hills use simpler vegetation. These routes cannot establish frame rate at every point or during prolonged use.

The separate control sweep changed each of the 28 controls and captured a second of total frame time after 450 ms with adaptive quality off. Controls that change movement also change scene content. The samples exercise the settings and are too short to infer isolated effect costs. Curves, timing and loop options may require a full playback to see the result.

## Reproduction

Use the [benchmark setup](README.md) for Playwright and the local servers. Run one GPU job at a time. Choose new labels to preserve the reference files.

1. Run `npm test` and `npm run build`. Start the preview on port 5198.
2. Run `node benchmarks/explore.cjs repeatTravel 5198` for the movement routes, bookmarks, controls and stills.
3. Run `npm run bench -- repeatViews valley,bluff,meadow,crown,river,grove,flowers,shore,submerged` for the camera suite, then `npm run bench -- repeatRoute route` and `npm run bench -- repeatHold sixty`.
4. Run `npm run bench -- repeatMovie pathVideo` for an eight-second H.264 movie in Chrome. This uses the offline export pipeline. The runner verifies camera restoration.
5. Use `node benchmarks/explore-report.cjs` against port 5176 for the report, keyboard, bookmark UI and style switching checks.

## Camera checks

All 18 segments of the [final camera suite](../measurements/alpha09.json) averaged 60.00 FPS to two decimals with no frame intervals above 25 ms. Each preset warmed up for 900 ms before each five-second fixed and pan sample. The median scene scale was 75% across all nine pan profiles and eight movement tests, equivalent to 1440 × 810 before reconstruction. Peak tracked memory in the movement report was 483 MiB, excluding driver and browser allocations.

In the [first run](../measurements/first09.json) the fixed Submerged camera had one interval above 25 ms and averaged 59.80 FPS. The movie review then exposed a strip of geometry crossing the bank. The outer terrain had included vertices appended during mesh refinement. The fix restricts the join to the original regular grid. The repeat gave 60.00 FPS at Submerged. The earlier dropped frame remains unexplained.

Compared with [Alpha 08](../measurements/phaseII.json), Riverbed and Grove added 1.77 and 1.64 ms respectively at GPU p95 during the pan. The most demanding Alpha 09 pan was Flowers at 15.66 ms. Measurement variation and adaptive quality changes limit attribution. Timestamp queries cover timed GPU work and exclude some copies and presentation. The 60 FPS target is met for these routes in Balanced. Native resolution, all-day thermal behavior and other hardware remain untested.

The final [60-second hold](../measurements/hold09.json) averaged 60.00 FPS at 12.45 ms GPU p95. The [20-second Valley–Grove return](../measurements/route09.json) averaged 60.00 FPS at 14.42 ms GPU p95. Both had zero intervals above 25 ms.
