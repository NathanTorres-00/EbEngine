# EB River Lab · Phase 5

[Open the interactive review](Results/Review.html) · [Native 4K](Results/native.mp4) · [Comparisons](Results/review.mp4) · [Final app](build/EB%20River%20Lab%20Plus.app)

The final local build is EB River Lab Plus. The earlier EB River Lab bundle preserves the first wildlife pass. Pick a route in the app and scrub the 48 frames. Use Pin comparison to hold the current image. Playback advances a frame per render, while exports use a fixed 24 fps clock. All five routes cover the same two seconds of simulated time. The combined reel cuts between these separate shots.

## What changed

| Stage | Test |
|---|---|
| 7 | Phase 4 valley and original ripple approximation on new camera paths |
| 8 | Four additional river rocks, bed-driven current, underwater shading and a world-space foam field. The waterfall inflow is already active. |
| 9 | Shelf, falling sheets, ballistic spray and underwater bubbles |
| 10 | Rain clearing on the Rain route, including streaks, rings and haze |
| 11 | Birds, school of trout, butterflies and small floating particles |
| 12 | Revised trout surface, eyes, tail and fins, rounded bubbles |

The primary geometry has 5,658,074 static triangles in the final scene. The animal and spray draw is separate and regenerated per frame. The camera and reflected view reuse that geometry. The fixed shadow map and lighting probes exclude moving actors. Birds and fish follow procedural paths with individual motion. They do not avoid collisions or feed forces into the water. The disturbance experiment uses a prescribed moving force.

## Ocean references and boundaries

The sibling Ocean project provided the design references in src/lab/solver.js, src/lab/coupling.wgsl, src/open/history.wgsl, src/open/reef.wgsl, src/open/refine.wgsl, src/sheets.js, src/whitewater.js and src/foam.js. River Lab calculates a CPU cache with C++ and samples it in Metal. No Ocean GPU timing is used. The steady field comparison runs the existing nature/flow.js channel function with the sampled test depth. That function calculates one steady field and is a lower-cost reference.

Tools/water.cpp computes shared depth fluxes, velocities and foam on a 192 × 256 grid. The bed uses the same elevation function as the mesh and simplified analytic footprints for the four boulders. Each 12.5 cm cell stores a free-surface offset, two velocities and foam for rendering. Four 1/96 s steps separate output frames. Two seconds of preroll precede two seconds of cached states, totaling 36 MiB. The boundaries are open, with additional inflow at the falls. The increase in storage is physical within the prescribed transient. The accounting residual applies only to the grid. Flow outside this patch fades into the earlier ripple surface.

A 2D section with 1,800 particles blends 95% FLIP velocity increments with grid velocities. The coarse and fine grids and a variable pressure-iteration trial test cost and impact sensitivity. The latter changes solver effort on one grid. It does not implement spatial adaptive refinement. Impact counts from the uniform fine grid drive foam generation. The visible sheets, bubbles and ballistic spray are separate visual approximations. Their water volume is not transferred back to the solver. The narrow sheet streaks, surface transition, bubble edges and animal intersections remain visible limitations. Rain alters appearance without adding volume. The optical model uses screen-space refraction and a planar reflection with underwater attenuation.

## Measurement

The Apple M1 Pro ran three 720p cycles at four samples, nine moving frames per route after warmup. Stages 7 through 11 rotated order. Stage 12 was tested separately. Repeating frame 22 after the move checks raw pixel equality. Tools/check.mjs also compares PNGs across process restarts, tests the 4K master replays and decodes the movies to verify presentation times, frame counts, resolution and duration. This checks determinism at the tested times. It does not eliminate flicker in motion.

The 1080p comparisons use four samples. Native 4K movies use eight, with separate 16-sample PNGs. Each movie timing covers one run including the lighting bake, frame rendering, GPU readback, VideoToolbox encoding and file finalization. It excludes static scene startup, simulation baking and concatenation. The initial stage 11 rain export overlapped a development preview. Final 4K figures use stage 12 only. Metal allocation at completion and process high-water RSS overlap on unified memory and should not be added. No full-length thermal or peak Metal trace is claimed.

The main review links to raw timing files. Results/basin.json records three full rebuilds, integrity checks and filesystem reads with normal OS caching. The source key covers solver and geometry code and the displacement map. The build validates the cache digest before reuse. The app opens the baked bundle and directly indexes snapshots. Tools/wake.cpp compares the same simulation with and without the moving driver, then removes the driver for the last second.

## Reproduce

Use macOS, Xcode, Node, FFmpeg and ffprobe. Run in a fresh copy of native/Phase5 to preserve the evidence. Keep Results/draft/s11-w0-Falls.png for the development comparison. The phase uses the existing scans, field assets and project files relative to this directory. The CLI reads EB_SCENE for stage and EB_WEATHER for the inherited lighting preset.

```bash
mkdir -p Results
bash build.sh
node Tools/basin.mjs
bash Tools/wake.sh
bash Tools/collect.sh
bash Tools/film.sh
bash Tools/detail.sh
bash Tools/pairs.sh
bash Tools/reels.sh
node Tools/check.mjs
node Tools/report.mjs
```

The build defaults to EB River Lab. Set EB_APP for a separate bundle, as in the final local build. For a single route use travel followed by width, sample count, lighting mode 6 and route index (0 River, 1 Falls, 2 Rain, 3 Flock, 4 Trout). The valley command runs the short camera tests. The generated media and app are local workspace artifacts.
