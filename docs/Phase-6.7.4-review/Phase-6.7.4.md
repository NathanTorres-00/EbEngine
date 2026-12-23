# 6.7.4 · Native Metal reference path tracer

The tracer answers two questions. What should the same scene look like under converged light transport? Which differences can the hybrid renderer afford to close? Freeze C for comparisons at S17. Start interface work and isolated studies earlier. R00–R29 are milestone IDs, not a required serial schedule. Codex owns the implementation. Independent review checks the evidence.

## Implementation order

The prerequisites below are the minimum inputs. Independent work can overlap. Every row inherits the evidence and rollback rules in the benchmark protocol.

## R00 · Reference specification

**Requires** S01 S02

**Build** Define strict and optimized configurations, linear output, numerical error policy, sampling dimensions, supported effects and reference convergence criteria. Select a Cornell box and wet rock as first targets.

**Advance when** The runner rejects denoise, history, unreported clamps and stale caches in strict mode. Exact configuration and asset identity are recoverable.

## R01 · Scene ingestion

**Requires** R00 S10

**Build** Compile shared meshes, transforms, material tables, textures, medium IDs and lights for raster and tracing. Preserve native units and report missing features per object.

**Advance when** A test scene round-trips. Compare primary visibility, object IDs, material channels and transforms to the raster snapshot.

## R02 · Metal intersections

**Requires** R01

**Build** Compare static and instanced acceleration structures, compaction, rebuild and refit. Check transformed normals, winding, near contacts, ray origin offsets and long-distance bounds.

**Advance when** A CPU oracle agrees on controlled hit distances, barycentrics and instance identities. Record build time, peak bytes and traversal cost.

## R03 · Camera rays

**Requires** R02

**Build** Match all eight projection matrices. Add explicit sensor gate, focal length, aperture, focus and shutter interval. Compare pinhole and thin lens before multi-element experiments.

**Advance when** Center, corner, stereo-free parallax, focus plane and bokeh targets match expected projections. Verify lupine focus animation against C.

## R04 · Deterministic sampling

**Requires** R00

**Build** Index streams by scene, shot, frame, pixel, path, bounce and dimension. Compare independent random, scrambled low-discrepancy and blue-noise ordering. Reserve distinct dimensions for time, aperture and lights.

**Advance when** Cropping, queue sorting and restarting preserve sample identities. Independent seeds support uncertainty estimates.

## R05 · Progressive integration

**Requires** R03 R04

**Build** Implement tiled progressive accumulation, online moments, per-lobe outputs, sample counts and resumable checkpoints with versioned input hashes. Count invalids before any display sanitation.

**Advance when** Interrupted and continuous runs agree to declared precision. Invalid state, mismatched input and incomplete tiles cannot silently enter a reference.

## R06 · Diffuse transport

**Requires** R05

**Build** Start with Lambertian cosine sampling, emission and multi-bounce throughput. Validate area scaling, occlusion and color bleeding in the Cornell box.

**Advance when** Publish raw 1–4096+ spp crops, independent-seed convergence and time curves. Compare energy and direct-only output to controlled fixtures.

## R07 · Specular transport

**Requires** R06 S04

**Build** Implement mirror, visible-normal GGX, rough metal and dielectric reflection. Validate sample, evaluation and PDF agreement at grazing angles.

**Advance when** Mirror rays, white furnace, roughness and directional plots pass. Show relevant angular disagreements and statistical error.

## R08 · Light sampling

**Requires** R06 R07

**Build** Add area, solar disk, sky importance and next-event estimation. Combine light and BSDF strategies with MIS. Handle delta events and emitter hits exactly once.

**Advance when** Multiple independent seeds converge to compatible radiance with and without MIS. Compare equal-time noise for window, sky and sun.

## R09 · Transmission

**Requires** R07 R08

**Build** Track nested medium transitions, Fresnel reflection, total internal reflection, radiance scaling and distance-dependent attenuation. Handle exiting, grazing and cameras starting underwater.

**Advance when** Slabs, glass in water, nested boundaries, Snell window and absorption tests agree with analytic cases. Report boundary failures.

## R10 · Material parity

**Requires** R09

**Build** Implement supported shared layers, normal maps, wetness, thin films, cutouts and botanical transmission. Stage subsurface, strand and spectral models behind capability flags.

**Advance when** Publish parity matrix with matched UVs and linear channels. A proxy is named explicitly in all images that use it.

## R11 · Participating media

**Requires** R08 R09

**Build** Start with homogeneous extinction and single scattering. Compare free-flight sampling and bounded heterogeneous tracking. Test phase function normalization, transmittance, shadow rays and multiple scattering.

**Advance when** Slab attenuation and homogeneous cases converge. Check majorant violations, noise and memory for sparse density.

## R12 · Water transport

**Requires** R10 R11

**Build** Compare existing flat interface with the same displaced surface used for visibility and transmission. Compare projected and forward-traced caustics against independent references. Study photon and bidirectional methods separately.

**Advance when** Moving patterns follow geometry and shadows. Quantify spatial error and flicker. Label difficult unconverged paths.

## R13 · Sky and cloud

**Requires** R11

**Build** Couple sun direction, sky radiance, shadows and volume scattering. Start with synthetic fog. Subject to disk clearance, ingest Disney VDB from 1/16 to full and compare sparse Metal and procedural representations.

**Advance when** Review transmittance, dark edges, self-shadowing, silver lining, memory and matched Mitsuba comparison. Record any Disney data block explicitly.

## R14 · Spectral study

**Requires** R10 R11

**Build** Compare RGB with sampled wavelengths for dispersive glass, thin films, plant pigments, water and atmospheric extinction. Integrate to a common observer and display transform.

**Advance when** Report uncertainty, color shifts, cost and conditions under which an RGB fit fails. Preserve RGB baseline.

## R15 · Animation and shutter

**Requires** R03 R05 S05

**Build** Evaluate camera and moving geometry at consistent fractional time. Compare refit and rebuild, shutter intervals, focus pull, object and reflected motion and fluid interpolation.

**Advance when** Zero shutter matches the snapshot. A known moving edge matches predicted blur extent. Inspect wings, waterline, petals and cuts.

## R16 · Execution architecture

**Requires** R08

**Build** Use the same paths and random dimensions across megakernel, wavefront, compaction, sorting and tiling variants. Separate raster-primary trials.

**Advance when** Report GPU spans, queue overhead, rays by type and error per elapsed second on foliage, water and macro workloads.

## R17 · Reconstruction

**Requires** R10 R15

**Build** Export raw direct, diffuse, glossy, transmission, volumes and caustics with motion and IDs. Compare spatial, temporal, offline bidirectional, OIDN and eligible Metal or Core ML variants.

**Advance when** Report quality at fixed time against independent references. Inspect ghosting, lost texture and fabricated markings. Strict raw outputs remain accessible.

## R18 · Adaptive sampling

**Requires** R16 R17

**Build** Test pilot sampling, per-tile variance, history confidence, minimum fresh paths and whole-shot lookahead. Include pilot cost in cold trials. Evaluate stopping bias against fixed counts.

**Advance when** Save sample maps, worst patches, normal-speed motion and equal-time comparisons. Never label adaptive output strict.

## R19 · Optimize and bound

**Requires** R16 R18 S17

**Build** Profile pressure, occupancy where available, texture locality, ray queues, acceleration updates, scratch lifetimes and streaming. Measure by shot and feature.

**Advance when** A bounded configuration completes sustained tests without unaccounted memory growth. Record fallback and memory limits for each profile.

## R20 · Cycles validation

**Requires** R10 R15

**Build** Begin at R06. Match cameras, assets, light energy, roughness conventions, scale, shutter and output transform. Run independent seeds using the pinned Blender version where available.

**Advance when** Cornell and a natural material have scene-linear difference maps, convergence, wall time and memory records. Unsupported differences have named causes or remain open.

## R21 · Wet granite

**Requires** R10 R12

**Build** Start blockout at R03. Connect the prepared rock to the actual study camera, then add displacement, wet layers, film and droplets.

**Advance when** Show scan versus baseline, matched dry and wet, grazing highlights and a moving camera. Confirm the asset participates in traced hits.

## R22 · Lupine

**Requires** R10 R15

**Build** Compare current florets with one reconstructed specimen. Isolate petal transmission, veins, dew, aperture and focus. Add an interaction proxy.

**Advance when** Show a rack focus without haloing or unstable bokeh. Validate silhouette, contact and transmission against separate channels.

## R23 · Forest floor

**Requires** R10 R11 R15

**Build** Build a bounded patch. Add roots, litter, moss and foliage in layers. Test canopy transmission, moving shadows and shafts.

**Advance when** Show surface contact, shadow continuity and stable detail on a low camera move. Report density and acceleration costs.

## R24 · Underwater trout

**Requires** R12 R15

**Build** Place a single identified trout in a calibrated tank then a river habitat. Add fins, eyes, moving light, suspended material and an experimental wake.

**Advance when** Show light moving across the same markings, correct interface state and no history trail. Document incomplete anatomical or fluid coupling.

## R25 · Waterfall

**Requires** R12 R13 R15

**Build** Use a synthetic volume if Disney import is waiting. Compare ribbons to connected sheets and a local Ocean-derived fluid prototype. Align impact, spray and plunge pool.

**Advance when** Show the lip, impact, behind-falls view and crossing at normal and slow speed. Quantify mass error and label approximations.

## R26 · Hybrid trials

**Requires** R19 R20 R21 R22 R23 R24 R25

**Build** Insert one validated effect at a time behind a production toggle. Compare C, candidate, strict reference and effect-off. Evaluate combined winners in the full graph.

**Advance when** Quantify marginal wall cost and matched improvement per effect. No transfer to 6.7.5 without visual review and a rollback switch.

## R27 · Full-path feasibility

**Requires** R16 R19 R20

**Build** Start with a crop then a frame, 24 frames, 120 frames and a complete shot. Attempt the film when storage and measured throughput permit. Report achievable versus projected timing separately.

**Advance when** Report resolution, spp, path depths, unsupported effects and actual completed extent. Caching, hybrid primaries and reconstruction are labeled.

## R28 · Showcase

**Requires** R21 R22 R23 R24 R25 R26

**Build** Produce five linked studies and an evolution cut. Include strict reference crops, raw motion, optimized comparisons and a separately labeled cinematic edit.

**Advance when** All five have isolated plus connected views, actual asset identity, visible differences and timings. Reference inserts are labeled by profile.

## R29 · Qualification and handoff

**Requires** R14 R26 R27 R28

**Build** Review Q508, reconcile all branches and record remaining research. Recheck C or qualify any promoted production change. Deliver settings, raw evidence, failure cases, independent review and 6.7.5 backlog.

**Advance when** Production remains under 900 s on all three cold runs. Strict Cornell and natural-subject validation and five demonstrations are complete. Record blocked conditions without declaring them passed.

## Release review

6.7.4 establishes the reference and tests production candidates. 6.7.5 integrates qualified hybrid lighting. 6.7.6–18 own complete natural systems. 6.7.19–22 retain final optimization, both final cuts, extended work and overall acceptance. A research miss is recorded with a reproduction case. Missing mandatory evidence keeps the milestone open.
