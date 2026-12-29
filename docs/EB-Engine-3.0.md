# EB Engine 3.0
**Design review 01 · Proposed plan · macOS on Apple Silicon · Proprietary**

![River Valley from the existing 2.0 film](../renders/alpha11-valley.jpg)

*Existing River Valley development image. All images in this review are from the 2.0 project. No native 3.0 result has been measured.*

## 01 / The decision

Build a native Metal engine that lets one creator build a world, explore it and direct a film on an M1 Pro. Aim for the scale and detail of an Unreal Engine 5 cinematic, with documentary realism in selected shots. Give developers the same scene and rendering operations the editor uses. Keep the product proprietary and preserve the option to sell it.

**The defining test is a one-minute River Valley film at 3840 × 2160, 24 fps, finished in less than one hour on the M1 Pro.** Judge the moving image first. A fast export with boiling leaves, disappearing rocks or smeared water fails. A beautiful render over budget belongs in the reference comparison.

| Priority | Commitment |
|---|---|
| First | Prove image quality, sustained speed and memory use in EB Render Lab. Preserve 2.0 for side-by-side comparisons. |
| 3.0 product | Build, edit, explore and film original worlds. Ship a native editor after the rendering review, plus a reusable runtime, automation and a tested live output path. |
| Important from day one | Independent cameras and output surfaces, fixed simulation time, offline operation, editable project data, reusable caches and reversible tool actions. |
| Longer horizon | Character creation, advanced wildlife, planetary worlds, full game development and broader simulation tooling. macOS is the only initial platform. |

**Review boundary.** This document records the agreed direction and proposes a delivery sequence. Phase assignments, test tolerances and implementation details below are recommendations. Approval of the plan would open the baseline and first Metal experiment. Each visual milestone ends with a joint review before advancing. No schedule or performance result is assumed.

## 02 / What 2.0 gives us

At revision `c12c9f0`, the desktop application uses Electron, Three.js, WebGPU and custom WGSL. Keep the working application, its assets, camera paths and project files intact. Develop separately under a proposed `native/` directory. Write a read-only importer for selected 2.0 features, with a report for any approximation or skipped field. Preserve originals and save converted projects separately.

![Existing EB Studio camera workspace](../renders/Film15-Camera.jpg)

| Evidence | What it tells us |
|---|---|
| [Final M1 Pro measurements](../benchmarks/FINAL.md) | Timeline averaged 86.62 callbacks/s at median 75% linear scale on a 1080p canvas. 43 intervals exceeded 25 ms and the worst reached 92.3 ms. This measures warmed callbacks, not displayed frames or export throughput. |
| [Film checks](../benchmarks/FILM.md) and [River Light](../renders/River-Light.mp4) | 384 frames at 1080p/24 and a [4K still](../renders/River-Light-4K.png) are useful references. The 16 seconds describe the movie duration. Wall-clock export cost remains unknown. |
| [World editing](../editor/world.js) and [2.0 limitations](../README.md) | Terrain edits can leave water depth, planting and lighting stale. Empty scenes retain Valley resources. Make the Valley a project assembled from engine features. Test an empty scene independently. |
| [Motion pass](../nature/motion.js) and [Shutter Study](../renders/Shutter-Study.mp4) | Keep the rigid motion test. Add ground truth for foliage, skinned meshes, particles and fluid motion before relying on temporal reconstruction. |
| [Desktop export harness](../desktop/film.cjs) | Retain file and frame-count checks. Add elapsed time, memory, per-stage timings, image comparisons and interrupted-job recovery. |

Maintain three distinct comparisons. **Legacy** freezes 2.0 geography, cameras, sun, seed and exposure. **Matched Metal** reuses those inputs and flags differences in translation. **River Valley 3.0** permits new artwork, geography and simulations. Only matched runs support renderer speedup claims.

## 03 / The one-hour contract

1,440 frames leave **less than 2.5 seconds per delivered frame** including preparation, cache generation, rendering, denoising, compositing, encoding and final file close. Aim for 2.0 seconds of rendering per frame on average, or 48 minutes. The remaining 12 minutes cover overhead and margin. Charge shared preparation once per run. Measure actual elapsed time if stages overlap.

| Case | Proposed target and accounting |
|---|---|
| Primary cold run | Start from a ready, saved project on disk with generated render caches absent. Start timing at job submission, include load and pipeline preparation, stop on a finalized playable file. Require under 3,600 s. Log prior asset import costs separately. |
| Warm repeat | Reopen the app and reuse validated disk caches. Repeat the exact job, then change a camera and report reused work. A warm-only pass leaves the cold goal open. |
| Native and reconstructed | Deliver 4K in both tests. Label internal resolution, sample count, history length, scaling method and any dynamic changes. Propose allowing either to qualify if the visual review passes. Publish native cost separately. |
| Everyday checks | Aim for a 4K still in 15 s, a 1080p still in 5 s and a 10 s 4K clip in 15 min or faster. The full film sets the stricter sustained throughput requirement. |
| Reference | No time limit. Render converged crops, selected frames and short motion segments. Record noise and remaining bias. Avoid assuming that extra samples fix an incorrect material. |
| Interactive | Target responsive 1080p navigation at 60 Hz with a documented quality floor. Report actual presentation intervals, missed refreshes and input latency. Preserve final quality independently of viewport settings. |

**How to measure.** Record chip variant, GPU cores, unified memory, OS, power source, free storage, display refresh, thermal state and build ID before each session. Record scene and asset hashes, full settings, seed, simulation step, camera path and output format. Use a monotonic clock and separate CPU work, GPU intervals, queue waits, disk and encode times. Track peak process footprint, Metal allocations, cache bytes, memory pressure, swap change and thermal state. Avoid double counting unified memory or overlapping GPU work.

Run short comparisons three times, report median and spread, then repeat the winning configuration over the full film from cold and warm starts. Keep failed runs. Compare the first and last ten minutes under sustained load with shot complexity identified. Report p50, p95, p99, worst interval and slowest shots. Freeze the build and settings before acceptance. Decode the final file and verify dimensions, frame count, duration, color metadata and absence of missing or reordered frames.

**If the budget fails**, identify the limiting pass, run one controlled change at a time and show the image cost. Try reuse, visibility, scheduling and sampling before lowering detail. Preserve native settings and report misses. Never silently shorten the film, change the lens, omit effects or switch to warm-cache numbers.

## 04 / Native design

One C++ scene evaluator feeds EB Realtime, EB Hybrid and EB Path. Swift and AppKit host Metal views, with SwiftUI for controls. Use a versioned C interface for the app, Python bindings, command line and developer tools. Use Metal Shading Language for GPU kernels. Keep Metal-specific capabilities visible to the renderer. Avoid an additional cross-platform backend in this release.

| Boundary | Responsibility and test |
|---|---|
| Core and projects | Stable object IDs, explicit units and color space, asset references, versioned serialization, undo transactions and recovery. Round-trip a project in a new process with no editor state. |
| Scene evaluation | Evaluate animation, procedural graphs and cached simulations at an exact rational time. Produce an immutable frame snapshot shared across cameras. Rendering a second view must never advance time twice. |
| Geometry and assets | Source files remain intact. Build disposable mesh clusters, acceleration structures, texture mips and material variants. Stream by importance under a measured memory cap. |
| Metal frame graph | Declare pass inputs, outputs and lifetimes. Reuse transient memory, bound frames in flight, track waits and compile variants ahead of playback. Provide per-pass debug views and timings. |
| Views and outputs | Each view owns lens, history, resolution, exposure, color transform and output clock. Share visible data safely. Reset affected history at cuts, resizes and disocclusion. |
| Cinema and jobs | Fixed frame clock, shutter substeps, chunked export, bounded buffers, checkpoint manifests and cancel/resume. Reconstruct temporal history from a saved state or deterministic preroll. |
| Clients | Render Lab, Studio, EB Runtime, CLI and agents submit validated commands. All can inspect capabilities, errors, progress, resource estimates and reproducible settings. |

**Persistent reuse.** Key derived data by schema, algorithm version, input hashes, dependencies, world region, time range and relevant settings. Track view-dependent data separately. Changing color grade should reuse simulation and linear frames. Moving a camera should keep world caches and invalidate screen history. Moving a boulder should update nearby flow, affected downstream simulation, vegetation, shadows and reflection structures. Verify each reuse against a clean rebuild. Provide cache size limits, inspection, eviction and portable source packaging.

**Memory policy.** Discover the actual machine budget in phase 0. Reserve system and output headroom, then allocate separate ceilings to resident geometry, textures, lighting, fluid grids and temporal buffers. Evict recomputable data first. Use tiled offline passes with overlap where valid. Pause with a recovery point if a final job cannot fit its requested settings. Eco pauses idle work, Studio balances sustained interaction and Maximum favors export throughput within safe system limits.

## 05 / Rendering research

The first original Metal image should be a **sunlit bend in the river**. Place a wet, rough boulder at the waterline, a shallow clear pool over gravel, a translucent leaf against the sun and a shaded bank behind it. Lock a low camera and a five-second move. This small scene exposes contact, scale, reflection, transmission, shadowing and flicker early. Start with direct light, sky and physically based surfaces, adding water motion and transport in separate comparisons.

| Mode | Job | First proof |
|---|---|---|
| EB Realtime | Rasterized navigation, shadows, efficient local lighting and inexpensive reflection fallbacks | A responsive orbit with stable silhouettes, correct depth and no continuous idle redraw. |
| EB Hybrid | Primary film candidate. Raster visibility, cached diffuse lighting, selective rays, temporal reuse and denoising | Compare the moving riverbank against reference crops at equal elapsed time and equal quality. |
| EB Path | Progressive light transport for production and reference | Validate energy, multiple bounces, convergence and camera response on simple scenes before using it to judge Hybrid. |

Run small competing prototypes before combining methods. Select on moving-image quality, memory pressure and sustained wall time. Use feature queries and measurements on the actual M1 Pro. Do not depend on newer hardware acceleration.

| Study | Compare | Failure to expose |
|---|---|---|
| Diffuse lighting | Baked probes, dynamic probes, screen-space GI, software ray traversal, radiance caching and path reference | Light leaks, missing off-camera bounce, lag after a sun change |
| Materials and optics | Layered PBR, dielectric transmission, dispersion, subsurface scattering, rough reflection and targeted caustics | Lost energy, plastic leaves, unstable glass highlights |
| Shadows and air | Cascades, cached pages, selective contact rays, atmospheric lookup tables, volumetric grids and offline integration | Detached contact, marching bands and ghosted light shafts |
| Geometry | Conventional LOD against hierarchical clusters, GPU selection, occlusion and streamed detail | Silhouette jumps, cracks, thrashing and hidden reflection contributors |
| Reconstruction | Native 4K against 1440p and other measured inputs using MetalFX where available and a custom temporal path | Fine foliage shimmer, water trails, disocclusion and unstable focus |
| Cinema | Lens, aperture, iris shape, depth of field, shutter integration, deforming motion and camera tracking | Blurred foreground leaks, incorrect exposure and motion across hard cuts |
| Export | Whole-sequence visibility analysis, look-ahead streaming, lighting reuse, adaptive sampling and pipelined encoding | Prepass cost exceeding savings, missing off-screen shadows and unbounded buffers |

**Quality review.** Use identical linear image pairs for noise and error maps, then the same display transform for human review. Check full frames, 1:1 crops, difference views, normal-speed loops and slow playback. Reproject temporally valid pixels to quantify instability and inspect disocclusions separately. Compare physically plausible reference frames with independent simple test scenes. Establish tolerances after measuring baseline noise. A favorable aggregate score cannot excuse obvious artifacts.

**Research track.** Permit isolated tests of neural compression, learned denoising, neural radiance caches, Gaussian splats, distance fields, microgeometry, adaptive rays, temporal resampling and Neural Engine execution. Include training, setup, transfers, memory and licensing in comparisons. Keep a fallback and record abandoned approaches.

## 06 / River Valley 3.0

![Existing River Valley meadow shot](../renders/Film15-Meadow.jpg)

Use the same world from the mountain skyline down to dew on a grass blade. Blend licensed scans, imported assets and seeded procedural generation. Give each shot a specific problem to solve. Allow cuts and use a fixed 24 fps timeline. Frame ranges below include both endpoints.

| Seconds | Frames | Shot and review |
|---|---|---|
| 0–8 | 0–191 | Descend through cloud. Check mountain silhouette, erosion, cloud self-shadow and atmospheric depth. |
| 8–16 | 192–383 | Fly over misty forest. Check canopy variety, indirect light, streaming and distant shimmer. |
| 16–24 | 384–575 | Travel through branches. Check bark, leaf transmission, wind motion, contact and transitions between detail levels. |
| 24–32 | 576–767 | Rack focus across dew, grass veins and pollen. Inspect bokeh, refraction and microgeometry. |
| 32–40 | 768–959 | Track along wet rocks. Check shallow absorption, gravel, reflections, foam persistence and bank contact. |
| 40–48 | 960–1151 | Cross waterfall spray and dip underwater. Inspect the surface crossing, bubbles, light shafts and continuity of the current. |
| 48–55 | 1152–1319 | Rise with scattering birds. Check flock motion, shadow continuity and rapid changes in visible geometry. |
| 55–60 | 1320–1439 | Golden-hour reveal. Check landscape scale, moving shadows, warm leaf edges and the final wide composition. |

**Art direction.** Ground large forms in drainage and erosion. Break repetition with rock strata, varied tree ages and distinct forest edges. At ground height, add layered soil, moss, roots, twigs, fallen leaves, stones, droplets and tiny ripples. Preserve stable world-space seeds when switching detail. Add insects, butterflies, fireflies, birds and fish first. Larger wildlife follows skeletal animation.

**Conditions.** Freeze the primary film lighting before scoring. Run matched short camera excerpts under First Light, High Noon, Golden Hour, Gathering Storm, After the Rain, Moonlight, Winter and Autumn. Use the most revealing frames from all eight for regression testing. Reserve eight complete film exports for extended testing.

**Benchmark collection.** Start with River Valley. Follow with Modern Architecture for indirect light, interior exposure and glass, Ancient Forest for dense foliage, Cinematic City for streaming, wet streets and nighttime light, and Desert Monument for stone microdetail, dust and scale. Maintain one fixed still and one reproducible move per environment.

## 07 / Connected water and nature

Use [2.0 channel flow](../nature/flow.js) as the inexpensive control. Study the sibling [Ocean project](../../Ocean/src/lab/solver.js) as a separate research reference. Its shaders and domain assumptions require fresh validation in Metal. No Ocean performance figure is assumed.

| Layer | Reference and adaptation | Acceptance check |
|---|---|---|
| Basin and coast | Study [Ocean coupling](../../Ocean/src/lab/coupling.wgsl). Derive river depth, wet boundaries and flux from the edited bed. Add wind ripples and a separate large-scale swell for open water. | Compare inflow, outflow and stored volume. Still water stays level. Dry banks stay dry until reached. |
| Disturbance | Adapt [wake history](../../Ocean/src/open/history.wgsl) and [reef response](../../Ocean/src/open/reef.wgsl) to fixed world coordinates. | A moving obstacle leaves a wake that survives a pan or change of simulation patch. |
| Local fluid | Test particle/grid FLIP simulation near waterfall impact, wakes and splashes. Compare [adaptive refinement](../../Ocean/src/open/refine.wgsl) with a uniform patch and a cheaper sheet approximation. | Measure seam visibility, mass drift, fixed-step stability, peak bytes and seconds per simulated second. |
| Whitewater | Study [sheets](../../Ocean/src/sheets.js), [particles](../../Ocean/src/whitewater.js) and [persistent foam](../../Ocean/src/foam.js). Drive spray, bubbles, mist and foam from impacts and flow. | Foam follows eddies and fades. Spray returns to the surface. Replaying the same frame gives a consistent result. |
| Optics | Add depth absorption, reflection, refraction, caustics, submerged particles, wet shorelines and underwater scattering. | Match overhead and underwater views of a calibrated shallow pool, then cross the interface in motion. |

**Simulation clock.** Advance independently of preview FPS with bounded, stability-tested substeps. Bake world-space states and checkpoint them. Precompute moving patch coverage with generous overlap along camera paths. Ensure a camera change cannot rewrite physically relevant history. Compare sequential playback, seeking, restart and export at the same time.

**Shared world.** Terrain, moisture, temperature, precipitation, wind and astronomical daylight feed plant distribution, snow, wet ground, puddles, runoff, cloud, mist and drying. Introduce a rain-to-clear test, then seasonal changes. Include oceans, waterfalls, storms, fire, smoke, fracture and environmental interaction in the system roadmap. Allow art-directed overrides and baked high-quality simulations. Keep ordinary landscape shots independent of expensive solvers.

## 08 / Delivery sequence and visual reviews

| Gate | Deliverable | Evidence required to advance |
|---|---|---|
| 0 · Baseline | Preserve 2.0. Capture hardware inventory, Legacy cameras, seed, lighting and asset manifest. Time existing stills, a supported 4K test clip and River Light at 1080p. | Reopen fixtures, verify outputs and publish real elapsed times. Mark unsupported or failed cases explicitly. |
| 1 · First light | Separate native app, CLI and EB Render Lab. Direct lighting, sky, physical materials, depth, shadows, 4K still and independent views. | Sunlit river bend, five-second orbit, pass breakdown, timing trace, memory peak and two-view clock test. |
| 2 · Transport | EB Realtime, Hybrid and Path comparison on controlled scenes. Physical lens, GI, reflections, volumetrics, transmission and reconstruction trials. | Direct versus bounced light, glass and leaf crops, reference convergence, native versus reconstructed motion and cost curves. |
| 3 · Scale | Streamable geometry, material and texture library, legacy scene translation and terrain dependencies. | Matched Metal flythrough, empty-world memory comparison, cliff close-up, canopy traversal and rapid camera reversal. |
| 4 · Valley | New terrain, forests, atmosphere, animated vegetation and cinematic paths. | Aerial, forest and macro excerpts, initial eight-condition contact sheet, stable detail and measured working set. |
| 5 · Water and life | Coupled water experiments, weather, wildlife and simulation cache. | River tracking shot, waterfall crossing, rain transition, flock shot, replay validation and cache rebuild comparison. |
| 6 · Film | Sequence scheduling, quality profiles, compositing, checkpointed export and sustained optimization. | Full 1,440-frame film, cold and warm timings, native comparison, artifact review and measured bottlenecks. Jointly decide whether to keep optimizing or begin Studio. |
| 7 · Studio | Native editing and project recovery, reusable graphs, modeling, cameras and assets. Start Modern Architecture. | Build an original scene from empty, edit terrain, relight, animate, save, restart and export with no developer intervention. |
| 8 · Runtime and live | EB Runtime, developer bindings, EB Agent integrations, live output, deployment and soak tests. | Reopen a standalone explorable scene, run the installation rehearsal, test disconnected agents and ship a reproducible signed candidate after rights review. |

This sequence puts minimal versions of the CLI, runtime, import, export and multi-view support in the early gates. Later gates expand them. The editor decision at gate 6 belongs to Nathan. If the target is missed, present the best under-budget result and the highest-quality result with the measured gap before changing scope.

**Milestone packet.** Save a beauty still, matched before/after pair, motion clip where applicable, magnified crops, relevant render passes, reproducible command, manifest, machine data, trace and table of quality versus cost. Include failed approaches, what changed, the current bottleneck and one recommended next experiment. Maintain a dated visual history. Nathan chooses advance, iterate or revise scope. Within an approved gate, research and compare implementations autonomously.

**Render Lab.** Provide free camera and saved shots, A/B wipe, synchronized playback, pass viewer, feature toggles, shader reload where safe, experiment presets, GPU and memory graphs, job progress, export ETA and batch tests. A simple control sets resolution, quality and time. Advanced controls tune subsystems. Technical controls expose samples, rays, probes, memory, denoising and diagnostics. Estimate delivery from representative frames weighted by shot length, including worst-case content and preparation. Show uncertainty and request a quality choice when a deadline is infeasible.

## 09 / EB Studio and creation tools

Use a native, viewport-centered editor with direct manipulation, discoverable shortcuts, customizable panels and deeper controls on demand. Workspaces share one project, selection, animation clock and undo history. Implement enough to author the Valley without privileged project code. Expand the following capabilities in measured increments.

| Workspace | Intended capabilities |
|---|---|
| World | Start empty or from a template. Sculpt tiled terrain, paint biomes, stream large regions, adjust weather and inspect dependencies. Support rooms through large landscapes. Test long-distance traversal before claiming hundred-kilometer support. |
| Model | Snapping, transform tools, vertices, edges, faces, extrusion, bevel, booleans, subdivision, nondestructive modifiers, sculpting, UV tools and retopology. Full character authoring and painting follow. |
| Material | Shared PBR definitions, layered shaders, procedural maps, texture inspection, light response and render-mode compatibility warnings. |
| Simulate | Water, rigid bodies, collisions and particles first. Expand to soft bodies, cloth, ropes, fluids, destruction, hair and fur. Cache, inspect, scrub and invalidate by dependency. |
| Animate | Curve editor, keys, layers, constraints, parenting, procedural motion, reusable presets and physics. Extend to rigs, IK/FK, mocap, skeletal blending and audio sync. |
| Cinema | Cameras, lenses, focus, tracking, rig controls, nested sequences, shot overrides, cuts, timecode and audio. |
| Light | Sun and sky, artificial lights, exposure, probe inspection, cache validity and lighting comparisons. |
| Composite | Linear layers, masks, color transforms, HDR and LUT previews, glow, grain, lens effects and output transforms. |
| Develop | Python console, command inspector, plugins, graph diagnostics, profiler and runtime preview. |
| Render | Queues, budgets, presets, preflight, resumable renders, comparisons and export reports. |

**Graph framework.** Typed ports, units, stable node IDs, deterministic seeds, versioned subgraphs and explicit time dependencies. Reject accidental cycles. Cache outputs by region and dependency. Use domain-specific execution for geometry, shader, simulation, animation and compositing graphs. Test by moving the riverbank and observing planting and water update without rebuilding the entire world.

**Motion graphics.** Make SVG paths and text editable geometry. Support extrusion, logo animation, procedural cloners, effectors, particle typography, material animation, data inputs, audio envelopes, abstract motion and volumetric installations. Validate with a reusable title sequence driven by one editable curve.

**Asset library.** Preview models, materials, HDRIs, vegetation, geological scans, generators, light kits, rigs, animations and ecosystems. Show dependencies, scale, origin, license and estimated GPU cost. Allow local publishing and relinking. Keep proprietary assets out of distributable examples unless rights are documented.

## 10 / Live output is a core requirement

**Build for independent outputs at gate 1.** Start with an operator viewport and a clean program output. Add simultaneous cameras, panorama segments, projector warps, overlap blending, LED wall canvases and independent color calibration. Persist output mapping separately from world content so a show can move between venues.

| Rehearsal | Proposed test |
|---|---|
| Early lab | Render two cameras at different sizes from the same simulation snapshot. Scrub one preview, resize it and verify the program view retains its own history and fixed clock. |
| Installation prototype | Run a wraparound scene with a moving line across seams. Inspect geometry, overlap, brightness and timing. Test live video textures, audio envelopes, MIDI, OSC and timecode cues. |
| Standalone player | Launch a saved show without editor panels or cloud connectivity. Offer cue recall, manual blackout, hold-last-frame and safe recovery. Reconnect a display and restore mapping without advancing the show unexpectedly. |
| Acceptance | Propose a 60-minute soak with two 1080p outputs at 30 fps before larger tests. Record presentation misses, drift, latency, memory and heat. Repeat on actual venue hardware at its requested cadence. |

A film throughput pass does not establish live suitability. Confirm actual display count, adapters, target resolutions, synchronization hardware and projector arrangement before promising a venue configuration. Distinguish virtual render surfaces from physically driven outputs. Keep live control local by default and isolate show cues from editor and agent actions.

## 11 / EB Agent and developer access

**Desired experience.** Choose a connected Codex or Claude Code session, see which account or plan is handling the request where exposed, and direct the scene without entering a separate API key. Take inspiration from T3 Code and Stacki. Keep provider authentication in a supported client and make costs explicit.

| Route | Product design |
|---|---|
| First integration | Offer a local Model Context Protocol server over standard input/output. Let the user connect [Codex](https://developers.openai.com/codex/mcp/) or [Claude Code](https://code.claude.com/docs/en/mcp), sign in through that client and call project-scoped EB tools. The conversation starts in the external client. Studio shows proposed edits, previews and job progress. |
| Embedded Codex | Investigate an approved commercial connection. [OpenAI plan access](https://developers.openai.com/siwc/quickstart) distinguishes selected private clients from open-source integrations. Verify approval for this proprietary product before advertising embedded plan usage. |
| Embedded Claude | [Anthropic guidance](https://code.claude.com/docs/en/legal-and-compliance) restricts third-party Claude.ai login and subscription routing. Evaluate an official unmodified Claude Code experience only under applicable terms. Keep direct plan login out of EB until authorized. |
| Offline and optional billing | Retain offline commands, local interpretation where available and manual editing. A separately billed API connection requires an explicit choice. Never silently switch to billing when a subscription limit is reached. |

An external tool connection and an embedded chat have different user experiences. An MCP connection alone establishes neither plan entitlement nor a right to relay credentials. Validate with each supported client and plan before release. Never read another app's token store. Display project access and the information leaving the Mac. External inference can send selected data to the provider.

**Eight levels of capability.** Roll out registered settings, object and environment creation, graph authoring, camera and lighting direction, render inspection, performance optimization, multi-step creative tasks and isolated extension development. All use project-scoped capability grants. Provide a readable diff, preview, apply, undo and a job log. Require separate grants for external transfer, destructive edits, tool execution and live show control. Keep scripting outside the renderer process.

**Developer contract.** Expose inspect, validate, preview, apply, undo, render, cancel and benchmark operations with structured results. Return version, scene revision, job ID, progress, diagnostics, timing and output locations. Detect stale revisions and prevent duplicate retries. Support local Python automation, C bindings, visual graphs and CLI batch work. Defer a new language and a general game SDK.

**Acceptance example.** From an authorized external session, request a pine grove that respects the riverbank, morning fog and a 15-second tracking shot. Preview affected objects, reject one change, render a sample, apply and undo. Repeat with no network, an expired session and insufficient permissions. Manual editing must remain available.

## 12 / Interchange, finishing and ownership

Prioritize USD/USDZ, glTF/GLB, HDR, OpenEXR, PNG and ProRes. Add FBX, OBJ, Alembic, OpenVDB, SVG, TIFF and Blender conversion with explicit support matrices for import, export and round-trip fidelity. Keep convenient review movies. Verify each path with known units, coordinate axes, material mappings, animation rates, camera framing and color patches. Document lossy conversions.

**Finishing.** Keep a scene-linear master with explicit working space and display transforms. Export beauty, direct and indirect light, reflection, refraction, shadow, ambient occlusion, depth, normals, motion, object and material masks, volumetrics, emission and Cryptomatte. Document additive versus utility layers. Recompose a known frame externally and check linear differences. Verify sequence numbering, HDR metadata, alpha handling and ProRes playback in a target finishing application.

**Proprietary release discipline.** Maintain a dependency and asset ledger with exact source revision, rights, notices, redistribution scope, modifications and replacement strategy. Review codecs, SDKs, sample code, AI integrations, fonts and scans before distribution. Keep commercial signing, notarization, clean-machine installation, recovery, updates and project migration in the release checklist. Code and assets remain private until explicitly released.

## 13 / Research register and review decision

| Reference | Investigation | Required output |
|---|---|---|
| [Local Cycles source](../blenderSourceCode%5BCycles%26Eevee%5D/cycles/src/) and [license](../blenderSourceCode%5BCycles%26Eevee%5D/cycles/LICENSE) | Trace camera rays, BVH construction, sampling, integrator scheduling, Metal device code and film accumulation. | Algorithm notes, original controlled prototype, comparison to reference and dependency review before selective reuse. |
| [Local EEVEE material](../blenderSourceCode%5BCycles%26Eevee%5D/eevee/index.rst) | The local directory contains 25 documentation files. Obtain a matching official source revision for code-level study of shadows, light probes, reflections and volumes. | Map manual controls to implementation and record limitations. Do not attribute source findings to the manual. |
| Ocean and 2.0 | Trace fluid boundaries, pressure, spray, channel depth and cache behavior. | Small Metal comparisons, stability tests and a measured cost per shot. |
| Published research | Study Nanite and Lumen concepts, Apple Metal examples, Disney materials and water, radiance caching, temporal sampling, denoisers including Open Image Denoise, atmosphere and production volumes. | For each study record primary sources, assumptions, hardware, baseline, result, licensing and adopt, adapt or reject decision. |

**Recommended approval scope.** Begin with gates 0 and 1 only. Review the matched baseline, first native riverbank, early multi-view proof and actual export timings before committing to the lighting architecture. Keep the remaining gates as the agreed direction for subsequent reviews.

**Three proposed acceptance choices.** Count cold preparation in the hour. Allow a visually approved reconstructed 4K result while publishing the native comparison. Use two 1080p30 surfaces as an early live test pending a venue specification. These choices can be revised independently without changing the product vision.
