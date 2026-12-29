# EB Render Lab · First light

Open [the milestone review](Results/Review.html) in a local browser, or launch [EB Render Lab](build/EB%20Render%20Lab.app). This is a local development application with an ad hoc signature. It is separate from the 2.0 app. All benchmarks were taken on the M1 Pro in [hardware.txt](Results/hardware.txt). No hosted services or credentials are required.

## Phase 0

The benchmark loaded the original [River Light project](../examples/River-Light.ebproject) in a temporary copy of the 2.0 desktop harness and used the existing dist bundle. The fixture includes the lighting settings, camera tracks and terrain seed. The baseline starts at the queue command after load. The 35 ms poll and renderer responsiveness affect observed completion time. The results include initial use and subsequent trials within one session. The source hashes of distributed assets and the project are recorded in [legacy-assets.sha256](Results/legacy-assets.sha256). They do not represent a guarantee of exact simulation replay.

| Loaded 2.0 job | Median of three |
|---|---:|
| 1080p PNG, 8 samples | 0.237 s |
| 4K PNG, 8 samples | 3.045 s |
| 1080p River Light, 384 frames | 23.123 s |
| 4K opening shot compressed to 24 frames | 3.618 s |

## Phase 1

The C++ generator creates 2,663,710 triangles from seed 120491. It reuses existing [Poly Haven scan maps and attributions](../README.md#L139). The Swift renderer uploads one static vertex buffer and creates a 4096² sun shadow map. Each camera has its own color, depth, reflection, accumulation and readback textures. Reflection reuses the per-view depth allocation before the main pass. The depth attachment provides visibility. Linear view distance in color alpha supports the water composite. The final output uses a filmic curve and approximate gamma encoding. Samples are subpixel raster samples of the same simulation time.

The 1280 × 720 preview draws on demand and during playback. Move the camera with the sidebar, pin a reference and change a pass to compare using the wipe. Scrubbing or playing recalls the animated camera. Pause before inspecting multiple samples. Export 4K saves the current pass as PNG. Use Load Metal shaders with a trusted compatible River.metal file during development. The CLI runs the automated tests and writes movies. Live physical output and a full authoring editor are outside this gate.

| Measurement | Result |
|---|---:|
| Ready from inside process, one launch | 0.246 s |
| 1080p moving frame, one sample, GPU p50 | 10.07 ms |
| 4K moving frame, one sample, GPU p50 | 22.07 ms |
| 4K 16-sample PNG, warmed median | 0.694 s |
| 4K 64-sample PNG, single study | 1.855 s |
| 4K 16-sample H.264, 120 frames | 43.04 / 43.66 / 46.81 s |
| Two independent offscreen cameras, 1080p + 720p, paired wall p95 | 19.60 ms |

The movie clock starts before output texture creation and encoder launch and ends after FFmpeg closes the H.264 file. The process time includes renderer initialization. Each movie trial was a fresh process with ordinary system caches. Run 1 preceded the UI build, runs 2 and 3 followed it. All three used the same bounded submission version of the rendering path. The final UI build reproduced the 16-sample still byte-for-byte. GPU percentiles use nearest rank. Serial pass timings are separate from integrated timings. Process peak RSS excludes the encoder and overlaps the Metal allocation figure. Thermal state snapshots cannot establish sustained thermal behavior.

**Known limits.** Early 16-sample movie attempts faulted twice. Constraining map selection and splitting the submissions every four samples resolved the tested case. The exact cause remains uncertain. The renderer has a fixed world, direct sunlight, ambient fill, cutout-free mesh foliage, approximate optical and volumetric effects, and a static shadow footprint. Foreground rocks show facets, leaves can intersect, and fine branches and highlights can shimmer in motion. Water uses an animated optical surface. Fluid simulation, independent tree motion, multi-bounce GI and path tracing have not been added. The 2.0 Valley and 3.0 riverbank differ. No renderer speedup or one-minute Valley throughput follows from this test. The two-view check measures sequential offscreen renders and deterministic replay, not a display refresh guarantee.

**Next review.** Inspect highlights, leaf silhouettes and shadow detail in the orbit. The largest serialized cost was the combined water, occlusion, haze and accumulation pass. A useful next comparison would isolate haze sampling and reflection resolution before adding indirect light. Gate 2 awaits approval.

## Reproduction on Apple Silicon

Use the macOS Swift/C++ toolchain, Metal device access, and FFmpeg with VideoToolbox and ffprobe on PATH. Shader compilation uses Metal at runtime. The legacy run needs the 2.0 dist bundle and desktop Electron installation. Run from the repository root. The baseline and review scripts write to native/Results and replace their namesake artifacts. Archive existing evidence first if needed.

```sh
bash native/Tools/baseline.sh
bash native/build.sh
open "native/build/EB Render Lab.app"
```

For isolated native runs use a new directory. The CLI uses the current directory for all results and overwrites corresponding filenames. Movie width should be a multiple of 32 for even 16:9 output. The included legacy and native tests used 1920 and 3840.

```sh
exe="$PWD/native/build/EB Render Lab.app/Contents/MacOS/eblab"
mkdir -p native/build/repeat
cd native/build/repeat
"$exe" smoke
"$exe" bench
"$exe" dual
"$exe" still 3840 64
mv pass-0.png study64.png
"$exe" passes 1920 4
for trial in 1 2 3; do
  "$exe" movie 3840 16 || exit 1
  ffprobe -v error -count_frames -show_entries stream=width,height,nb_read_frames,r_frame_rate orbit-3840.mp4
  cp orbit-3840.json "trial-$trial.json"
done
```

Run `node native/Tools/review.mjs` from the repository root to verify the saved results and regenerate the review. It also requires the historical first-light, second and third draft PNGs in native/Results. App binaries and large media stay local and are ignored by Git. Keep the Results directory alongside the review. The source archive alone does not include those files.
