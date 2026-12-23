# Renderer architecture

## Ownership of state

Keep native/Phase673 unchanged. Build 6731 and 674 in isolated trees. Promote tested interfaces into native/Shared only after both clients consume a fixture. Swift owns orchestration and reporting, C++ prepares geometry and simulation, Metal performs rendering. Blender stays offline. Start with adapters around the existing paths.

| Boundary | Producer → consumer | Required fields and test |
|---|---|---|
| Scene snapshot | Core/Scene.cpp → raster and tracer | Meters, axes, winding, transform and inverse, time and immutable assets. Compare transformed landmarks and normals. |
| Geometry | Core/Forest.h, Alpine.h, Life.h → acceleration and visibility | Instance, primitive, persistent surface ID, UV, tangent, material, topology version and previous position. Validate hit identity through motion. |
| Surface | Material.metal → evaluate, sample and PDF | Linear parameters, texture encoding, sidedness, layer order, medium pair, roughness convention and feature mask. Test sample weighting. |
| Water | Tools/water.cpp and Core/Cascade.h → visibility, transport and motion | Height or surface mesh, velocity, density, foam, medium and time. Trace the same crossing from both sides. |
| Camera | Lab/Expedition.swift → Lab/Renderer.swift and tracer | Original projection, crop, focus, aperture, pose at shutter times and pixel convention. Match eight views and the submerged probe. |
| Lighting | Metal/Transport.metal → integrators | Emitter IDs, distribution and PDF, sky, sun disk and masks. Audit direct and emitter-hit contributions. |
| Output | FrameGraph and FilmSink → validation | Float radiance, sample count, variance, channels, display transform, output encoding and timestamps. Round-trip ramps and hashes. |

## Execution

Compile immutable scene data once per valid asset revision. Build a frame snapshot for transforms, deforming geometry, illumination, medium and shutter. Derive separate visibility, shadow and ray lists with contribution checks. Raster preview and hybrid consumers report unsupported features. Reference rendering stops on an unsupported required property unless the study explicitly names its substitute.

In strict mode generate independent indexed samples, intersect, update segment transmittance, evaluate emission and direct light, select a scattering event, update throughput and medium state, continue or terminate, then accumulate raw radiance and moments. Use documented path limits and compare a deeper run before accepting truncation. Test roulette and count non-finite values before correction. Keep raw output separate from denoising, grading, exposure and video.

## Invalidation rules

- Changing geometry or animation invalidates affected acceleration structures, motion, visibility and radiance. Refit only when topology permits.
- A material, light or medium edit invalidates affected transport and temporal history. Reuse simulation only if physical inputs are unchanged.
- Changing camera, lens or shutter invalidates sampling and camera-dependent geometry preparation. Check impacts on simulation regions.
- A display-only grade can reuse compatible linear output. Color-space or sensor changes require revalidating the transform chain.
- A cut, seek, disocclusion or invalid surface ID clears affected history. Rebuild from deterministic preroll for a development resume.
- A cold export always regenerates required film-dependent data. Reusable imported assets carry source hash, conversion recipe and version.

## Rollback

Version all data contracts. Add a feature toggle for each experimental pass and record the chosen path in the manifest. Preserve the last verified executable, configuration and dependency map. Keep the previous reference available until the replacement reproduces its fixtures.
