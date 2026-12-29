# EB Geometry Lab · Phase 3

[Review the comparisons](Results/Review.html) · [4K orbit](Results/orbit-3840.mp4) · [Application](build/EB%20Geometry%20Lab.app)

Open Geometry Lab, choose the bend, rock, crown or bank and pin a comparison. Select a new option and move the wipe. For the cliff, pin Base and compare Auto, Fine or LOD. The standalone cliff preview uses its own material and camera. Return to hybrid for river still export.

## Results on 21 December 2026

Three fresh processes per movie setting with the normal macOS caches. The five-second 4K orbit took 58.79, 64.91 and 61.58 seconds to export. The Phase 2 median was 51.31 seconds. The new film keeps the original camera and 16-sample lens. At 61.58 seconds the new median is about 20% higher. The 4K film runs were collected during development before the final importer and report changes. The 1080p trials use the final app. Compare the ranges in Review.html before attributing a change to geometry. Timings come from GPU command buffers and monotonic process clocks. No sustained one-minute benchmark, peak Metal trace, thermal soak or separate encoder and disk breakdown is available. The H.264 files report yuv420p and lack explicit color primaries and transfer tags.

The empty test clears the output of a 1080p surface set with no mesh, textures for materials, acceleration structure or shaders. It is a lower bound. Loaded-world Metal allocations include the renderer. Process RSS is separate. The 96-page terrain cache belongs to a cliff demonstration. Riverbend still uses a full resident mesh for rasterization, shadow casting and ray queries. Test camera-path prefetching before integrating these pages with the river. The forest uses procedural geometry and ash meshes. The riverbank edit rebuilds dependencies from seeds and does not simulate changing flow.

The River Light importer extracts this project's terrain generator at build time, reuses the film curves and solar function and converts Z handedness. Changes to the generator layout require checking Tools/assets.mjs and Core/Valley.h. The vegetation uses a different random generator. Lighting, sky, water and grading differ. This is a camera and terrain comparison. Full Valley reconstruction remains a separate phase.

## Reproduction

Run from native/Phase3 on an Apple silicon Mac with Xcode, Node, FFmpeg and ffprobe. build.sh reads the existing project scans and field assets. Materials.json defines the three surface slots. The build bakes displacement and cliff pages. Images, films and the app are local workspace artifacts. Keep the media alongside the review. These commands write a new directory and fail if it already exists.

```bash
bash build.sh
bash Tools/sample.sh check
exe="$PWD/build/EB Geometry Lab.app/Contents/MacOS/eblab"
cd Results/check
"$exe" empty
"$exe" passes 1920 4 3
"$exe" movie 3840 16 6
mkdir still
(cd still && "$exe" still 3840 64 6)
MTL_DEBUG_LAYER=1 "$exe" smoke
```

The still command writes pass-0.png and pass-0.json. Preserve those from the pass sweep in a separate folder if repeating both. The archived 64-sample files use the name final64. EB_SCENE selects 0 original, 1 relief, 2 forest, 3 translated film or 5 raised bank. EB_CULL selects 0 full draw, 1 frustum or 2 additional depth testing. The four numeric movie settings used here are 1920 4 2 for River Light, 1920 4 3 for canopy, 3840 16 6 for orbit and 3840 64 6 for the still. Arguments are width, samples and lighting mode.

The review uses Results/trial1 through trial3 for short trials, Results plus repeat2 and repeat3 for orbit, and the saved Phase 2 and Legacy films. Earlier experiments at the top level include the failed atomic compaction, first cliff edges and an earlier lighting variant of legacy.mp4. Use trial1/legacy.mp4 for the solar-matched flight. From native/Phase3 regenerate the packet with the commands below.

```bash
bash Tools/pairs.sh
node Tools/verify.mjs
node Tools/report.mjs
```

Verification checks presentation timestamps, dimensions, duration, cadence, decoded frame count, reversal image equality, page load limits and visibility errors. The logs retain individual frame times. The most informative output is the interactive review. Source and input hashes in verified.sha256 refer to this workspace.
