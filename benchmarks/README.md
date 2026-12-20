# River Valley performance lab

Use the Apple Silicon Mac with other GPU-heavy windows idle. Browsers share a GPU, so run one job at a time. The browser runner rejects non-Apple adapters. A visible tab at refresh rate can hide workload differences.

## Repeating the tests

Use a Playwright installation in the project or set EB_PLAYWRIGHT to the absolute path of its package. EB_CHROME can point at a particular Chromium headless shell. Use the same version for both runs. The runner used Chromium Headless Shell 158.0.8127.18 on Apple Metal 3.

1. Run `npm run build` and `npx vite preview --host 127.0.0.1 --port 5198 --strictPort`.
2. In another terminal, run `npm run bench -- myrun suite 5198`. See measurements/myrun.json and renders/myrun-*.jpg.
3. Run `npm run bench -- myhold hold 5198` for a five-minute stationary soak, `npm run bench -- mypath route 5198` for the 20-second Valley to Grove return path or `npm run bench -- mycheck smoke 5198` to exercise controls, agent transactions, GPU visibility and style changes.
4. For a reference job use a separate checkout of tag valley-1.9. Install dependencies, build and serve it on 5197. Invoke the new runner from this checkout using `npm run bench -- baselineRepeat suite 5197`. A label starting with baseline skips newer UI controls.
5. Run `node benchmarks/compare.mjs measurements/baselineRepeat.json measurements/myrun.json`. The exit code flags a slowdown over 10% in GPU p95 or a drop exceeding 1 FPS. Smaller differences can still be noise. Repeat runs before drawing conclusions.

A custom run accepts comma-separated camera and profile pairs, for example `npm run bench -- myvariants valley:native,valley:balanced,valley:depth,valley:cpu 5198`. Profiles are independently reset. The depth variant tests an experimental two-level depth hierarchy only while still. Moving shots use frustum culling. Profiles affect Photoreal. Output scale sets canvas resolution. Scene scale sets the fraction of each canvas dimension rendered by the main scene pass. The final temporal resolve and film grade operate at output size. Exports bypass the adaptive governor and render the main scene at full requested size, retaining explicit geometry and reflection settings.

## Interpreting results

Each Measure job warms the selected view for 900 ms, then records five seconds each of static and panning motion after respective warmups. GPU timestamps measure covered render and compute intervals, excluding idle gaps, queue waiting, presentation, most copies and CPU preparation. A sky rebake can now be captured when it happens. Per-pass durations overlap on Metal and cannot be summed. Fused shaders share one timing. Zero-length timestamp intervals fall below timer resolution and are excluded from positive-duration statistics. Missing timestamp support leaves GPU columns blank. CPU time measures the submission work in the animation callback. Pipeline timing measures synchronous creation calls and cannot see asynchronous driver work. Memory values come from Three's resource tracker and exclude other application and driver allocations. Grass counts estimate active blades from CPU tile bounds and do not account for GPU occlusion. Drawn triangles with indirect draws are estimates.

The live inspector and JSON button summarize the latest 300 frame records. The Measure report's fixed and pan sections are separate from this rolling inspector. The long-run hold includes all frames after the first timestamp. Statistics below 60 FPS are retained even when caused by OS scheduling. No thermal or power sensors are used.

## Desktop prototype

Run `npm ci --prefix desktop` once, then `npm run dev -- --host 127.0.0.1 --port 5176 --strictPort` and `npm run desktop`. The sandboxed Electron window loads the local dev server. It requires that server and has no native filesystem bridge. `npm run bench --prefix desktop` opens a temporary window, forces a 1920 × 1080 drawing buffer and writes a 15-second stationary sample to measurements/desktop04.json.

## Command prototype

Open Agent lab or press Command-K, search a control, then select a result to locate it. Enter a settings object such as `{"bounce":1.35,"caustic":0.85}`. Preview validates IDs, types, ranges and steps before Apply. Undo and Redo group a whole proposal. This prototype receives structured parameters only. It has no model, external API, file access or arbitrary script execution.

The same registry is accessible through `window.eb.commands.search("GI")`, `snapshot()`, `preview(patch)`, `apply(patch)`, `undo()` and `redo()`. The registry covers effect sliders and performance fields. Camera presets, imports, cloud quality, overall output resolution and export actions are separate. The stack is in-memory. Reset, preset selection and camera navigation are outside the edit history.

## Individual effects

Run `npm run bench -- isolated effects 5198` for a fixed 85% scene, then vary one parameter at a time and restore it. Each change settles for 550 ms before a one-second observation. The sweep excludes governor-only controls and the depth hierarchy, which require separate scenarios. These spot checks expose broken controls and large workload changes. They are too short to assign an isolated GPU cost to an effect. A value of zero can leave shared shader work active. Use matched profiles and longer measurements to confirm a performance decision.

Run `npm run bench -- preview video 5198` to test H.264 export using installed Chrome. The runner requires a local secure WebGPU context and saves an eight-second silent pan to renders/preview.mp4. The preview is rendered at 24 fps independently of interactive frame cadence.

### Measurement files

| File stem | Workload |
| --- | --- |
| baseline19 | Fresh tagged reference, all cameras |
| profile01 | First instrumented Valley and Shoreline |
| visibility02 | CPU and indirect grass draws, Valley and Meadow |
| adaptive03, sustain03 | First adaptive test and five-minute stationary hold |
| balanced04 | Initial partitioned scene with multisampling |
| tuned04 | Selective multisampling experiment |
| variants04 | Depth, Native, MSAA and Balanced in that order |
| final04 | Full eight-camera suite with separate depth pipelines |
| checks04 | Control registry, styles and profile switches |
| traverse04, traverseFinal04 | Scripted moving camera before and after tuning |
| effects04, sustain04 | Individual controls and sustained playback |
| desktop04 | Electron prototype on the local Vite server |

Each version stores observations for the feature set available then. The table includes experiments with regressions. Do not combine them as repeated samples of the same build.

The [interactive report](http://127.0.0.1:5176/renders/Performance04.html) uses the final captured results. Run `node benchmarks/report.cjs` with the same Playwright environment variables and the Vite development server on port 5176 to check both camera pairs, search and layout.
