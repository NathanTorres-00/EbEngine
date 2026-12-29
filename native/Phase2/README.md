# EB Light Lab · Phase 2

[Interactive review](Results/Review.html) · [Side-by-side film](Results/film-pair.mp4) · [Native 4K](Results/orbit-3840.mp4) · [Application](../build/EB%20Light%20Lab.app)

The native app uses the original 2,663,710 triangles and camera. The original Phase 1 app remains available as EB Render Lab. Control contains a frozen copy of the earlier source. Its build script assumes the original native directory layout. SHA-256 hashes were verified against the original files before editing.

## Working settings

Choose Lens · 12 steps and 16 samples for this film. Use 64 samples through the CLI for stills. Pin a comparison before changing the study, then drag the wipe. Playback uses one pinhole sample. For depth of field stop playback and select at least four samples. Trace scene and Trace glass produce a diagnostic 640 × 360, 16-sample image. Use the CLI to accumulate more. MetalFX is a separate CLI experiment.

| Mode | Change |
|---|---|
| 0 | Phase 1 shading branch in the current binary. Original artifacts also remain in native/Results. |
| 1 | A 40 × 12 × 44 world-space grid at 30 cm spacing. Each probe traces 128 directions for sky visibility and diffuse radiance with up to two bounces. One acceleration structure and bake per renderer instance. |
| 2 | Additional normals for the three main rocks, triplanar color, leaf transmission approximation, angle-dependent dielectric reflectance, screen-space bed search and water absorption. |
| 3 | Height-dependent scattering, sun visibility and extinction over 36 integration steps. |
| 4 | 36 steps with thin lens sampling, focus at 3.8 m. |
| 5 | Direct surface lighting control. Original atmosphere and water approximations remain active. |
| 6 | Same thin lens at 12 steps. Chosen for encoded films. |

The seven modes share one renderer. Cache data is rebuilt on app launch or shader reload. The lookup smooths across geometry boundaries and falls back to Phase 1 beyond the grid. No cache persistence, dynamic relighting, or off-camera fluid solver is claimed. A sky probe is an approximation of directional illumination. Wet rock shading, planar reflections and thin leaves are artist-tuned approximations. There is no volumetric subsurface random walk or unbiased caustic integrator.

The separate path tracer uses Metal triangle intersections, sun shadow rays, cosine sampling, survival weighting, dielectric reflection and refraction at the river and analytical sphere, and linear FP32 accumulation. The reference uses simplified materials and haze. It does not match the hybrid shader feature for feature. Each high-resolution step is split into bounded row groups. RGB band sampling approximates glass dispersion. Convergence is measured against a longer correlated estimate. Remaining noise, especially near specular water, limits error claims.

## Measurement notes

The rotated 24-position run in motion-4.json is the comparison of record. Initial sequential sweeps in s*.json had large timing drift, including the control. The rotated test compares the same camera times at four samples, excludes initial scene preparation, and records p50 and p95 nearest-rank GPU times. The scaled row includes perceptual MetalFX spatial reconstruction and an output blit. PSNR is computed from unencoded 8-bit RGB across each 4K frame, then averaged. Changes in residual luma are diagnostic and do not compensate for motion. The preview clips show every fifth frame at 6 fps. The main comparison is full cadence at 24 fps.

The three film jobs ran in fresh processes with ordinary macOS caches. Render timing starts after the static mesh, shader pipelines and shadow map are ready and includes acceleration structure creation, probe calculation, 120 frames, readback, encoding and finalization. Process time also includes startup from main. The main movie link is run 1. All three decoded to 120 frames at 3840 × 2160 and 24 fps. The Phase 1 median was measured in a different session. The still timing log contains single trials including probe setup. Monitor power and thermals over longer sessions before extrapolating. The 60-second Valley acceptance film remains a later gate.

## Reproduce

Use the macOS Swift and C++ toolchain, Metal ray query support, Node.js, FFmpeg and ffprobe. From repository root, use a scratch directory to avoid overwriting the saved experiments.

```bash
bash native/build.sh
exe="$PWD/native/build/EB Light Lab.app/Contents/MacOS/eblab"
mkdir -p native/build/repeat2
cd native/build/repeat2
"$exe" smoke
"$exe" study 3840 4 0 5
"$exe" compare 3840 4
"$exe" movie 3840 16 6
"$exe" still 3840 64 6
"$exe" path 640 512 0
"$exe" path 640 512 1
"$exe" path 640 32 2
"$exe" path 3840 32 0
```

Path kind 0 is the river, 1 adds the test sphere and 2 stops at the first opaque hit. Path output includes raw RGBA32F checkpoints. The compare command writes 96 BGRA frames, around 3.2 GB, and requires MetalFX. The saved analysis and preview clips are in Results. To repeat the analysis with newly generated BGRA frames use Phase2/Measure.mjs and Phase2/Proofs.sh with matching inputs in Results. The temporary motion frames can be discarded after analysis. Crops.sh recreates detail images. Review.mjs rebuilds the page from the measurements and checks references. App bundles, images and movies are local workspace artifacts excluded from Git. Keep the media alongside the review.

Gate 3 has not started.
