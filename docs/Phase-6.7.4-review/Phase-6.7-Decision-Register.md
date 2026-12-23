# Decision register · Q1–510

The ID namespace here belongs to the ten-round renderer review, separate from the older 144-question roadmap. All choices are approved design direction. Implementation remains pending. Questions, option lists and recommendations reproduce the interview for traceability, with amendments applied. Earlier cost estimates are historical. Q423, Q494 and Q495 govern. A stage points to the first accountable study or review. Its build, inputs and acceptance test apply to the decision. Later integration keeps its own gate. Each experiment records the Q number, tested option, owner, evidence, limits and disposition as specified in the tracker.

## Round 1

### Q1 · How ambitious should our visual target be?

[R29 · Qualification and handoff](Phase-6.7.4.md) · Independent review + Codex

- **A.** High-quality real-time game cinematics.
- **B.** Unreal Engine 5-style cinematic environments.
- **C.** High-end Blender Cycles renders.
- **D.** Photorealistic offline VFX.
- **E.** Nature documentary footage that could pass for real cinematography.
- **F.** Pursue all five as progressive benchmarks.

**Approved** **My recommendation is F, with E as the ultimate target.** I want us to measure success against actual photography and footage throughout development.

### Q2 · How should we define success for these two phases?

[R29 · Qualification and handoff](Phase-6.7.4.md) · Independent review + Codex

- **A.** Improve River Valley's existing appearance.
- **B.** Demonstrate a substantial visual improvement in individual hero scenes.
- **C.** Establish a physically credible rendering foundation.
- **D.** Achieve a measurable improvement against Cycles references.
- **E.** Demonstrate convincing photorealism in motion.
- **F.** All five, with separate acceptance criteria.

**Approved** **F.** A technically correct renderer can still produce an unconvincing image. We should evaluate both independently.

### Q3 · Should we preserve Claude's version as our permanent comparison baseline?

[S01 · Reproduce B](Phase-6.7.3.1.md) · Codex

I'd like to maintain the following references.

| Version | Purpose |
|---|---|
| 6.6 | Original visual baseline |
| 6.7.0 | Performance baseline |
| 6.7.2 | Previous material and geometry baseline |
| 6.7.3 | Claude's physical-material baseline |
| 6.7.3.1 | Corrected and stabilized baseline |
| 6.7.4 | Reference path-tracing baseline |

**Approved** **Yes.** This will let us demonstrate cumulative progress and identify regressions without losing previous work.

### Q4 · How deep should the corrective phase go?

[S16 · Reinvest savings](Phase-6.7.3.1.md) · Codex

I'm proposing ten areas.

1. Correct the motion stability measurement.
2. Investigate temporal shimmer and ghosting.
3. Unify rasterized and traced material definitions.
4. Improve physical energy conservation.
5. Restore and test volumetric lighting quality.
6. Improve underwater light shafts and visibility.
7. Investigate reflection and indirect-light history.
8. Restore and optimize ambient occlusion.
9. Correct material scale, texture coordinates and visible stretching.
10. Measure the cost of every retained improvement.

**Approved** **All ten.** I'd especially prioritize material consistency, temporal stability and underwater lighting.

### Q5 · Should we reconsider the quality reductions Claude introduced?

[S16 · Reinvest savings](Phase-6.7.3.1.md) · Codex

| Feature | Current | Previous | Proposed experiments |
|---|---:|---:|---:|
| Ambient occlusion taps | 4 | 8 | 4–32 |
| Volumetric steps | 5 | 12 | 5–64 |
| Spray steps | 6 | 10 | 6–32 |

These are experimental ranges, and some will exceed our production budget.

**Approved** **Yes.** Determine which settings actually improve the image, then allocate them selectively by shot, visibility and screen coverage.

### Q6 · How much of our remaining performance budget should 6.7.3.1 be allowed to consume?

[S16 · Reinvest savings](Phase-6.7.3.1.md) · Codex

- **A.** None. Maintain approximately 11 minutes.
- **B.** Up to 30 additional seconds.
- **C.** Up to one additional minute.
- **D.** Up to two additional minutes.
- **E.** Use the entire 15-minute budget if the improvement is substantial.
- **F.** Optimize further before spending the recovered time.

**Approved** **B and F.** I'd aim to stabilize the renderer around 11–11.5 minutes, preserving most of our remaining time for path tracing, geometry and environmental realism.

### Q7 · How many rendering modes should EB Engine support?

[R19 · Optimize and bound](Phase-6.7.4.md) · Codex

| Mode | Intended use | Target |
|---|---|---|
| Interactive | Editor navigation | Responsive viewport |
| Preview | Composition and animation review | 1–5 minutes |
| Production | Everyday high-quality exports | 15 minutes |
| Cinematic | Higher-quality lighting and materials | 30 minutes |
| Ultra | Maximum practical film fidelity | 55 minutes |
| Reference | Progressive path-traced studies | Quality-driven |
| Diagnostic | Individual lighting and material channels | As needed |

**Approved** **All seven**, with Production and Reference taking priority during these phases. The interactive editor remains later in our roadmap.

### Q8 · How far should we push native Metal path tracing?

[R00 · Reference specification](Phase-6.7.4.md) · Codex

- **A.** Selective ray-traced shadows and reflections.
- **B.** Hybrid multi-bounce global illumination.
- **C.** Fully path-traced individual frames.
- **D.** Fully path-traced short animations.
- **E.** Investigate fully path-traced 60-second exports.
- **F.** Develop all five and establish the practical limit of the M1 Pro.

**Approved** **F.** I'd like to discover the actual hardware limits through measurements. Full path tracing at native 4K within 15 minutes is an ambitious research target, particularly given our earlier path-tracing timings.

### Q9 · Should we make the reference path tracer a permanent component of EB Engine?

[R00 · Reference specification](Phase-6.7.4.md) · Codex

This would make it available beyond River Valley for future scenes, including oceans, architectural environments, product rendering, cinematic motion graphics and imported Blender assets.

It would share geometry, materials, cameras, animation, lighting and color management with the production renderer.

**Approved** **Absolutely.** Every future rendering improvement could then be evaluated against a higher-quality native reference.

### Q10 · How deeply should we investigate Blender's rendering architecture?

[R20 · Cycles validation](Phase-6.7.4.md) · Codex

We have the complete Blender source checkout and installed Blender 5.2.3 LTS.

I'd like to study all twelve areas.

1. Cycles path integration.
2. EEVEE rendering architecture.
3. Principled BSDF.
4. Light sampling and light trees.
5. Multiple importance sampling.
6. Microfacet scattering.
7. Subsurface scattering.
8. Participating media.
9. Acceleration structures and geometry.
10. Denoising and adaptive sampling.
11. Metal backend optimization.
12. Color management and AgX.

**Approved** **All twelve.** Use Cycles as an offline comparison renderer, study its implementation, and document licensing boundaries for any code or dependencies we consider integrating.

### Q11 · Should all five hero scenes become permanent, reusable benchmark environments?

[R28 · Showcase](Phase-6.7.4.md) · Codex

| Hero scene | Primary challenges |
|---|---|
| **Wet river rock** | Mineral structure, displacement, wetness, moss and contact lighting |
| **Waterfall** | Water volume, breakup, spray, mist, foam and motion |
| **Forest floor** | Organic complexity, roots, soil, vegetation and indirect lighting |
| **Underwater trout** | Anatomy, scales, refraction, swimming, caustics and bubbles |
| **Wildflower macro** | Petal translucency, botanical accuracy, dew and depth of field |

Each would have controlled camera paths, lighting conditions, animation, material channels and performance measurements.

**Approved** **Yes to all five.** These should remain available throughout the rest of EB Engine's development.

### Q12 · What order should we develop the hero scenes in?

[R28 · Showcase](Phase-6.7.4.md) · Codex

- **A.** Wet rock → Wildflower → Forest → Trout → Waterfall.
- **B.** Waterfall → River rock → Trout → Forest → Wildflower.
- **C.** Trout → Waterfall → Forest → Wildflower → River rock.
- **D.** Develop foundational versions of all five, then progressively improve each.
- **E.** Develop all five alongside their corresponding future simulation and geometry phases.

**Approved** **D and E, beginning with A.** Wet rock gives us a manageable first subject for testing physically based rendering. Waterfall and wildlife require additional simulation and anatomy systems before reaching their full potential.

### Q13 · How much animation should each hero scene contain?

[R28 · Showcase](Phase-6.7.4.md) · Codex

- **A.** Matched still images.
- **B.** 1–2-second motion tests.
- **C.** 5-second cinematic shots.
- **D.** 10–15-second extended shots.
- **E.** A complete one-minute hero-scene showcase.
- **F.** All five levels of testing.

**Approved** **F.** I'd build toward a separate one-minute cinematic showcase combining all five environments while preserving our existing River Valley benchmark film.

### Q14 · Should each hero scene have its own real-world reference library?

[R28 · Showcase](Phase-6.7.4.md) · Codex

I'd like to gather and categorize the following.

- Professional nature photography.
- Macro photography.
- High-speed water footage.
- Underwater photography and footage.
- Wildlife anatomy references.
- Photogrammetry scans.
- Physically based material scans.
- Botanical and geological references.
- Natural lighting references.
- Lens and camera references.

**Approved** **Yes to all ten**, prioritizing freely available and appropriately licensed material. We would distinguish visual references from assets we can redistribute.

### Q15 · Should the 15-minute production baseline remain a hard requirement throughout development?

[S17 · Qualify and hand off](Phase-6.7.3.1.md) · Independent review + Codex

I'm proposing that production qualification continue to require:

- Native 3840 × 2160.
- 24 FPS.
- 1,440 unique frames.
- 60-second duration.
- Complete cold export under 900 seconds.
- Three consecutive successful qualification runs.
- No undisclosed resolution reductions or visible quality compromises.

Reference rendering would have separate timing and quality measurements.

**Approved** **Yes.** This preserves the central goal that makes our engine valuable to you.

### Q16 · How aggressive should we be with unified memory?

[S13 · Metal residency and scheduling](Phase-6.7.3.1.md) · Codex

Your M1 Pro has 16 GB of unified memory. Claude's current renderer reaches approximately 3.17 GB of Metal allocations.

- **A.** Conservative 4 GB working target.
- **B.** Balanced 6 GB working target.
- **C.** High-quality 8 GB working target.
- **D.** Experimental 10 GB working target.
- **E.** Controlled 12 GB research trials.
- **F.** Adaptive memory management across these levels.

**Approved** **F, targeting 6–8 GB for production experiments**, with larger tests conditional on system pressure, swap and available memory. Metal allocation and process memory need separate tracking.

### Q17 · How should we handle storage as we expand?

[S00 · Inventory and recovery](Phase-6.7.3.1.md) · Codex

We're currently at approximately **58.3 GB** across Phase 6.7, and the Mac has roughly 33 GiB available.

- **A.** Return to the original 50 GB working target.
- **B.** Allow a 60 GB working target.
- **C.** Allow a 75 GB working target.
- **D.** Introduce an external SSD for reference renders and large assets.
- **E.** Implement automatic storage management for verified, regenerable caches.
- **F.** Combine a controlled storage budget with deduplication and selective archival.

**Approved** **A, E and F**, with D as a strong future option. I'd like to inventory and discuss any proposed cleanup before removing additional files.

### Q18 · Should every major milestone include an expanded visual review?

[R29 · Qualification and handoff](Phase-6.7.4.md) · Independent review + Codex

I'm proposing twelve comparison tools.

1. Previous version versus candidate.
2. Original Phase 6.6 versus current.
3. Raster versus hybrid.
4. Hybrid versus native path tracing.
5. Native path tracing versus Cycles.
6. Photography versus rendered reference.
7. Full-resolution crops.
8. Interactive wipe slider.
9. Amplified difference maps.
10. Synchronized normal-speed playback.
11. Slow-motion playback.
12. Lighting and material channel inspection.

**Approved** **All twelve**, wherever applicable.

### Q19 · Should we introduce a formal photorealism scorecard?

[R29 · Qualification and handoff](Phase-6.7.4.md) · Independent review + Codex

Each hero scene would be evaluated across:

- Geometry and silhouette.
- Material response.
- Lighting accuracy.
- Physical scale.
- Environmental interaction.
- Motion and inertia.
- Natural variation.
- Optical realism.
- Temporal stability.
- Comparison with real footage.

We'd distinguish measurable technical results from subjective visual judgments.

**Approved** **Yes.** This would help prevent us from mistaking increased technical complexity for an improvement in realism.

### Q20 · How deep should this grilling process go?

[R29 · Qualification and handoff](Phase-6.7.4.md) · Independent review + Codex

- **A.** Establish the architecture and implementation order.
- **B.** Define individual rendering algorithms and experiments.
- **C.** Design every hero scene in detail.
- **D.** Define material, lighting, geometry and simulation requirements.
- **E.** Establish performance qualification, quality thresholds and fallback strategies.
- **F.** Cover all of the above until we have a comprehensive implementation plan.

**Approved** **F.** I'd like us to work through the entire decision tree, including the difficult tradeoffs, before writing the final implementation plan.

## Round 2

### Q21 · How sophisticated should our native reference path tracer become?

[R00 · Reference specification](Phase-6.7.4.md) · Codex

- **A.** A basic physically based path tracer.
- **B.** An offline cinematic renderer with advanced materials.
- **C.** A production-capable renderer supporting complex natural environments.
- **D.** A specialized alternative to Cycles for our supported scene types.
- **E.** An experimental rendering platform capable of testing new lighting algorithms.
- **F.** All five, progressively.

**Approved** **F, prioritizing C and D.** I'd like EB Engine to eventually render highly convincing natural environments independently of Blender.

### Q22 · Should we investigate multiple GPU path-tracing architectures?

[R16 · Execution architecture](Phase-6.7.4.md) · Codex

| Architecture | Potential benefit |
|---|---|
| Megakernel | Simple execution with fewer intermediate buffers |
| Wavefront | Separates ray generation, intersection and shading |
| Material sorting | Groups similar shading operations |
| Ray sorting | Improves spatial coherence |
| Persistent work queues | Redistributes unfinished GPU work |
| Stream compaction | Removes terminated paths |
| Tiled path tracing | Controls working memory |
| Hybrid execution | Selects an architecture by rendering workload |

**Approved** **All eight.** Benchmark each promising approach directly on your M1 Pro. Wavefront execution and the current megakernel should be our first comparison.

### Q23 · Should we develop a common rendering architecture across all modes?

[R01 · Scene ingestion](Phase-6.7.4.md) · Codex

I'd like the preview, production hybrid and reference path tracer to share:

1. Scene representation.
2. Geometry and instances.
3. Material definitions.
4. Texture sampling.
5. Physical lighting.
6. Environmental lighting.
7. Camera and lens models.
8. Animation timing.
9. Water and atmospheric properties.
10. Color management.
11. Visibility and acceleration structures where practical.
12. Diagnostic outputs.

**Approved** **All twelve.** This is particularly important for comparing the production renderer against the reference tracer accurately.

### Q24 · Should the reference renderer support a strict physically based mode?

[R00 · Reference specification](Phase-6.7.4.md) · Codex

This mode would establish a clean reference measurement with:

- Fixed sample counts.
- Independent random seeds.
- Unclamped radiance.
- No temporal reuse.
- No denoising.
- No undocumented lighting approximations.
- Linear floating-point output.
- Recorded invalid samples and numerical errors.

Optimized versions could then be evaluated against this reference.

**Approved** **Absolutely.** Our existing tracer limits certain radiance contributions and silently replaces invalid samples with zero. Those behaviors can conceal errors during validation.

### Q25 · How aggressively should we investigate tracing resolution?

[R05 · Progressive integration](Phase-6.7.4.md) · Codex

| Resolution | Pixels | Percentage of 4K |
|---|---:|---:|
| 320 × 180 | 57,600 | 0.69% |
| 480 × 270 | 129,600 | 1.56% |
| 640 × 360 | 230,400 | 2.78% |
| 960 × 540 | 518,400 | 6.25% |
| 1280 × 720 | 921,600 | 11.11% |
| 1920 × 1080 | 2.07 million | 25% |
| 2560 × 1440 | 3.69 million | 44.44% |
| 3840 × 2160 | 8.29 million | 100% |

**Approved** **Test all eight.** Maintain native 4K primary visibility for production while investigating how much secondary lighting resolution we can afford, including full-resolution tracing in selected regions.

### Q26 · How far should we push samples per pixel?

[R05 · Progressive integration](Phase-6.7.4.md) · Codex

I'd like to establish convergence curves across the following range.

| Experiment | Samples per pixel |
|---|---|
| Extremely low sample | 1, 2, 4 |
| Interactive research | 8, 16 |
| Cinematic | 32, 64 |
| High-quality reference | 128, 256 |
| Advanced reference | 512, 1,024 |
| Extreme reference | 2,048, 4,096+ |

**Approved** **Explore the full range**, using smaller scenes and native-resolution crops for expensive experiments. Stop when additional samples provide negligible measurable improvement.

### Q27 · Should production allocate rays according to what is visible in the image?

[R18 · Adaptive sampling](Phase-6.7.4.md) · Codex

For example, a frame containing a trout could prioritize its eyes, scales, surrounding water and refracted sunlight.

I propose twelve allocation factors.

1. Screen coverage.
2. Camera distance.
3. Focus distance.
4. Material roughness.
5. Reflection visibility.
6. Transmission and refraction.
7. Lighting variance.
8. Motion.
9. Newly revealed surfaces.
10. Hero subject importance.
11. Contact shadows.
12. Remaining export budget.

**Approved** **All twelve.** We should visualize the ray distribution so we can see exactly where the renderer spends time.

### Q28 · How much additional production time should path tracing initially receive?

[R18 · Adaptive sampling](Phase-6.7.4.md) · Codex

Our current slowest qualified export leaves approximately 236 seconds available before the corrective phase.

- **A.** 20 additional seconds.
- **B.** 40 additional seconds.
- **C.** 60 additional seconds.
- **D.** 90 additional seconds.
- **E.** 120 additional seconds.
- **F.** Adapt the allocation according to measured visual improvement and recovered performance.

**Approved** **F, starting around B.** Forty additional seconds corresponds to approximately 28 milliseconds per frame. I'd protect the remaining budget for geometry, water, vegetation and wildlife.

We can investigate substantially higher costs in research mode.

### Q29 · Should we investigate a fully path-traced production film even if the first attempts exceed 15 minutes?

[R27 · Full-path feasibility](Phase-6.7.4.md) · Codex

- **A.** Keep full path tracing exclusive to reference work.
- **B.** Attempt fully path-traced individual hero shots.
- **C.** Attempt fully path-traced 5–10-second sequences.
- **D.** Attempt fully path-traced 60-second films.
- **E.** Establish the fastest visually acceptable fully path-traced configuration at multiple resolutions.
- **F.** Pursue B–E while protecting the hybrid production renderer.

**Approved** **F.** I want a measured answer to how far your M1 Pro can go. We should use shorter experiments to identify viable configurations before committing to expensive full-film trials.

### Q30 · Should different types of light have independent bounce limits?

[R06 · Diffuse transport](Phase-6.7.4.md) · Codex

| Path type | Experimental bounce limits |
|---|---|
| Diffuse | 1–12 |
| Glossy | 1–12 |
| Perfect reflection | 1–16 |
| Transmission | 2–24 |
| Water refraction | 2–24 |
| Transparent foliage | 4–64 |
| Volumetric scattering | 1–16 |
| Subsurface scattering | 1–32 |
| Overall path depth | 1–64 |

**Approved** **Yes, all nine categories.** Transparent leaves, underwater light and glass-like droplets have very different requirements. These are research ceilings that we'll refine through testing.

### Q31 · Should we investigate advanced light sampling techniques?

[R08 · Light sampling](Phase-6.7.4.md) · Codex

1. Uniform light sampling.
2. Cosine-weighted hemisphere sampling.
3. Next-event estimation.
4. Multiple importance sampling.
5. GGX visible normal sampling.
6. Environment map importance sampling.
7. Sun disk sampling.
8. Emissive geometry sampling.
9. Light trees.
10. Spatial light selection.
11. Path guiding.
12. Reservoir-based direct lighting.
13. Reservoir-based indirect lighting.
14. Bidirectional path tracing.
15. Photon mapping.
16. Progressive photon mapping.

**Approved** **All sixteen as a research roadmap**, beginning with 2–7. I would investigate the more advanced methods when our hero scenes demonstrate a specific need.

### Q32 · How deeply should we explore global illumination?

[R26 · Hybrid trials](Phase-6.7.4.md) · Codex

- **A.** Direct sunlight and skylight.
- **B.** Single-bounce indirect illumination.
- **C.** Multi-bounce diffuse illumination.
- **D.** Colored indirect lighting and natural color bleeding.
- **E.** Dynamic global illumination from moving geometry.
- **F.** Volumetric indirect lighting.
- **G.** Underwater indirect illumination.
- **H.** All seven.

**Approved** **H.** Imagine sunlight bouncing off golden grass onto a nearby stone, green light filtering through forest leaves, and underwater illumination changing as the river surface moves.

Those subtle exchanges could make a substantial difference to our realism.

### Q33 · Should we investigate multiple strategies for reusing expensive lighting calculations?

[R26 · Hybrid trials](Phase-6.7.4.md) · Codex

| Technique | Application |
|---|---|
| Irradiance probes | Broad environmental lighting |
| Radiance caching | Repeated indirect lighting queries |
| World-space reservoirs | Reusing selected lighting samples |
| Screen-space reservoirs | Nearby pixel sampling |
| Temporal reservoirs | Previous-frame lighting |
| Surface caches | Stable geometry |
| Reflection caches | Expensive reflected scenes |
| Directional irradiance | Preserving lighting direction |
| Adaptive probe placement | Concentrating detail where needed |
| Sparse voxel lighting | Volumetric representations |
| Offline lighting baking | Static environmental contributions |
| Camera-path-aware precomputation | Known animation sequences |

**Approved** **All twelve**, evaluated against the strict reference renderer. Any production precomputation must count toward cold export timing when it is generated for that export.

### Q34 · How physically accurate should shadows become?

[R26 · Hybrid trials](Phase-6.7.4.md) · Codex

I'd like to investigate:

1. Accurate solar angular diameter.
2. Distance-dependent penumbra.
3. Ray-traced contact shadows.
4. Multi-bounce indirect shadow illumination.
5. Colored transparent shadows.
6. Leaf transmission.
7. Water-surface shadow distortion.
8. Underwater shadows.
9. Volumetric shadows.
10. Wildlife self-shadowing.
11. Feather and fur shadows.
12. Cloud shadows.
13. Moving vegetation shadows.
14. Ground contact and ambient occlusion.
15. Soft shadows from extended light sources.
16. Shadows visible in reflections.

**Approved** **All sixteen**, initially prioritizing sunlight, vegetation, contact and underwater shadows.

### Q35 · What should our reflections be capable of capturing?

[R26 · Hybrid trials](Phase-6.7.4.md) · Codex

- **A.** Terrain and environment.
- **B.** Waterfall and spray.
- **C.** Individual trees and vegetation.
- **D.** Moving wildlife.
- **E.** Objects outside the camera frame.
- **F.** Clouds and atmospheric lighting.
- **G.** Reflections within reflections.
- **H.** Rough surface reflections.
- **I.** Reflections through water droplets.
- **J.** Underwater reflections and total internal reflection.
- **K.** Motion-blurred reflections.
- **L.** All eleven.

**Approved** **L.** One benchmark should follow an eagle approaching the river, crossing its reflection and disturbing the water.

### Q36 · Should we replace the current simplified ray-traced water surface?

[R12 · Water transport](Phase-6.7.4.md) · Codex

Our current path tracer determines water intersection using a flat plane, while the production renderer displays animated water.

I'd like to investigate:

- Dynamic displaced triangle meshes.
- Height-field ray intersection.
- Procedural Metal intersection functions.
- Adaptive water tessellation.
- Multiresolution wave representations.
- Surface reconstruction from fluid simulation.
- Accurate entry and exit intersections.
- Nested dielectric boundaries.

**Approved** **Yes to all eight.** I consider this one of the most consequential architectural decisions for River Valley's water realism.

### Q37 · How deeply should we pursue physically accurate caustics?

[R12 · Water transport](Phase-6.7.4.md) · Codex

Caustics are the concentrated patterns of light produced by reflection and refraction.

- **A.** Animated procedural caustics.
- **B.** Projected caustics derived from actual water surface normals.
- **C.** Forward-traced sunlight.
- **D.** Photon mapping.
- **E.** Progressive photon mapping.
- **F.** Bidirectional light transport.
- **G.** Manifold next-event estimation for difficult specular paths.
- **H.** Investigate all seven.

**Approved** **H, prioritizing B and C for production experiments.** The underwater trout scene should become our primary caustics benchmark.

### Q38 · Should we compare multiple sampling patterns?

[R04 · Deterministic sampling](Phase-6.7.4.md) · Codex

1. Independent random sampling.
2. Stratified sampling.
3. Jittered sampling.
4. Halton sequences.
5. Sobol sequences.
6. Owen-scrambled Sobol.
7. Progressive multi-jittered sampling.
8. Blue-noise sampling.
9. Spatiotemporal blue noise.
10. Dimension-specific sampling.
11. Adaptive variance sampling.
12. Correlated sampling for controlled comparisons.

**Approved** **All twelve.** I'd especially prioritize scrambled Sobol, progressive sampling and spatiotemporal blue noise.

### Q39 · How should we handle unusually bright samples and fireflies?

[R05 · Progressive integration](Phase-6.7.4.md) · Codex

- **A.** Allow unrestricted radiance.
- **B.** Apply fixed radiance clamping.
- **C.** Apply adaptive outlier detection.
- **D.** Improve importance sampling to prevent extreme values.
- **E.** Use specialized filtering for rare bright contributions.
- **F.** Compare all approaches while preserving an unclamped reference.

**Approved** **F, prioritizing D.** We need to preserve legitimate sunlight, water highlights, dew and reflective scales.

### Q40 · Should our renderer produce individual lighting passes for inspection and reconstruction?

[R05 · Progressive integration](Phase-6.7.4.md) · Codex

I'd like to support twenty diagnostic channels.

| | |
|---|---|
| 1. Beauty | 11. Transmission |
| 2. Direct diffuse | 12. Volume scattering |
| 3. Indirect diffuse | 13. Volume absorption |
| 4. Direct specular | 14. Emission |
| 5. Indirect specular | 15. Geometry normals |
| 6. Reflection | 16. Shading normals |
| 7. Refraction | 17. Depth |
| 8. Shadows | 18. Motion vectors |
| 9. Ambient occlusion | 19. Material and object IDs |
| 10. Albedo | 20. Variance and sample count |

**Approved** **All twenty**, with selective output to control memory and storage.

These channels would also establish a foundation for future compositing capabilities in the editor.

### Q41 · Should each hero scene explicitly target different difficult light paths?

[R28 · Showcase](Phase-6.7.4.md) · Codex

| Hero scene | Primary path-tracing challenge |
|---|---|
| Wet river rock | Layered reflections, wetness, displacement and indirect light |
| Waterfall | Multiple refractions, spray, participating media and atmospheric scattering |
| Forest floor | Multi-bounce lighting, translucent foliage and complex shadows |
| Underwater trout | Caustics, scale reflections, absorption and moving dielectric boundaries |
| Wildflower macro | Subsurface scattering, petal transmission, dew and shallow depth of field |

**Approved** **Yes to all five.** I'd also introduce a controlled lighting variation for each scene so we can test the same subject at different times of day.

### Q42 · How should we establish that our native renderer is physically credible?

[R20 · Cycles validation](Phase-6.7.4.md) · Codex

I propose twelve validation experiments.

1. Cornell box.
2. White furnace energy conservation.
3. Material reciprocity.
4. Chrome and diffuse spheres.
5. Calibrated color chart.
6. Glass sphere over a diffuse surface.
7. Water tank with refracted sunlight.
8. Thin translucent leaf.
9. Wet and dry stone.
10. Subsurface scattering material.
11. Atmospheric scattering chamber.
12. Moving light and moving object.

**Approved** **All twelve**, alongside our five hero scenes. Render equivalent setups in Cycles and inspect differences in linear color before applying display transforms.

### Q43 · What should we prioritize when our renderer differs from Cycles?

[R20 · Cycles validation](Phase-6.7.4.md) · Codex

- **A.** Pixel-level similarity.
- **B.** Correct physical behavior.
- **C.** Visual similarity after matching exposure.
- **D.** Agreement with actual photography.
- **E.** Temporal stability.
- **F.** All five with a documented hierarchy.

**Approved** **F, prioritizing B, D and E.** Cycles is an important independent reference. Real-world observations remain essential, especially when the renderers use different approximations.

## Round 3

### Q44 · What material standard should EB Engine ultimately support?

[R10 · Material parity](Phase-6.7.4.md) · Codex

- **A.** Our own optimized physically based material model.
- **B.** Blender Principled BSDF compatibility.
- **C.** OpenPBR compatibility.
- **D.** MaterialX interchange.
- **E.** glTF physically based materials and extensions.
- **F.** A common internal representation supporting all five.

**Approved** **F, prioritizing A, B and C.** The engine should eventually import complex materials from Blender and preserve their appearance as closely as possible.

### Q45 · How comprehensive should individual materials become?

[R10 · Material parity](Phase-6.7.4.md) · Codex

I propose twenty-four physical properties.

| | |
|---|---|
| 1. Base color | 13. Clearcoat |
| 2. Roughness | 14. Coat roughness |
| 3. Metallic response | 15. Sheen |
| 4. Specular intensity | 16. Fuzz |
| 5. Index of refraction | 17. Thin-film interference |
| 6. Anisotropy | 18. Emission |
| 7. Anisotropic orientation | 19. Opacity |
| 8. Transmission | 20. Normal maps |
| 9. Absorption | 21. Height maps |
| 10. Subsurface scattering | 22. Displacement |
| 11. Scattering distance | 23. Ambient occlusion |
| 12. Physical thickness | 24. Dynamic surface state |

**Approved** **All twenty-four**, with individual features activated only when a material needs them.

### Q46 · Should materials support physically layered surfaces?

[R10 · Material parity](Phase-6.7.4.md) · Codex

Imagine a river stone containing several interacting layers.

1. Underlying granite.
2. Mineral deposits.
3. Erosion and fractures.
4. Embedded dirt.
5. Lichen.
6. Moss.
7. Persistent moisture.
8. A thin water film.
9. Individual droplets.
10. Temporary foam and sediment.

Each layer could influence the appearance of the layers beneath it.

**Approved** **Yes to all ten.** Investigate physically layered light transport alongside faster approximations for production rendering.

### Q47 · Should we build a reusable material graph system?

[R10 · Material parity](Phase-6.7.4.md) · Codex

- **A.** Fixed material presets.
- **B.** Parameterized physical materials.
- **C.** Procedural material graphs.
- **D.** Blender node conversion.
- **E.** Compiled Metal shader specialization.
- **F.** Editable material graphs in the future studio.
- **G.** All six.

**Approved** **G**, beginning with B, C and E. We should establish the underlying graph architecture before developing its editor interface.

### Q48 · Should material properties be expressed in real physical units wherever possible?

[R10 · Material parity](Phase-6.7.4.md) · Codex

Examples include:

- Displacement in millimeters.
- Water depth in meters.
- Thin-film thickness in nanometers.
- Absorption and scattering coefficients per meter.
- Subsurface scattering distances in millimeters.
- Droplet radius in millimeters.
- Fiber diameter in micrometers.
- Surface moisture and saturation.
- Physical texture scale.

**Approved** **Absolutely.** This will help us maintain consistency across assets, cameras, simulations and rendering modes.

### Q49 · How deeply should we investigate surface reflection models?

[S04 · Material energy](Phase-6.7.3.1.md) · Independent review + Codex

1. Lambertian diffuse.
2. Oren–Nayar diffuse.
3. Burley diffuse.
4. GGX microfacets.
5. Beckmann microfacets.
6. Anisotropic GGX.
7. Multiple-scattering microfacets.
8. Height-correlated masking and shadowing.
9. Energy-compensated specular reflection.
10. Exact dielectric Fresnel.
11. Complex conductor Fresnel.
12. Layered clearcoat.
13. Thin-film interference.
14. Sheen and fiber reflection.
15. Measured material response.
16. Wave-optics approximations.

**Approved** **All sixteen as research candidates.** Prioritize GGX, multiple scattering, energy compensation, dielectric Fresnel and layered materials.

### Q50 · How strict should our physical accuracy tests become?

[S04 · Material energy](Phase-6.7.3.1.md) · Independent review + Codex

Our current white-furnace test permits a maximum value of 1.04.

- **A.** Retain the current 4% tolerance.
- **B.** Reduce the tolerance to 2%.
- **C.** Reduce it to 1%.
- **D.** Target 0.5%.
- **E.** Require conservation within measured numerical uncertainty for reference rendering.
- **F.** Establish separate reference and production tolerances.

**Approved** **F, targeting E for reference rendering and C for production initially.** Measure sampling uncertainty independently so we don't mistake numerical noise for a material defect.

### Q51 · Should we investigate measured real-world material data?

[R20 · Cycles validation](Phase-6.7.4.md) · Codex

Rather than relying entirely on artist-selected values, we could incorporate:

- Measured reflectance datasets.
- Refractive index databases.
- Spectral absorption measurements.
- Surface roughness measurements.
- Water optical properties.
- Botanical reflectance studies.
- Fish-scale optical properties.
- Feather reflectance.
- Mineral composition.
- Soil moisture studies.
- Atmospheric scattering measurements.
- Photogrammetry-derived surface properties.

**Approved** **All twelve**, prioritizing accessible scientific data and clearly licensed datasets. Every measured parameter should include its source, units and applicable conditions.

### Q52 · How far should we pursue spectral rendering?

[R14 · Spectral study](Phase-6.7.4.md) · Codex

- **A.** Continue working entirely in RGB.
- **B.** Improve RGB physically based approximations.
- **C.** Introduce selected wavelength evaluations.
- **D.** Implement hero-wavelength path tracing.
- **E.** Develop a multispectral reference renderer.
- **F.** Investigate all approaches and translate successful results into production approximations.

**Approved** **F, prioritizing B, D and E.** Full spectral rendering could become a valuable research tool even if production remains primarily RGB.

### Q53 · Which spectral phenomena should we investigate?

[R14 · Spectral study](Phase-6.7.4.md) · Codex

1. Wavelength-dependent water absorption.
2. Underwater color attenuation.
3. Atmospheric Rayleigh scattering.
4. Atmospheric aerosol scattering.
5. Dispersion in water droplets.
6. Rainbows in waterfall spray.
7. Thin-film interference.
8. Trout-scale iridescence.
9. Feather iridescence.
10. Insect-wing interference.
11. Flower pigmentation.
12. Chlorophyll absorption.
13. Mineral reflectance.
14. Subsurface color transport.
15. Sunset and sunrise color shifts.
16. Camera spectral sensitivity.

**Approved** **All sixteen**, with water, atmosphere, fish scales and plant pigmentation taking priority.

### Q54 · Should we investigate spectral-to-RGB baking?

[R14 · Spectral study](Phase-6.7.4.md) · Codex

We could generate expensive spectral reference data offline and convert suitable results into reusable lookup tables.

For example:

- Water coloration by depth and lighting.
- Iridescent scales by viewing angle.
- Thin-film interference by thickness.
- Leaf transmission by pigment concentration.
- Atmospheric scattering by sun position.

**Approved** **Absolutely.** This is a promising way to investigate advanced optical effects while protecting our production budget. We should measure approximation errors across lighting conditions.

### Q55 · How aggressively should we pursue real displacement?

[S06 · Surface consistency](Phase-6.7.3.1.md) · Codex

- **A.** Normal maps.
- **B.** Height and bump maps.
- **C.** Parallax occlusion mapping.
- **D.** Vertex displacement.
- **E.** Adaptive subdivision.
- **F.** Camera-dependent micropolygons.
- **G.** Procedural microgeometry.
- **H.** Photogrammetry-derived geometry.
- **I.** All eight.

**Approved** **I.** I'd like to test actual geometric detail wherever it affects silhouettes, reflected light, contact shadows and close-up shots.

### Q56 · Should surface detail operate across multiple physical scales?

[S06 · Surface consistency](Phase-6.7.3.1.md) · Codex

| Scale | Example |
|---|---|
| Meters | Boulder shape and geological layers |
| Centimeters | Cracks, erosion and root systems |
| Millimeters | Mineral grains, bark ridges and moss |
| Micrometers | Surface roughness, hairs and fibers |
| Nanometers | Optical interference and thin films |

**Approved** **Yes to all five.** The representation should adapt to projected size. Microscopic detail can use statistical shading when individual elements cannot be resolved.

### Q57 · How should we prevent repetitive or artificial-looking textures?

[S06 · Surface consistency](Phase-6.7.3.1.md) · Codex

1. Triplanar projection.
2. Stochastic texture tiling.
3. Texture bombing.
4. Procedural color variation.
5. Multiscale noise.
6. Geological layering.
7. Curvature-based wear.
8. Ambient moisture patterns.
9. Surface orientation.
10. World-space environmental accumulation.
11. Object-specific seeds.
12. Texture synthesis.
13. Decals and local surface features.
14. Photogrammetry.
15. Habitat-driven material variation.
16. Temporal stability across animation.

**Approved** **All sixteen.** Variation should remain spatially stable and reflect plausible environmental causes.

### Q58 · How detailed should our wet river rock hero scene become?

[R21 · Wet granite](Phase-6.7.4.md) · Codex

I'd like to develop the following eighteen features.

1. High-resolution scanned geometry.
2. Multiple mineral compositions.
3. Quartz inclusions.
4. Crystalline grain structure.
5. Fractures.
6. Rounded erosion.
7. Embedded sediment.
8. Mineral staining.
9. Moss growth.
10. Lichen colonies.
11. Moisture absorption.
12. Capillary wetting.
13. Thin water films.
14. Individual droplets.
15. Water rivulets.
16. Contact darkening.
17. Reflected environmental lighting.
18. Underwater material transitions.

**Approved** **All eighteen.** This should be our first serious natural-material reference scene.

### Q59 · Should wetness become a persistent simulation property?

[R21 · Wet granite](Phase-6.7.4.md) · Codex

Currently, a stone's wet appearance is primarily determined by its position relative to the river and procedural masks.

I'd like to investigate a persistent wetness system influenced by:

- Water contact.
- Rainfall.
- Waterfall spray.
- Surface porosity.
- Gravity.
- Drainage.
- Evaporation.
- Sunlight.
- Wind.
- Ambient humidity.
- Temperature.
- Material composition.

**Approved** **Yes to all twelve.** A stone that has just been splashed should remain wet after the water recedes.

### Q60 · Should we develop a complete family of geological materials?

[R21 · Wet granite](Phase-6.7.4.md) · Codex

- Granite.
- Basalt.
- Sandstone.
- Limestone.
- Slate.
- Quartz.
- Gravel.
- River cobbles.
- Sand.
- Clay.
- Silt.
- Mud.
- Organic soil.
- Weathered sediment.
- Moss-covered stone.
- Submerged stone.

**Approved** **All sixteen as a reusable library**, while selecting a geographically coherent subset for River Valley.

### Q61 · How deeply should we pursue plant translucency and subsurface scattering?

[R22 · Lupine](Phase-6.7.4.md) · Codex

- **A.** Two-sided lighting.
- **B.** Thickness-based transmission.
- **C.** Vein-dependent transmission.
- **D.** Diffusion approximations.
- **E.** Random-walk subsurface scattering.
- **F.** Spectral pigment absorption.
- **G.** Fiber and microhair scattering.
- **H.** All seven.

**Approved** **H.** Backlit leaves and flower petals should be among our primary realism tests.

### Q62 · Which botanical surface details should we simulate?

[R22 · Lupine](Phase-6.7.4.md) · Codex

1. Primary leaf veins.
2. Secondary and tertiary veins.
3. Microscopic vein networks.
4. Epidermal surface texture.
5. Waxy cuticles.
6. Leaf-edge irregularity.
7. Stomata.
8. Leaf hairs.
9. Chlorophyll variation.
10. Pigment gradients.
11. Disease and damage.
12. Insect bites.
13. Dust accumulation.
14. Surface moisture.
15. Dew.
16. Aging and senescence.
17. Petal translucency.
18. Pollen.
19. Petal fibers.
20. Species-specific optical properties.

**Approved** **All twenty**, using projected size and camera distance to determine how each feature is represented.

### Q63 · How far should we take the wildflower macro hero scene?

[R22 · Lupine](Phase-6.7.4.md) · Codex

Imagine a camera moving within centimeters of a lupine in morning sunlight.

I'd like it to capture:

- Individual petal structure.
- Petal thickness.
- Fine hairs along the stem.
- Translucent edges.
- Pollen grains.
- Dew droplets.
- Water refraction through droplets.
- Magnification of underlying veins.
- Subtle movement from wind.
- Petal deformation under droplets.
- Contact with a landing insect.
- Physically based macro depth of field.
- Background bokeh.
- Subsurface illumination.
- Droplet movement and release.

**Approved** **All fifteen.** I'd like this scene to become one of our most demanding tests of close-up photorealism.

### Q64 · How should trout skin and scales be represented?

[R24 · Underwater trout](Phase-6.7.4.md) · Codex

- **A.** High-resolution physically based textures.
- **B.** Procedural scale patterns following anatomy.
- **C.** Individual scale normal and height maps.
- **D.** Adaptive geometric scales.
- **E.** Layered skin, scales and mucus.
- **F.** Angle-dependent iridescence.
- **G.** Subsurface scattering.
- **H.** Dynamic wetness and surface interaction.
- **I.** All eight.

**Approved** **I.** I'd like the scales to respond individually to changing light as the trout rotates beneath the water.

### Q65 · How deeply should we investigate eyes?

[R24 · Underwater trout](Phase-6.7.4.md) · Codex

1. Cornea.
2. Iris.
3. Pupil.
4. Lens.
5. Sclera where anatomically applicable.
6. Internal refraction.
7. Species-specific refractive properties.
8. Wet surface coatings.
9. Environmental reflections.
10. Iris microstructure.
11. Pupil response.
12. Internal scattering.
13. Eyelid interaction where applicable.
14. Anatomically correct orientation.
15. Caustics.
16. Species-specific motion.

**Approved** **All sixteen.** Eyes are particularly important to convincing animal close-ups.

### Q66 · Should we develop dedicated feather, fur and insect-wing scattering models?

[R10 · Material parity](Phase-6.7.4.md) · Codex

I'd like to investigate:

- Anisotropic hair scattering.
- Longitudinal and azimuthal roughness.
- Fiber transmission.
- Multiple scattering through fur.
- Feather shafts.
- Feather barbs.
- Feather barbules.
- Iridescent feather structures.
- Directional feather sheen.
- Wet feather grouping.
- Insect-wing membranes.
- Thin-film interference.
- Wing scales.
- Microstructural coloration.
- Translucent wing veins.
- Direction-dependent reflections.

**Approved** **All sixteen**, with reference experiments first and efficient production approximations developed alongside the later wildlife phases.

### Q67 · Should we develop adaptive material complexity?

[R19 · Optimize and bound](Phase-6.7.4.md) · Codex

A single material could have several representations.

| Quality level | Representation |
|---|---|
| Reference | Full physical model |
| Hero | High-detail layered shading and geometry |
| Near | Detailed physical shading |
| Mid | Simplified physical shading |
| Far | Prefiltered material response |
| Reflection | Importance-dependent material evaluation |
| Shadow | Relevant opacity and transmission |
| Indirect | Energy-preserving approximation |

**Approved** **Yes to all eight.** They should share underlying material data with explicit accuracy checks between representations.

### Q68 · How should we control material memory consumption?

[R19 · Optimize and bound](Phase-6.7.4.md) · Codex

I'd like to investigate:

1. Texture streaming.
2. Mipmaps.
3. Virtual texturing.
4. Texture atlases.
5. Texture arrays.
6. ASTC compression.
7. Channel packing.
8. Procedural generation.
9. Material deduplication.
10. Shared material instances.
11. Camera-aware loading.
12. Predictive residency.
13. Sparse texture resources where supported.
14. Runtime resolution adaptation.
15. GPU-generated detail.
16. Per-material memory budgets.

**Approved** **All sixteen**, with hardware capability checks and quality comparisons against uncompressed source assets.

### Q69 · Should we establish a dedicated material performance budget?

[R20 · Cycles validation](Phase-6.7.4.md) · Codex

- **A.** 15 additional seconds per film.
- **B.** 30 additional seconds.
- **C.** 45 additional seconds.
- **D.** 60 additional seconds.
- **E.** Dynamic allocation based on visual value and measured savings.

**Approved** **E, beginning with approximately 20–30 seconds.** That gives us roughly 14–21 additional milliseconds per frame on average.

This is separate from our proposed lighting allocation, and we'll account for overlapping costs when benchmarking the complete film.

### Q70 · Should every hero material undergo a standardized lighting test?

[R20 · Cycles validation](Phase-6.7.4.md) · Codex

I'd like to create a virtual material laboratory with:

- Direct midday sunlight.
- Morning light.
- Golden-hour light.
- Overcast conditions.
- Forest shade.
- Backlighting.
- Grazing light.
- Underwater illumination.
- Neutral studio lighting.
- High dynamic range environmental lighting.
- Moving light sources.
- Moving cameras.

**Approved** **All twelve.** This will help us identify materials that look convincing only under a specific lighting setup.

### Q71 · Should we compare each major material against four independent references?

[R20 · Cycles validation](Phase-6.7.4.md) · Codex

| Reference | Purpose |
|---|---|
| Real photography | Visual authenticity |
| Measured physical data | Numerical accuracy |
| Blender Cycles | Independent rendering comparison |
| EB native reference tracer | Internal rendering comparison |

**Approved** **Yes to all four**, with identical camera, lighting, scale and exposure wherever we can reproduce them.

### Q72 · Should we establish an asset and material acceptance system?

[S00 · Inventory and recovery](Phase-6.7.3.1.md) · Codex

Each production material would receive a record covering:

1. Physical dimensions.
2. Source and creator.
3. License.
4. Texture resolution.
5. Color space.
6. Physical parameters.
7. Measured versus estimated values.
8. Material graph version.
9. Supported rendering modes.
10. Known approximations.
11. Memory consumption.
12. Rendering cost.
13. Reference comparisons.
14. Temporal stability.
15. Approved quality levels.
16. Replacement and upgrade history.

**Approved** **All sixteen.** This makes our material library reusable beyond River Valley and gives us a reliable foundation for future scenes.

## Round 4

### Q73 · How ambitious should our reconstruction system become?

[R17 · Reconstruction](Phase-6.7.4.md) · Codex

- **A.** Basic spatial denoising.
- **B.** Advanced temporal denoising.
- **C.** Physically informed reconstruction using scene geometry.
- **D.** Offline bidirectional reconstruction using previous and future frames.
- **E.** Machine learning-assisted reconstruction.
- **F.** A specialized reconstruction engine combining all five.

**Approved** **F, prioritizing B, C and D.** I'd like reconstruction to become a core rendering subsystem that benefits every future EB Engine project.

### Q74 · What should our ultimate reconstruction objective be?

[R17 · Reconstruction](Phase-6.7.4.md) · Codex

For example, could we produce an image using four path samples that approaches the visual quality of a much more expensive reference?

- **A.** Match a reference using twice as many samples.
- **B.** Match four times as many samples.
- **C.** Match eight times as many samples.
- **D.** Match sixteen times as many samples.
- **E.** Investigate improvements beyond sixteen times.
- **F.** Establish the highest demonstrable improvement for each material and scene.

**Approved** **F, targeting C and D as ambitious research goals.** We should measure actual image quality and total rendering cost, including reconstruction.

### Q75 · Should we establish a strict detail-preservation policy?

[R17 · Reconstruction](Phase-6.7.4.md) · Codex

I propose protecting:

1. Individual grass blades.
2. Leaf silhouettes.
3. Fine branches.
4. Flower petals.
5. Petal veins.
6. Moss fibers.
7. Rock grain.
8. Fish scales.
9. Animal eyes.
10. Feather barbs.
11. Fur strands.
12. Water droplets.
13. Specular highlights.
14. Water caustics.
15. Foam and spray.
16. Thin atmospheric light shafts.

**Approved** **All sixteen.** I would accept a little residual noise before accepting unnaturally smooth surfaces or disappearing physical detail.

### Q76 · Should the renderer be allowed to reconstruct primary image detail at lower resolutions?

[R17 · Reconstruction](Phase-6.7.4.md) · Codex

- **A.** Always maintain native 4K primary rendering.
- **B.** Permit lower-resolution secondary lighting.
- **C.** Permit lower-resolution reflections and volumetrics when validated.
- **D.** Experiment with temporal supersampling.
- **E.** Experiment with reconstructed 4K output as a separate profile.
- **F.** Investigate all approaches while maintaining a strict native 4K production reference.

**Approved** **F, with A as our production foundation.** Every reconstructed configuration should be explicitly labeled and independently evaluated.

### Q77 · How comprehensive should our motion representation become?

[S05 · Temporal stability](Phase-6.7.3.1.md) · Codex

| Motion type | Application |
|---|---|
| Camera | Moving viewpoints |
| Rigid body | Rocks, branches and objects |
| Skeletal | Wildlife |
| Deformation | Muscles, skin and plants |
| Procedural | Wind-driven vegetation |
| Fluid | Rivers and waterfalls |
| Particle | Foam, droplets and spray |
| Volumetric | Clouds, mist and fog |
| Reflection | Reflected objects |
| Refraction | Underwater subjects |
| Shadow | Moving shadows |
| Lighting | Changing indirect illumination |
| Subpixel | Fine geometry |
| Lens | Depth of field and focus changes |
| Material | Animated surface properties |
| Topology | Breaking water and changing geometry |

**Approved** **All sixteen**, investigating dedicated motion information and confidence estimates for each relevant effect.

### Q78 · Should we support multiple motion layers per pixel?

[S05 · Temporal stability](Phase-6.7.3.1.md) · Codex

For example:

```text
Camera
   │
   ├── Water surface motion
   │     ├── Reflected forest motion
   │     └── Refracted trout motion
   │
   ├── Suspended bubble motion
   │
   └── Riverbed visibility
```

- **A.** One motion vector per pixel.
- **B.** Two motion layers.
- **C.** Separate vectors for important rendering passes.
- **D.** Selective multilayer motion for complex surfaces.
- **E.** Investigate deep-image representations for offline reference work.
- **F.** Compare all five approaches.

**Approved** **F, prioritizing C and D.** Multiple layers should be allocated selectively because full-resolution buffers can become expensive.

### Q79 · Should we develop persistent object and surface identities?

[S05 · Temporal stability](Phase-6.7.3.1.md) · Codex

These would allow us to determine whether a pixel still represents the same physical surface.

I propose tracking:

1. Object ID.
2. Instance ID.
3. Mesh ID.
4. Primitive ID.
5. Material ID.
6. Surface coordinates.
7. Barycentric coordinates.
8. World position.
9. Geometry normal.
10. Shading normal.
11. Surface velocity.
12. Previous position.
13. Future position.
14. Simulation identity.
15. Surface age.
16. Material state changes.

**Approved** **All sixteen where applicable.** We should determine the smallest useful representation for each rendering mode and avoid allocating unnecessary channels.

### Q80 · How accurately should we handle newly revealed surfaces?

[S05 · Temporal stability](Phase-6.7.3.1.md) · Codex

Imagine the eagle flying in front of a mountain. As it moves away, the renderer must reconstruct the previously hidden mountain.

I'd like to investigate:

- Previous-frame visibility.
- Future-frame visibility.
- Depth consistency.
- Surface identity.
- Normal consistency.
- Material consistency.
- Geometry reprojection.
- World-space lighting caches.
- Neighboring sample reuse.
- Additional emergency rays.
- History rejection.
- Confidence-weighted blending.
- Occlusion boundary detection.
- Newly revealed texture detail.
- Transparent surface handling.
- Motion-aware resampling.

**Approved** **All sixteen.** Newly revealed surfaces should be a dedicated benchmark because they're a common source of trailing artifacts.

### Q81 · Which spatial denoising techniques should we investigate?

[R17 · Reconstruction](Phase-6.7.4.md) · Codex

1. Gaussian filtering as a control.
2. Bilateral filtering.
3. Cross-bilateral filtering.
4. Depth-guided filtering.
5. Normal-guided filtering.
6. Albedo-guided filtering.
7. Material-aware filtering.
8. Variance-guided filtering.
9. À-trous wavelet filtering.
10. Multiscale decomposition.
11. Non-local means.
12. Regression-based filtering.
13. Feature-guided reconstruction.
14. Joint bilateral upsampling.
15. Edge-aware sampling.
16. Frequency-aware filtering.

**Approved** **All sixteen as research candidates.** I'd prioritize variance-guided, geometry-aware and multiscale filtering for the initial Metal implementation.

### Q82 · Should we denoise individual lighting components separately?

[R17 · Reconstruction](Phase-6.7.4.md) · Codex

| Component | Reconstruction priority |
|---|---|
| Direct diffuse | Preserve shadow boundaries |
| Indirect diffuse | Remove low-frequency noise |
| Direct specular | Preserve bright highlights |
| Indirect specular | Maintain reflected detail |
| Transmission | Preserve refracted geometry |
| Subsurface scattering | Retain soft physical diffusion |
| Volume scattering | Stabilize fog and mist |
| Shadows | Preserve contact and penumbra |
| Ambient occlusion | Protect fine geometry |
| Caustics | Preserve concentrated light |
| Emission | Preserve luminous detail |
| Sky illumination | Prevent banding and flicker |

**Approved** **All twelve when present.** Separate filters should let us apply stronger noise reduction to indirect light while protecting detailed reflections and highlights.

### Q83 · Should we investigate separating material appearance from illumination before denoising?

[R17 · Reconstruction](Phase-6.7.4.md) · Codex

For example, a detailed rock could be separated into:

- High-resolution surface color.
- Geometric detail.
- Roughness variation.
- Direct illumination.
- Indirect illumination.
- Specular reflection.
- Moisture response.

We could reconstruct noisy lighting independently, then recombine it with the original surface detail.

**Approved** **Absolutely.** Evaluate where this separation is physically valid, including careful handling of dark materials, metals, transmission and layered surfaces.

### Q84 · Should the denoiser automatically recognize physical detail that resembles noise?

[R17 · Reconstruction](Phase-6.7.4.md) · Codex

Examples include:

- Glittering water.
- Small quartz crystals.
- Fine fish scales.
- Sparkling dew.
- Tiny airborne droplets.
- Moving pollen.
- Sunlight between leaves.
- Individual stars.
- Feather highlights.
- Thin reflections.
- Underwater caustics.
- Insect wings.

**Approved** **Yes to all twelve.** The renderer should use material properties, geometry, motion and sample statistics to distinguish genuine detail from sampling noise.

### Q85 · How many frames should we allow the renderer to examine?

[R17 · Reconstruction](Phase-6.7.4.md) · Codex

| Window | Purpose |
|---|---|
| 1 frame | Independent spatial reference |
| 2 frames | Basic temporal accumulation |
| 3 frames | Short-term motion consistency |
| 5 frames | Bidirectional reconstruction |
| 9 frames | Extended motion analysis |
| 17 frames | Stable environmental illumination |
| 33 frames | Long-term lighting reuse |
| Entire shot | Offline visibility and lighting analysis |

**Approved** **Test all eight**, with adaptive windows based on motion and scene complexity. Long windows should use compact representations, streaming or recomputation.

### Q86 · Should we build a dedicated offline bidirectional reconstruction system?

[R17 · Reconstruction](Phase-6.7.4.md) · Codex

A conventional temporal renderer generally works forward.

```text
Frame 1 → Frame 2 → Frame 3 → Frame 4 → Frame 5
```

An offline renderer can also examine the sequence backward.

```text
Forward history   → → → → →
                         ↓
                  Reconstructed frame
                         ↑
Backward history  ← ← ← ← ←
```

This could improve newly revealed surfaces, temporal stability and low-sample lighting.

**Approved** **Absolutely.** Investigate forward-only, backward-only and combined reconstruction. Count all additional work and intermediate storage against production limits.

### Q87 · Should history accumulation be specific to the material and phenomenon?

[R17 · Reconstruction](Phase-6.7.4.md) · Codex

For example:

| Surface | Experimental history strategy |
|---|---|
| Static mountain | Long history |
| Stationary rock | Long history |
| Moving grass | Short, deformation-aware history |
| Wet rock highlights | Reflection-aware history |
| Fish scales | Short, orientation-aware history |
| Smooth river | Flow-aware history |
| Waterfall | Very short history |
| Spray and foam | Particle-aware history |
| Mist | Volume-aware history |
| Clouds | Wind-aware history |
| Caustics | Light-path-aware history |
| Moving shadows | Visibility-aware history |

**Approved** **All twelve.** I'd replace our current broad land-versus-water distinction with a more intelligent system.

### Q88 · What should cause the renderer to reject historical lighting?

[R17 · Reconstruction](Phase-6.7.4.md) · Codex

1. Object changes.
2. Material changes.
3. Depth disagreement.
4. Normal disagreement.
5. Newly revealed geometry.
6. Invalid motion vectors.
7. Significant lighting changes.
8. Changing water geometry.
9. Reflection changes.
10. Rapid camera motion.
11. Camera cuts.
12. Focus changes.
13. Exposure changes that cannot be compensated.
14. Unstable sampling variance.
15. Simulation discontinuities.
16. Topology changes.
17. Invalid numerical values.
18. Insufficient confidence.

**Approved** **All eighteen.** Each rejection should have a diagnostic reason so we can understand why the renderer discarded information.

### Q89 · Should the renderer use a confidence system for reconstructed pixels?

[R17 · Reconstruction](Phase-6.7.4.md) · Codex

Each reconstructed region could receive a confidence value derived from geometry, motion agreement, variance and sampling history.

| Confidence | Potential action |
|---|---|
| Very high | Reuse validated information |
| High | Combine history and fresh samples |
| Medium | Increase fresh ray allocation |
| Low | Reduce historical contribution |
| Invalid | Generate new information |

**Approved** **Yes.** We should test whether confidence predicts actual reconstruction error against the reference tracer.

### Q90 · Should we investigate a dynamic ray budget for every frame?

[R18 · Adaptive sampling](Phase-6.7.4.md) · Codex

Instead of allocating the same number of rays to each eligible region, the renderer could distribute work according to:

- Visibility.
- Estimated lighting variance.
- Subject importance.
- Material complexity.
- Motion.
- Reflection contribution.
- Refraction.
- Focus distance.
- Surface detail.
- Shadow complexity.
- History confidence.
- Newly revealed surfaces.
- Caustic intensity.
- Previous rendering cost.
- Predicted future visibility.
- Remaining export time.

**Approved** **All sixteen.** Start with fixed-cost comparisons to establish whether intelligent allocation improves quality before increasing the total budget.

### Q91 · Should we develop a preliminary analysis pass before expensive rendering?

[R18 · Adaptive sampling](Phase-6.7.4.md) · Codex

This pass could generate a low-cost representation of the frame containing:

1. Visible geometry.
2. Depth.
3. Normals.
4. Material classifications.
5. Motion.
6. Object importance.
7. Reflection regions.
8. Shadow boundaries.
9. Water and transparent regions.
10. Environmental volumes.
11. Estimated lighting complexity.
12. Projected detail.
13. Sampling history.
14. Predicted reconstruction quality.

**Approved** **Yes to all fourteen.** We should reuse existing visibility and geometry information wherever possible and measure the overhead of any additional pass.

### Q92 · How should rays be distributed spatially?

[R18 · Adaptive sampling](Phase-6.7.4.md) · Codex

- **A.** Uniformly across the image.
- **B.** Per pixel according to estimated variance.
- **C.** Per tile according to complexity.
- **D.** Per object according to importance.
- **E.** Per material according to lighting requirements.
- **F.** Per light path according to expected contribution.
- **G.** Hierarchically combining all six.

**Approved** **G.** I'd like to investigate tile sizes from 4 × 4 through 64 × 64 pixels, with finer allocation inside complex regions.

### Q93 · Should we allow the renderer to borrow time between shots?

[R18 · Adaptive sampling](Phase-6.7.4.md) · Codex

Imagine an establishing shot that finishes significantly under budget. We could reinvest the savings into underwater caustics, wildlife or a waterfall close-up.

Options include:

- **A.** Fixed costs per frame.
- **B.** Fixed budgets per shot.
- **C.** Adaptive budgets per shot.
- **D.** Dynamic redistribution across the film.
- **E.** Predictive whole-film optimization with a protected quality floor.

**Approved** **E.** We know the duration and camera path of every shot before export. This could become a major advantage of EB Engine.

### Q94 · Should we include an explicit minimum sampling guarantee?

[R18 · Adaptive sampling](Phase-6.7.4.md) · Codex

Even regions with extremely high confidence would periodically receive fresh samples to detect unexpected changes.

This could prevent:

- Permanently stale lighting.
- Frozen reflections.
- Accumulated bias.
- Missing small moving objects.
- Delayed responses to lighting changes.
- Invisible changes behind transparent surfaces.

**Approved** **Absolutely.** The minimum could vary by material and motion, with independent tests for rare events and slowly changing light.

### Q95 · How deeply should we investigate machine learning-assisted denoising?

[R17 · Reconstruction](Phase-6.7.4.md) · Codex

- **A.** Traditional mathematical filtering only.
- **B.** Intel Open Image Denoise as an independent benchmark.
- **C.** Metal compute-based neural inference.
- **D.** Core ML integration.
- **E.** Apple Neural Engine acceleration where supported.
- **F.** A specialized EB Engine denoising model trained on our own reference renders.
- **G.** Investigate B–F alongside traditional filtering.

**Approved** Test conventional filters, OIDN, Metal, Core ML and eligible Neural Engine execution. Count no acceleration until end-to-end measurements confirm it.

### Q96 · Should we investigate using the CPU, GPU and Neural Engine concurrently?

[R17 · Reconstruction](Phase-6.7.4.md) · Codex

Potential responsibilities include:

| Hardware | Experimental responsibility |
|---|---|
| GPU | Rasterization, ray tracing and geometry |
| CPU | Scene preparation, scheduling and simulation |
| Neural Engine | Supported reconstruction models |
| Media engines | Hardware video encoding |

**Approved** **Yes.** Verify actual hardware placement, synchronization, memory bandwidth and total export time. We shouldn't assume a model runs on the Neural Engine simply because it uses Core ML.

### Q97 · Should we investigate training our own nature-specific denoiser?

[R17 · Reconstruction](Phase-6.7.4.md) · Codex

Training data could include matched low-sample and high-sample versions of:

- Waterfalls.
- River reflections.
- Underwater caustics.
- Grass.
- Forest foliage.
- Flowers.
- Wet rocks.
- Fish scales.
- Feathers.
- Fur.
- Volumetric clouds.
- Spray and mist.

**Approved** **Yes as a longer-term research objective.** Begin with a small feasibility study using our own reference renders, separate validation scenes and local inference benchmarks.

### Q98 · What restrictions should apply to AI-assisted reconstruction?

[R17 · Reconstruction](Phase-6.7.4.md) · Codex

I'd propose the following.

1. No invented objects.
2. No altered anatomy.
3. No invented surface features.
4. No artificial textural sharpening that changes material identity.
5. No inconsistent detail between frames.
6. No changes to scene composition.
7. No hidden exposure or color modifications.
8. No unauthorized external processing.
9. Reproducible evaluation settings.
10. A conventional fallback for every production feature.

**Approved** **All ten.** The primary objective is recovering information supported by the rendered scene.

### Q99 · Should we develop compressed temporal history representations?

[R19 · Optimize and bound](Phase-6.7.4.md) · Codex

1. Half-precision lighting.
2. Packed normals.
3. Quantized motion vectors.
4. Compressed depth.
5. Material-specific history.
6. Variable-resolution history.
7. Tile-based allocation.
8. Sparse history.
9. Shared lighting caches.
10. Reduced-resolution variance.
11. Selective channel retention.
12. GPU memory reuse.
13. Sliding frame windows.
14. Hierarchical representations.
15. Streaming selected intermediates.
16. Recomputing inexpensive information.

**Approved** **All sixteen**, with precision comparisons against uncompressed reference data.

### Q100 · How much unified memory should reconstruction initially be allowed to consume?

[R19 · Optimize and bound](Phase-6.7.4.md) · Codex

- **A.** 256 MB.
- **B.** 512 MB.
- **C.** 1 GB.
- **D.** 2 GB.
- **E.** 3 GB.
- **F.** Adaptive allocation based on system pressure.

**Approved** **F, beginning with 512 MB–1 GB.** Our current renderer already uses approximately 3.17 GB of Metal allocations. We should preserve room for higher-quality assets, geometry and simulation.

### Q101 · Should we build a dedicated temporal torture-test suite?

[S05 · Temporal stability](Phase-6.7.3.1.md) · Codex

I propose twenty controlled sequences.

| | |
|---|---|
| 1. Fast camera pan | 11. Moving shadow |
| 2. Slow camera dolly | 12. Waterfall spray |
| 3. Moving grass | 13. Underwater caustics |
| 4. Individual leaves | 14. Waterline crossing |
| 5. Thin branches | 15. Reflected wildlife |
| 6. Eagle crossing the sky | 16. Focus pull |
| 7. Trout crossing rocks | 17. Sudden lighting change |
| 8. Fish-scale highlights | 18. Camera cut |
| 9. Moving water reflections | 19. Newly revealed geometry |
| 10. Droplets and foam | 20. Interrupted export and resume |

**Approved** **All twenty.** These tests should become permanent regression scenes throughout development.

### Q102 · How should we measure reconstruction quality?

[S05 · Temporal stability](Phase-6.7.3.1.md) · Codex

1. PSNR.
2. SSIM.
3. Multiscale SSIM.
4. Perceptual image difference.
5. Linear radiance error.
6. Temporal variance.
7. Motion-compensated residuals.
8. Ghosting duration.
9. Disocclusion recovery time.
10. Edge sharpness.
11. High-frequency detail retention.
12. Shadow stability.
13. Reflection stability.
14. Highlight preservation.
15. Color consistency.
16. Material identity preservation.
17. Visual inspection at normal speed.
18. Slow-motion inspection.
19. Native-resolution crop inspection.
20. Comparison against high-sample references.

**Approved** **All twenty where applicable.** No single metric should determine whether a reconstruction technique qualifies for production.

### Q103 · Should we require full determinism across export workflows?

[S05 · Temporal stability](Phase-6.7.3.1.md) · Codex

I'd like to compare:

- A continuous export.
- An interrupted and resumed export.
- An individually rendered frame.
- A selected range of frames.
- A shot rendered in isolation.
- An export using a different processing order.

**Approved** **Yes**, targeting equivalent pre-encode results within explicitly measured numerical tolerances. Temporal effects may require validated history checkpoints or preroll to reproduce the same image.

### Q104 · How should we budget reconstruction performance?

[R17 · Reconstruction](Phase-6.7.4.md) · Codex

- **A.** Allow 5 ms per frame.
- **B.** Allow 10 ms per frame.
- **C.** Allow 20 ms per frame.
- **D.** Allow 40 ms per frame.
- **E.** Allow higher costs when they eliminate more expensive ray tracing.
- **F.** Evaluate the net cost of rendering and reconstruction together.

**Approved** **F, initially targeting B–C.**

A 20 ms reconstruction pass costs approximately 29 seconds across the complete film. If it eliminates 60 seconds of ray tracing while preserving quality, it provides a net saving of around 31 seconds.

### Q105 · How ambitious should our reconstruction research targets become?

[R17 · Reconstruction](Phase-6.7.4.md) · Codex

| Target | Research objective |
|---|---|
| Conservative | 2× effective sampling improvement |
| Strong | 4× effective sampling improvement |
| Ambitious | 8× effective sampling improvement |
| Advanced | 16× effective sampling improvement |
| Experimental | 32× or greater in suitable regions |

**Approved** **Investigate all five**, with 4–8× as an initial ambition and higher improvements treated as experimental. These are goals to validate against reference images, without assuming corresponding speedups.

## Round 5

### Q106 · How far should we push geometric complexity?

[R02 · Metal intersections](Phase-6.7.4.md) · Codex

I propose testing the following scene sizes.

| Experiment | Source triangles |
|---|---:|
| Current baseline | 9.51 million |
| Enhanced | 15 million |
| Detailed | 25 million |
| Advanced | 50 million |
| Extreme | 100 million |
| Research | 250 million |
| Virtualized environment | 500 million–1 billion+ |

These larger numbers represent total available source geometry. Only the necessary geometry would be resident and rendered at a given time.

**Approved** **Investigate all seven levels.** I'd like to establish the practical limits of your M1 Pro using instancing, streaming, adaptive subdivision and geometry virtualization.

### Q107 · Should we develop our own virtualized geometry system?

[R02 · Metal intersections](Phase-6.7.4.md) · Codex

For familiar context, Unreal Engine's Nanite demonstrates the general concept of rendering extremely detailed source geometry through hierarchical selection.

I'd like to investigate an original Metal-native implementation incorporating:

1. Hierarchical mesh clusters.
2. Screen-space error.
3. Continuous level of detail.
4. GPU-driven visibility.
5. Meshlet culling.
6. Hierarchical depth testing.
7. Geometry compression.
8. Quantized vertex positions.
9. Compressed normals.
10. Geometry streaming.
11. Predictive camera-aware loading.
12. GPU-driven indirect drawing.
13. Instance hierarchies.
14. Occlusion-aware residency.
15. Crack-free detail transitions.
16. Motion-stable detail selection.
17. Ray-tracing geometry representations.
18. Camera-dependent subdivision.
19. Geometry page caching.
20. Runtime memory budgeting.

**Approved** **All twenty.** I consider this one of the most valuable potential additions to EB Engine's long-term architecture.

### Q108 · Should we maintain separate geometric representations for different workloads?

[R02 · Metal intersections](Phase-6.7.4.md) · Codex

| Representation | Purpose |
|---|---|
| Source | Maximum available authoring detail |
| Reference | High-accuracy path tracing |
| Hero | Extreme close-ups |
| Near | Foreground objects |
| Mid | Environmental detail |
| Distant | Landscape silhouettes |
| Reflection | Reflected appearances |
| Shadow | Light visibility |
| Indirect | Global illumination |
| Collision | Physical interaction |
| Simulation | Water, wind and environmental response |
| Editor | Responsive interaction |

**Approved** **All twelve**, derived from common source assets and tested for visual consistency.

A rock should retain its recognizable shape whether viewed directly, reflected underwater or casting a shadow.

### Q109 · How important is unrestricted camera movement?

[R02 · Metal intersections](Phase-6.7.4.md) · Codex

- **A.** Optimize exclusively for our current benchmark cameras.
- **B.** Optimize for predefined cinematic paths.
- **C.** Support arbitrary camera placements throughout River Valley.
- **D.** Support close-up exploration of any major environmental subject.
- **E.** Build a reusable world capable of supporting future interactive editing.
- **F.** Support B–E while retaining camera-aware export optimization.

**Approved** **F.** I'd like us to move toward a functioning 3D world where you can eventually place a camera anywhere and create new cinematic sequences.

### Q110 · What real-world environment should inspire River Valley?

[R28 · Showcase](Phase-6.7.4.md) · Codex

- **A.** Pacific Northwest temperate rainforest.
- **B.** Canadian Rockies.
- **C.** California Sierra Nevada.
- **D.** Colorado alpine wilderness.
- **E.** Swiss Alps.
- **F.** New Zealand mountain wilderness.
- **G.** A geographically coherent fictional valley inspired by several environments.
- **H.** Multiple distinct habitats within a broader mountain watershed.

**Approved** **G and H, primarily inspired by A, B and C.** We could create a landscape with alpine peaks, evergreen forests, granite formations, clear mountain water and lush riverbanks.

### Q111 · Should we develop a physically connected watershed?

[R28 · Showcase](Phase-6.7.4.md) · Codex

Rather than treating the waterfall and river as isolated features, imagine an environment containing:

1. Snow-covered peaks.
2. Alpine lakes.
3. Snowmelt channels.
4. Mountain streams.
5. Tributaries.
6. Rocky cascades.
7. Main waterfall.
8. Plunge pool.
9. Rapids.
10. Shallow riffles.
11. Deep trout pools.
12. Gravel bars.
13. River bends.
14. Floodplains.
15. Wetlands.
16. Forest streams.
17. Downstream lake.
18. Distant valley outlet.

**Approved** **All eighteen as a long-term environmental model**, initially concentrating high-resolution geometry and simulation around the five hero scenes.

### Q112 · How large should our explorable environment become?

[R28 · Showcase](Phase-6.7.4.md) · Codex

- **A.** 100 × 100 meters.
- **B.** 500 × 500 meters.
- **C.** 1 × 1 kilometer.
- **D.** 4 × 4 kilometers.
- **E.** 16 × 16 kilometers.
- **F.** A multiscale world with localized high-detail habitats and distant terrain.
- **G.** Investigate effectively unbounded procedural terrain.

**Approved** **F, targeting D as an initial large-world experiment and G eventually.** Keep detailed geometry and simulations localized around active subjects.

### Q113 · How extensively should we use real-world scans?

[R01 · Scene ingestion](Phase-6.7.4.md) · Codex

- **A.** Use scans primarily for textures.
- **B.** Use scanned geometry for hero objects.
- **C.** Use scanned environmental sections.
- **D.** Build a substantial reusable photogrammetry library.
- **E.** Support user-generated scans.
- **F.** Combine all five with procedural generation.

**Approved** **F.** Real-world scans can introduce the irregularity that is difficult to achieve entirely through procedural modeling.

### Q114 · Which asset sources should we investigate?

[R01 · Scene ingestion](Phase-6.7.4.md) · Codex

1. Poly Haven.
2. ambientCG.
3. BlenderKit.
4. Sketchfab.
5. Fab.
6. Smithsonian Open Access.
7. OpenTopography.
8. USGS terrain datasets.
9. NASA Earth observation datasets.
10. University research collections.
11. Botanical research collections.
12. Geological survey collections.
13. Open-source Blender projects.
14. Quaternius.
15. Public-domain photogrammetry collections.
16. Independent CC0 artists.
17. User-created photography.
18. User-created LiDAR captures.
19. Procedurally generated assets.
20. Original Blender modeling.

**Approved** **All twenty**, prioritizing original, public-domain and CC0 assets with verified permissions. Paid assets, ambiguous licenses and sources requiring account access would remain subject to your review.

### Q115 · How high should source asset resolution go?

[R01 · Scene ingestion](Phase-6.7.4.md) · Codex

| Asset category | Proposed source resolution |
|---|---|
| Distant surfaces | 1K–2K |
| Standard materials | 2K–4K |
| Foreground surfaces | 4K–8K |
| Hero rock | 8K–16K |
| Botanical macro | 8K–16K |
| Wildlife macro | 8K–16K |
| Experimental surface studies | 16K–32K |
| Large terrain | Tiled multiresolution datasets |

**Approved** **Explore all eight levels**, retaining high-quality originals where useful and independently controlling runtime resolution.

For perspective, one uncompressed 16K RGBA8 texture requires approximately 1.07 GB before mipmaps. Selective residency and compression will be essential.

### Q116 · Should we build our own photogrammetry capture workflow?

[R01 · Scene ingestion](Phase-6.7.4.md) · Codex

I'd like to investigate:

- iPhone photography.
- iPhone LiDAR where available.
- Apple Object Capture.
- RealityKit photogrammetry.
- COLMAP.
- Open-source mesh reconstruction.
- Camera calibration.
- Lens distortion correction.
- Image alignment.
- Dense point clouds.
- Mesh reconstruction.
- Texture projection.
- Lighting removal.
- Material extraction.
- Automatic retopology.
- Blender cleanup.
- Native EB asset conversion.
- Real-world scale calibration.

**Approved** **All eighteen as a research roadmap.** Eventually, you could photograph a rock, tree trunk, flower or section of forest floor and bring it directly into EB Engine.

### Q117 · Should we investigate separating baked lighting from scanned materials?

[R01 · Scene ingestion](Phase-6.7.4.md) · Codex

Photogrammetry textures can contain illumination and shadows from the original capture environment.

I propose testing:

1. Diffuse color recovery.
2. Shadow removal.
3. Highlight removal.
4. Ambient occlusion separation.
5. Roughness estimation.
6. Normal extraction.
7. Height reconstruction.
8. Albedo calibration.
9. Multi-image material estimation.
10. Polarized photography.
11. Cross-polarized capture.
12. Physically based material reconstruction.

**Approved** **All twelve.** We need to prevent captured shadows and highlights from being applied again when the asset receives new lighting.

### Q118 · How close should the camera approach the rock?

[R21 · Wet granite](Phase-6.7.4.md) · Codex · Integration 6.7.6

- **A.** Environment view from 10 meters.
- **B.** Medium view from 2 meters.
- **C.** Close-up from 50 centimeters.
- **D.** Macro view from 10 centimeters.
- **E.** Extreme macro from 2–5 centimeters.
- **F.** Continuous camera movement through all five distances.

**Approved** **F.** This would be a demanding test of geometry streaming, physical scale, displacement and material transitions.

### Q119 · How much source geometry should our hero rock contain?

[R21 · Wet granite](Phase-6.7.4.md) · Codex · Integration 6.7.6

- **A.** 100,000 triangles.
- **B.** 500,000 triangles.
- **C.** 1–5 million triangles.
- **D.** 5–20 million triangles.
- **E.** 20–100 million triangles.
- **F.** Preserve the highest useful scan resolution and derive adaptive runtime representations.

**Approved** **F, initially experimenting with C and D.** Our current 3,700-triangle derivative leaves substantial geometric detail unexplored.

### Q120 · What should the complete hero rock environment contain?

[R21 · Wet granite](Phase-6.7.4.md) · Codex · Integration 6.7.6

1. Main scanned boulder.
2. Multiple neighboring boulders.
3. Fractured granite.
4. Quartz inclusions.
5. Exposed mineral veins.
6. Gravel.
7. Fine sediment.
8. Sand.
9. Lichen.
10. Moss.
11. Small rooted plants.
12. Fallen leaves.
13. Sticks and organic debris.
14. Wet and dry transitions.
15. Capillary moisture.
16. Individual droplets.
17. Flowing rivulets.
18. Shallow water contact.
19. Reflections and refraction.
20. Moving caustics.
21. Splash interaction.
22. Underwater continuation.
23. Insect activity.
24. Detailed contact shadows.

**Approved** **All twenty-four**, introduced progressively so we can demonstrate how each layer changes the image.

### Q121 · Should rock geometry respond to geological processes?

[R21 · Wet granite](Phase-6.7.4.md) · Codex · Integration 6.7.6

I'd like to investigate:

- Fracture networks.
- Mineral layering.
- Thermal weathering.
- Freeze-thaw erosion.
- Hydraulic erosion.
- Sediment abrasion.
- Water polishing.
- Chemical weathering.
- Differential erosion.
- Biological weathering.
- Rockfall.
- Sediment deposition.
- Surface porosity.
- Gravity-driven accumulation.
- Waterline staining.
- Moss and lichen colonization.

**Approved** **All sixteen**, starting with offline generation and physically motivated procedural detail.

### Q122 · Should we redesign the entire waterfall environment?

[R25 · Waterfall](Phase-6.7.4.md) · Codex · Integration 6.7.8

- **A.** Preserve its silhouette and improve the water.
- **B.** Rebuild the geological ledge.
- **C.** Rebuild the upstream river and flow transition.
- **D.** Rebuild the plunge pool and downstream environment.
- **E.** Introduce multiple interacting cascades.
- **F.** Rebuild the complete waterfall system while retaining the original camera benchmarks.

**Approved** **F.** The waterfall should emerge naturally from the surrounding terrain and river flow.

### Q123 · What type of waterfall should become our primary reference?

[R25 · Waterfall](Phase-6.7.4.md) · Codex · Integration 6.7.8

- **A.** A wide, continuous curtain waterfall.
- **B.** A narrow, powerful plunge waterfall.
- **C.** A broken cascade over irregular rock.
- **D.** A multi-tier waterfall.
- **E.** A broad waterfall with several independently flowing channels.
- **F.** A hybrid of C, D and E with a dominant central plunge.

**Approved** **F.** This would provide visual variety, opportunities for realistic breakup and more interesting interactions with rock geometry.

### Q124 · Which geological features should we construct around the waterfall?

[R25 · Waterfall](Phase-6.7.4.md) · Codex · Integration 6.7.8

1. Upstream river channel.
2. Uneven geological lip.
3. Eroded ledges.
4. Undercut rock.
5. Fracture planes.
6. Protruding boulders.
7. Secondary cascades.
8. Submerged shelves.
9. Plunge-pool basin.
10. Underwater impact crater.
11. Trapped air cavities.
12. Recirculation regions.
13. Gravel deposits.
14. Fallen timber.
15. Wet rock walls.
16. Moss-covered surfaces.
17. Fern colonies.
18. Spray-dependent vegetation.
19. Sediment channels.
20. Downstream rapids.

**Approved** **All twenty.** The visible geometry and simulation collision boundaries should remain consistent.

### Q125 · How should the waterfall be examined cinematically?

[R25 · Waterfall](Phase-6.7.4.md) · Codex · Integration 6.7.8

I'd like to build eight controlled camera sequences.

- Wide establishing shot.
- Upstream approach.
- Water flowing over the lip.
- Side profile of the falling sheet.
- Behind-the-waterfall view.
- Impact-zone close-up.
- Underwater plunge-pool view.
- Continuous above-to-below-water transition.

**Approved** **All eight**, with normal-speed and slow-motion studies.

The actual fluid algorithms, turbulence, breakup and air-water interactions will receive their own detailed round.

### Q126 · How ecologically detailed should the forest floor become?

[R23 · Forest floor](Phase-6.7.4.md) · Codex · Integration 6.7.14

1. Exposed soil.
2. Fallen evergreen needles.
3. Broadleaf litter.
4. Decomposing leaves.
5. Bark fragments.
6. Fallen branches.
7. Decaying logs.
8. Exposed root networks.
9. Root compression of soil.
10. Moss colonies.
11. Lichen.
12. Mushrooms.
13. Ferns.
14. Seedlings.
15. Small wildflowers.
16. Gravel and stones.
17. Water puddles.
18. Dew.
19. Insects.
20. Spiderwebs.
21. Pollen.
22. Animal tracks.
23. Disturbed vegetation.
24. Organic sediment.

**Approved** **All twenty-four**, distributed according to habitat, moisture, sunlight and terrain.

### Q127 · Should we build a dedicated moss and ground-cover system?

[R23 · Forest floor](Phase-6.7.4.md) · Codex · Integration 6.7.14

- **A.** Texture-based moss.
- **B.** Normal and displacement-based moss.
- **C.** Instanced moss clusters.
- **D.** Individual procedural moss shoots.
- **E.** Fiber-based moss scattering.
- **F.** Moisture-responsive moss.
- **G.** Multiscale representations combining all six.

**Approved** **G.** Moss could make a particularly significant difference around the riverbanks, waterfall and forest floor.

### Q128 · Should trees have complete structural geometry above and below ground?

[R23 · Forest floor](Phase-6.7.4.md) · Codex · Integration 6.7.14

I'd like to investigate:

1. Trunk taper.
2. Bark displacement.
3. Branch hierarchy.
4. Branch junctions.
5. Dead branches.
6. Broken branches.
7. Individual twigs.
8. Needles.
9. Needle clusters.
10. Cones.
11. Species-specific growth patterns.
12. Root flare.
13. Exposed roots.
14. Underground root structures where relevant.
15. Root interaction with rocks.
16. Moss and lichen attachment.
17. Asymmetrical growth.
18. Wind damage.
19. Age variation.
20. Decomposition.

**Approved** **All twenty**, with full structural detail reserved for hero trees and simplified representations derived for background forests.

### Q129 · Should vegetation placement follow ecological relationships?

[R23 · Forest floor](Phase-6.7.4.md) · Codex · Integration 6.7.14

Examples include:

- Tree canopy controlling available sunlight.
- Soil moisture influencing fern density.
- Roots restricting neighboring plants.
- River spray supporting moss.
- Exposed slopes limiting vegetation.
- Decaying logs supporting mushrooms.
- Wind affecting tree growth.
- Flooding redistributing debris.
- Wildlife creating paths through vegetation.
- Seasonal changes influencing plant density.

**Approved** **Absolutely.** This is where a procedurally generated forest can begin to feel like a place with a natural history.

### Q130 · Should we replace the existing procedural trout with a professionally detailed anatomical model?

[R24 · Underwater trout](Phase-6.7.4.md) · Codex · Integration 6.7.12

- **A.** Improve the existing procedural geometry.
- **B.** Acquire a high-quality, clearly licensed trout model.
- **C.** Model an original trout in Blender using anatomical references.
- **D.** Combine scanned or acquired references with original modeling.
- **E.** Build a reusable procedural fish anatomy system.
- **F.** Investigate all five, prioritizing the highest-quality reusable approach.

**Approved** **F, prioritizing C and D with E as the long-term architecture.** I'd establish one convincing adult rainbow trout before extending the system to an entire school.

### Q131 · Which anatomical features should be represented geometrically?

[R24 · Underwater trout](Phase-6.7.4.md) · Codex · Integration 6.7.12

1. Skull and head shape.
2. Jaw articulation.
3. Mouth interior.
4. Gill covers.
5. Gill filaments where visible.
6. Eyes and corneas.
7. Iris and pupil.
8. Nostrils.
9. Lateral line.
10. Individual scales.
11. Scale overlap.
12. Dorsal fin.
13. Adipose fin.
14. Caudal fin.
15. Anal fin.
16. Pectoral fins.
17. Pelvic fins.
18. Individual fin rays.
19. Fin membranes.
20. Muscular deformation.
21. Spine curvature.
22. Skin folds.
23. Mucus surface.
24. Species-specific proportions.

**Approved** **All twenty-four**, with microscopic features represented through shading or displacement when they are too small to resolve geometrically.

### Q132 · What camera distances should the trout withstand?

[R24 · Underwater trout](Phase-6.7.4.md) · Codex · Integration 6.7.12

- **A.** Whole-school observation.
- **B.** Individual fish swimming past the camera.
- **C.** Full-body portrait.
- **D.** Head and gill close-up.
- **E.** Eye-level macro.
- **F.** Individual scale macro.
- **G.** All six, including continuous transitions.

**Approved** **G.** This should become our most demanding biological geometry and deformation test.

### Q133 · How detailed should the underwater habitat become?

[R24 · Underwater trout](Phase-6.7.4.md) · Codex · Integration 6.7.12

- Submerged boulders.
- Gravel beds.
- Fine sediment.
- Algae.
- Biofilm.
- Submerged moss.
- Aquatic plants.
- Fallen branches.
- Root systems.
- Suspended particles.
- Entrained air.
- Bubble clusters.
- Sediment clouds.
- Feeding insects.
- Small fish.
- Reflected underwater environments.
- Eroded riverbank cavities.
- Water-surface distortion.
- Caustic illumination.
- Hydrodynamic shelter behind rocks.

**Approved** **All twenty.** The trout should occupy a physically believable habitat that supports natural behavior.

### Q134 · Should we rebuild our lupine using species-specific botanical references?

[R22 · Lupine](Phase-6.7.4.md) · Codex · Integration 6.7.15

The current flower is procedurally constructed using simplified petal surfaces.

I'd like to establish:

1. Specific lupine species.
2. Accurate flower arrangement.
3. Individual floret anatomy.
4. Banner petals.
5. Wing petals.
6. Keel petals.
7. Calyx.
8. Stamens.
9. Pistil.
10. Pollen.
11. Buds.
12. Developing flowers.
13. Aging petals.
14. Seed pods.
15. Stem structure.
16. Leaf arrangement.
17. Leaf venation.
18. Fine hairs.
19. Natural asymmetry.
20. Species-specific color variation.

**Approved** **All twenty.** We should select the species after settling the geographical identity of River Valley.

### Q135 · How close should our macro camera be able to get?

[R22 · Lupine](Phase-6.7.4.md) · Codex · Integration 6.7.15

- **A.** Entire plant.
- **B.** Individual flower spike.
- **C.** Individual floret.
- **D.** Single petal.
- **E.** Dew droplet and its optical properties.
- **F.** Pollen grains and microscopic surface hairs.
- **G.** All six.

**Approved** **G.** I would love to demonstrate a continuous cinematic move from the surrounding meadow into a detailed droplet resting on a petal. We should explicitly validate whether the optics and physical scale are plausible for each segment.

### Q136 · Should we include physical imperfections in botanical geometry?

[R22 · Lupine](Phase-6.7.4.md) · Codex · Integration 6.7.15

1. Torn petal edges.
2. Insect damage.
3. Slight discoloration.
4. Asymmetrical growth.
5. Bent stems.
6. Missing florets.
7. Uneven petal curvature.
8. Surface wrinkles.
9. Dust.
10. Pollen deposits.
11. Tiny water tracks.
12. Dew accumulation.
13. Fungal marks where applicable.
14. Dehydrated edges.
15. Age-related deformation.
16. Contact deformation.

**Approved** **All sixteen**, distributed naturally. Excessively perfect plants are a major source of artificial-looking environments.

### Q137 · Should the flower macro study include a living interaction?

[R22 · Lupine](Phase-6.7.4.md) · Codex · Integration 6.7.15

- **A.** Dew accumulating and sliding.
- **B.** Gentle wind bending the flower.
- **C.** A butterfly landing.
- **D.** A bee collecting pollen.
- **E.** An insect disturbing a droplet.
- **F.** A droplet falling onto another leaf.
- **G.** All six as independent and combined studies.

**Approved** **G.** This could become one of the signature demonstrations of EB Engine 3.0.

### Q138 · How should we optimize geometry memory?

[R02 · Metal intersections](Phase-6.7.4.md) · Codex

I'd investigate the following eighteen techniques.

1. Indexed geometry.
2. Quantized positions.
3. Octahedral normal encoding.
4. Packed texture coordinates.
5. Mesh compression.
6. Meshlet clustering.
7. Instance transforms.
8. Geometry deduplication.
9. Procedural instancing.
10. Shared vertex pools.
11. GPU-driven generation.
12. Geometry streaming.
13. Predictive residency.
14. Hierarchical simplification.
15. Adaptive tessellation.
16. Compressed deformation data.
17. Geometry-specific memory budgets.
18. Selective unloading.

**Approved** **All eighteen.** The goal is to maximize visible geometric complexity while keeping the active working set manageable.

### Q139 · Should we develop camera-aware geometry preparation for the entire animation?

[R02 · Metal intersections](Phase-6.7.4.md) · Codex

Since we know every camera position before rendering, the engine could prepare:

- Required assets per frame.
- Highest projected resolution per asset.
- Visibility windows.
- Reflection visibility.
- Shadow-casting requirements.
- Future camera positions.
- Required displacement detail.
- Animation bounds.
- Simulation collision geometry.
- Asset loading schedules.
- Geometry transition timing.
- Acceleration structure updates.
- Memory residency.
- Predicted peak memory.
- Reuse between shots.
- Recovery checkpoints.

**Approved** **All sixteen.** This could allow us to work with very large source environments while maintaining predictable exports.

### Q140 · How should we handle geometric detail transitions?

[R02 · Metal intersections](Phase-6.7.4.md) · Codex

- **A.** Distance thresholds.
- **B.** Screen-space error.
- **C.** Geometric morphing.
- **D.** Temporal hysteresis.
- **E.** Dithered transitions where appropriate.
- **F.** Camera-path-wide optimization.
- **G.** Combined adaptive strategies.

**Approved** **G, prioritizing B, C, D and F.** Geometry should remain stable during camera movement, including reflections and shadows.

### Q141 · How far should we push ray-tracing acceleration structures?

[R02 · Metal intersections](Phase-6.7.4.md) · Codex

1. Static scene acceleration structures.
2. Instanced acceleration structures.
3. Two-level hierarchies.
4. Dynamic refitting.
5. Selective rebuilding.
6. Procedural primitive intersection.
7. Geometry compaction.
8. Separate shadow geometry.
9. Separate reflection geometry.
10. Simplified indirect-light geometry.
11. Camera-aware acceleration structures.
12. Motion-aware geometry bounds.
13. Per-habitat structures.
14. Shared geometry across instances.
15. Memory-aware rebuilding.
16. GPU traversal and build profiling.

**Approved** **All sixteen**, beginning with instancing, two-level structures, compaction and selective dynamic updates.

### Q142 · How much of the 15-minute production budget should eventually be allocated to additional geometry?

[R19 · Optimize and bound](Phase-6.7.4.md) · Codex

- **A.** 15 seconds.
- **B.** 30 seconds.
- **C.** 45 seconds.
- **D.** 60 seconds.
- **E.** 90 seconds.
- **F.** Adaptive allocation based on visual value and recovered rendering time.

**Approved** **F, initially targeting B–C.** That represents roughly 21–31 additional milliseconds per frame, including amortized preparation and acceleration structure costs.

### Q143 · Should we establish explicit geometry memory targets?

[R19 · Optimize and bound](Phase-6.7.4.md) · Codex

| Rendering workload | Initial research target |
|---|---:|
| Interactive preview | 0.5–1 GB |
| Production geometry | 1.5–3 GB |
| Production acceleration structures | 1–2 GB |
| Hero research | 3–6 GB combined |
| Reference geometry | Up to the available safe working set |

**Approved** **Yes**, with these allocations tested as part of the overall 6–8 GB working target. They're preliminary budgets and must coexist with textures, reconstruction, simulation and encoding.

### Q144 · Should every hero scene have a progressive development comparison?

[R28 · Showcase](Phase-6.7.4.md) · Codex

I'd like to show the following milestones.

1. Existing River Valley subject.
2. Base geometry replacement.
3. Scanned or improved geometry.
4. Physical material assignment.
5. Surface displacement.
6. Microgeometry.
7. Environmental detail.
8. Physical interactions.
9. Hybrid lighting.
10. Reference path tracing.
11. Denoised production rendering.
12. Final comparison against photography.

At every meaningful stage, record:

- Source triangle count.
- Resident triangle count.
- Visible geometry.
- Geometry memory.
- Texture memory.
- Acceleration structure memory.
- Preparation time.
- GPU rendering time.
- Full export impact.
- Temporal stability.
- Visual improvement.

**Approved** **All twelve stages for each hero scene.** This is how we should demonstrate that individual engineering changes translate into visible realism.

### Q145 · Should we build the five hero scenes as an interconnected environment?

[R28 · Showcase](Phase-6.7.4.md) · Codex

Imagine the following one-minute cinematic sequence.

| Time | Camera movement |
|---|---|
| 0–10s | Descend through the mountain forest |
| 10–20s | Approach a dew-covered lupine |
| 20–30s | Follow a stream past wet granite |
| 30–40s | Approach the waterfall and its impact pool |
| 40–50s | Descend underwater alongside a trout |
| 50–60s | Follow the trout toward sunlight beneath the river surface |

- **A.** Five independent laboratory scenes.
- **B.** Five independent scenes sharing common assets.
- **C.** Five connected habitats within River Valley.
- **D.** A cinematic continuous journey through the five environments.
- **E.** All four, with independent benchmarks and an integrated showcase.

**Approved** **E.** This could become the flagship demonstration of EB Engine 3.0 while preserving our established benchmark film.

## Round 6

### Q146 · How ambitious should EB Engine's water system become?

[R25 · Waterfall](Phase-6.7.4.md) · Codex · Integration 6.7.7

- **A.** River Valley-specific water
- **B.** Reusable rivers and waterfalls
- **C.** General-purpose cinematic water
- **D.** Specialized natural-environment fluid engine
- **E.** Research platform for physically based fluid simulation
- **F.** Eventually competitive with dedicated offline fluid tools

**Approved** **I recommend C–F**, prioritizing D for production and E for research.

### Q147 · Should we bring Ocean's underlying simulation architecture into native Metal?

[R25 · Waterfall](Phase-6.7.4.md) · Codex · Integration 6.7.7

This would involve translating its algorithms, validating equivalent behavior and redesigning its memory management.

**Approved** **Yes.** Preserve Ocean independently and use its implementation as a reference and validation source.

### Q148 · Which simulation approaches should we investigate?

[R25 · Waterfall](Phase-6.7.4.md) · Codex · Integration 6.7.7

| | Technique | Primary application |
|---|---|---|
| A | Shallow-water equations | Rivers and flooding |
| B | FLIP | Waterfalls and splashes |
| C | APIC | Rotational motion and vortices |
| D | PIC | Stable fluid transport |
| E | SPH | Free-moving fluid particles |
| F | Position-based fluids | Interactive previews |
| G | Eulerian grids | Pressure and volumes |
| H | Level sets | Liquid surface reconstruction |
| I | Volume of Fluid | Interface conservation |
| J | Spectral waves | Lakes and oceans |
| K | Lattice Boltzmann | Experimental flow studies |
| L | Adaptive mesh refinement | Local detail |
| M | Narrow-band FLIP | Efficient surface simulation |
| N | Vortex particles | Turbulence |
| O | Thin-sheet simulation | Water films and cascades |
| P | Hybrid particle-grid methods | Production integration |

**Approved** **All sixteen**, prioritizing A, B, C, H, L, M, O and P. Benchmark alternatives before committing to a production solver.

### Q149 · Should we simulate different physical scales simultaneously?

[R25 · Waterfall](Phase-6.7.4.md) · Codex · Integration 6.7.7

My proposed architecture:

```text
Watershed and terrain
        ↓
Regional river simulation
        ↓
Localized 3D fluid simulation
        ↓
Thin sheets and fragmentation
        ↓
Droplets, bubbles and spray
        ↓
Microgeometry and optical transport
```

**Approved** **Yes.** Exchange water, momentum and relevant secondary effects between each scale.

### Q150 · How far should we push particle counts?

[R25 · Waterfall](Phase-6.7.4.md) · Codex · Integration 6.7.7

| Experiment | Active particles |
|---|---:|
| A | 100,000 |
| B | 250,000 |
| C | 500,000 |
| D | 1 million |
| E | 2 million |
| F | 5 million |
| G | 10 million |
| H | 20 million |
| I | 50 million or more |

**Approved** **Test A–I progressively**, starting around Ocean's existing capacity. Investigate millions of active particles for production and larger populations through sparse, tiled and offline research methods.

For perspective, 50 million particles at 32 bytes each require 1.6 GB for a single particle buffer. Multiple buffers and pressure grids would increase that substantially.

### Q151 · How fine should physical simulation become?

[R25 · Waterfall](Phase-6.7.4.md) · Codex · Integration 6.7.7

- 25 cm
- 12.5 cm
- 10 cm
- 5 cm
- 2.5 cm
- 1 cm
- 5 mm
- 2 mm
- 1 mm
- Submillimeter

**Approved** **Investigate all ten scales.** Use centimeter-scale localized simulations for hero areas, with millimeter and smaller detail reserved for tightly bounded studies, secondary particles and surface models.

### Q152 · Should simulation resolution adapt dynamically?

[R25 · Waterfall](Phase-6.7.4.md) · Codex · Integration 6.7.7

Potential inputs include camera distance, projected pixel size, velocity, curvature, turbulence, pressure gradients, collisions, visible foam, refraction, shadow contribution and upcoming camera movement.

**Approved** **Yes.** Use whole-shot analysis so high-detail regions can develop before they enter the frame.

### Q153 · How aggressively should we investigate simulation frequency?

[R25 · Waterfall](Phase-6.7.4.md) · Codex · Integration 6.7.7

Test 24, 48, 60, 96, 120, 192, 240, 480 and 960 Hz, alongside adaptive substeps.

**Approved** **All nine**, with stability-driven stepping and higher frequencies reserved for fast impacts and small-scale events.

### Q154 · Should the simulation conserve physical quantities across all regions?

[R25 · Waterfall](Phase-6.7.4.md) · Codex · Integration 6.7.7

Track mass, momentum, energy changes, pressure divergence, boundary exchange, foam transport and secondary-particle conversion.

**Approved** **Absolutely.** Provide visible diagnostics for artificial water creation, disappearance, leakage and instability.

### Q155 · Should water become an independently reusable engine module?

[R25 · Waterfall](Phase-6.7.4.md) · Codex · Integration 6.7.7

Potential architecture:

```text
EBWater
├── Hydrology
├── TerrainCoupling
├── ShallowWater
├── Fluid3D
├── SurfaceReconstruction
├── Whitewater
├── Sediment
├── Wetness
├── Interaction
├── OpticalTransport
├── SimulationCache
└── Diagnostics
```

**Approved** **Yes.** Support future environments, the editor, standalone experiments and renderer-independent testing.

### Q156 · What visual standard should we pursue?

[R25 · Waterfall](Phase-6.7.4.md) · Codex · Integration 6.7.8

- **A.** Improved procedural waterfall
- **B.** High-end real-time waterfall
- **C.** Cinematic physically driven waterfall
- **D.** Offline VFX-quality waterfall
- **E.** Documentary footage realism
- **F.** Close-up footage that remains convincing in slow motion

**Approved** **C–F**, with E as the ultimate visual target.

### Q157 · Should upstream water physically determine the waterfall?

[R25 · Waterfall](Phase-6.7.4.md) · Codex · Integration 6.7.8

Simulate the approach, changing depth, acceleration, lip separation, falling water and downstream recovery as connected events.

**Approved** **Yes.** Replace prescribed launch conditions progressively with conditions measured from the upstream simulation.

### Q158 · Which waterfall behaviors should we reproduce?

[R25 · Waterfall](Phase-6.7.4.md) · Codex · Integration 6.7.8

1. Acceleration approaching the lip
2. Uneven flow distribution
3. Water clinging to rock
4. Separation from overhangs
5. Transparent water curtains
6. Progressive sheet thinning
7. Holes opening in sheets
8. Filament formation
9. Droplet fragmentation
10. Air resistance
11. Wind deflection
12. Secondary rock impacts
13. Ricocheting spray
14. Multiple intersecting falls
15. Reattachment to rock
16. Thin trickles
17. Pulsating discharge
18. Multiple cascade levels
19. Water moving behind the main curtain
20. Impact-driven turbulence
21. Air entrainment
22. Plunge-pool circulation
23. Downstream foam transport
24. Persistent wet rock

**Approved** **All 24.** Prioritize the physical relationship between the lip, falling sheets and plunge pool.

### Q159 · Should we compare multiple waterfall representations?

[R25 · Waterfall](Phase-6.7.4.md) · Codex · Integration 6.7.8

- **A.** Existing ballistic strips
- **B.** Connected deformable sheets
- **C.** Particle-derived meshes
- **D.** FLIP-generated surfaces
- **E.** APIC-generated surfaces
- **F.** Implicit liquid surfaces
- **G.** Sparse volumetric rendering
- **H.** Hybrid sheets, particles, meshes and volumes

**Approved** **All eight**, using A as our control and H as the leading production candidate.

### Q160 · Should water sheets have actual thickness?

[R25 · Waterfall](Phase-6.7.4.md) · Codex · Integration 6.7.8

This would affect transparency, refraction, absorption, shadows, breakup and the appearance of overlapping sheets.

**Approved** **Yes.** Test explicit thickness, derived optical thickness and closed geometry for hero shots.

### Q161 · Should surface tension and adhesion affect visible water behavior?

[R25 · Waterfall](Phase-6.7.4.md) · Codex · Integration 6.7.8

Study droplets collecting beneath ledges, water following rock contours, rivulets, capillary effects, breakup and surface contact angles.

**Approved** **Yes.** Focus expensive calculations on close-up water and wet surfaces.

### Q162 · Should the plunge pool receive its own aggressive 3D simulation?

[R25 · Waterfall](Phase-6.7.4.md) · Codex · Integration 6.7.8

Include:

- Submerged impact jets
- Downward momentum
- Entrained air
- Turbulent mixing
- Recirculation
- Rising bubble columns
- Hydraulic jumps
- Pressure-driven surface displacement
- Returning currents
- Submerged rock collisions
- Sediment disturbance
- Foam accumulation

**Approved** **All twelve.** The plunge pool should become one of our primary fluid benchmarks.

### Q163 · Should we simulate different waterfall conditions?

[R25 · Waterfall](Phase-6.7.4.md) · Codex · Integration 6.7.8

- Low summer flow
- Normal late-spring flow
- Snowmelt
- Heavy rainfall
- Flash flooding
- Strong crosswind
- Multiple competing channels
- Partial obstruction
- Falling debris
- Seasonal drying

**Approved** **All ten**, with normal flow, snowmelt and heavy rainfall developed first.

### Q164 · Should we make an extreme waterfall stress-test sequence?

[R25 · Waterfall](Phase-6.7.4.md) · Codex · Integration 6.7.8

A continuous camera movement beginning upstream, approaching the lip, descending beside the waterfall, passing behind it, entering the plunge pool and emerging downstream.

**Approved** **Absolutely.** This would become our most demanding combined geometry, fluid, optical and temporal reconstruction test.

### Q165 · Should whitewater have a complete physical lifecycle?

[R11 · Participating media](Phase-6.7.4.md) · Codex · Integration 6.7.8

```text
Turbulent impact
      ↓
Air entrainment
      ↓
Submerged bubbles
      ↓
Rising bubbles
      ↓
Surface foam
      ↓
Clustering and drainage
      ↓
Breakup and dissipation
```

Spray would follow its own connected lifecycle through airborne motion, evaporation and re-entry.

**Approved** **Yes.** Expand Ocean's existing whitewater lifecycle into a shared system.

### Q166 · Which water and air populations should we distinguish?

[R11 · Participating media](Phase-6.7.4.md) · Codex · Integration 6.7.8

1. Continuous liquid
2. Thin films
3. Water sheets
4. Filaments
5. Large droplets
6. Fine droplets
7. Ballistic spray
8. Windborne spray
9. Mist
10. Suspended aerosols
11. Large submerged bubbles
12. Small submerged bubbles
13. Microbubbles
14. Entrained air pockets
15. Surface foam
16. Dense froth
17. Drifting foam clusters
18. Residual wetness

**Approved** **All eighteen**, with different simulation and rendering costs depending on their visibility.

### Q167 · Should foam be generated from measurable fluid behavior?

[R11 · Participating media](Phase-6.7.4.md) · Codex · Integration 6.7.8

Use curvature, turbulence, acceleration, wave breaking, pressure changes, velocity gradients, impacts, trapped air and bubble emergence.

**Approved** **Yes.** Calibrate against real river footage and the Ocean project.

### Q168 · How detailed should foam become?

[R11 · Participating media](Phase-6.7.4.md) · Codex · Integration 6.7.8

Investigate actual bubble geometry, packed cellular structures, merging, bursting, drainage, changing bubble size, thinning films, iridescence, transmitted light, self-shadowing, shoreline residue and aging.

**Approved** **All twelve.** Reserve explicit individual bubbles for shots where they occupy enough pixels to matter.

### Q169 · Should we physically model the air surrounding the waterfall?

[R11 · Participating media](Phase-6.7.4.md) · Codex · Integration 6.7.8

- **A.** Shared wind field
- **B.** Localized aerodynamic drag
- **C.** Waterfall-induced airflow
- **D.** Turbulent air vortices
- **E.** Coupled air and liquid simulation
- **F.** Full localized multiphase research

**Approved** **A–F**, prioritizing A–D for production and exploring E–F in controlled studies.

### Q170 · Should mist participate in the lighting simulation?

[R11 · Participating media](Phase-6.7.4.md) · Codex · Integration 6.7.8

Include volumetric shadows, forward scattering, backlighting, multiple scattering approximations, sunlight shafts, density variation, wind transport and rainbow formation.

**Approved** **All eight.** Investigate wavelength-dependent rainbow rendering under physically appropriate lighting conditions.

### Q171 · Should spray physically affect everything nearby?

[R11 · Participating media](Phase-6.7.4.md) · Codex · Integration 6.7.8

Rocks, moss, soil, bark, leaves, flowers, insects, trout, feathers, fur, airborne moisture and the camera lens.

**Approved** **Yes.** Feed the persistent wetness system approved in Round 3.

### Q172 · How far should underwater rendering go?

[R12 · Water transport](Phase-6.7.4.md) · Codex · Integration 6.7.9

- **A.** Improved underwater shader
- **B.** Physically calibrated water medium
- **C.** Dynamic volumetric underwater lighting
- **D.** Hybrid path-traced underwater environment
- **E.** Full path-traced underwater reference
- **F.** Documentary-quality underwater macro photography

**Approved** **B–F**, targeting D for production and E–F for reference and hero studies.

### Q173 · Which optical phenomena should we investigate?

[R12 · Water transport](Phase-6.7.4.md) · Codex · Integration 6.7.9

1. Fresnel reflection
2. Physically displaced refraction
3. Multiple internal reflections
4. Total internal reflection
5. Snell's window
6. Wavelength-dependent absorption
7. Single scattering
8. Multiple scattering
9. Anisotropic scattering
10. Volumetric shadows
11. Refracted sunlight
12. Dynamic caustics
13. Underwater light shafts
14. Surface-wave distortion
15. Bubble scattering
16. Suspended sediment
17. Organic matter
18. Depth-dependent contrast
19. Light passing through fins
20. Reflections of submerged wildlife
21. Reflections of above-water vegetation
22. Underwater diffuse bounce
23. Polarization experiments
24. Spectral dispersion experiments

**Approved** **All 24**, with physically calibrated RGB transport first and spectral research alongside it.

### Q174 · Should water composition determine its appearance?

[R12 · Water transport](Phase-6.7.4.md) · Codex · Integration 6.7.9

Develop physical profiles for:

- Clear mountain streams
- Turquoise glacial rivers
- Emerald forest pools
- Deep blue lakes
- Sediment-rich rivers
- Tannin-stained water
- Algae-rich water
- Rain-disturbed water
- Aerated whitewater
- Coastal seawater
- Open ocean
- Shallow sunlit pools

**Approved** **All twelve.** Share absorption, scattering, particle concentration and visibility parameters across renderers.

### Q175 · How aggressively should we pursue physically accurate caustics?

[R12 · Water transport](Phase-6.7.4.md) · Codex · Integration 6.7.9

| Technique | Intended role |
|---|---|
| Procedural caustics | Existing control |
| Surface-normal projection | Fast production |
| Refracted light grids | Production candidate |
| Forward-traced sunlight | Production candidate |
| Photon mapping | Hero and reference |
| Progressive photon mapping | Reference |
| Bidirectional path tracing | Research |
| Manifold sampling | Research |
| Temporal photon reuse | Optimization |
| Adaptive photon allocation | Optimization |
| Volumetric photon transport | Underwater shafts |
| Spectral caustics | Extreme reference |

**Approved** **All twelve.** Prioritize forward-traced sunlight with actual displaced water geometry and compare it against converged references.

### Q176 · Should we explicitly test difficult light paths?

[R12 · Water transport](Phase-6.7.4.md) · Codex · Integration 6.7.9

- Sun → water → riverbed → camera
- Sun → water → trout → camera
- Sun → water → suspended particles → camera
- Sun → waterfall → rock → camera
- Sun → bubble → water → camera
- Sun → water → wet rock → water → camera
- Sun → submerged object → surface reflection → camera
- Sun → droplet → camera

**Approved** **All eight**, with isolated validation scenes before full integration.

### Q177 · Should underwater light shafts respond directly to the simulation?

[R12 · Water transport](Phase-6.7.4.md) · Codex · Integration 6.7.9

They would move with surface waves, water composition, shadows, fish, bubbles, vegetation, depth and waterfall turbulence.

**Approved** **Absolutely.** Replace the current procedural shaft behavior progressively and compare the results against the existing version.

### Q178 · Should underwater visibility vary spatially?

[R12 · Water transport](Phase-6.7.4.md) · Codex · Integration 6.7.9

For example, the water upstream could be exceptionally clear, while the plunge pool contains dense bubbles and the downstream river carries disturbed sediment.

**Approved** **Yes.** Use spatially varying underwater media with efficient representations for production.

### Q179 · Should we build a physically responsive underwater ecosystem?

[R12 · Water transport](Phase-6.7.4.md) · Codex · Integration 6.7.9

Include gravel, sand, submerged stones, algae, biofilm, aquatic plants, decaying leaves, branches, roots, suspended particles, insects, bubbles, sediment clouds, fish wakes, organic debris and changing sunlight.

**Approved** **All sixteen**, connected to the geometry and habitat system approved in Round 5.

### Q180 · How deeply should wildlife couple with water?

[R24 · Underwater trout](Phase-6.7.4.md) · Codex · Integration 6.7.17

- **A.** Visual ripples
- **B.** Geometric displacement
- **C.** Velocity-driven water response
- **D.** Localized two-way fluid interaction
- **E.** Hydrodynamic forces affecting movement
- **F.** Research-grade fluid–structure interaction

**Approved** **A–F**, targeting D and selective E for production.

### Q181 · Should trout generate physically meaningful wakes?

[R24 · Underwater trout](Phase-6.7.4.md) · Codex · Integration 6.7.17

Study tail-driven propulsion, alternating vortices, fin displacement, body pressure, acceleration, braking, turning, schooling wakes, obstacle avoidance, surface disturbance, bubble transport and sediment response.

**Approved** **All twelve.** Include individual trout and school-level interaction.

### Q182 · Should the eagle's catch become a full multiphysics benchmark?

[R24 · Underwater trout](Phase-6.7.4.md) · Codex · Integration 6.7.17

1. Eagle approach
2. Moving shadow
3. Fish detection
4. Evasive movement
5. Talon entry
6. Surface penetration
7. Crown splash
8. Air entrainment
9. Underwater displacement
10. Fish contact
11. Water drag
12. Fish extraction
13. Trailing water sheets
14. Droplets shedding
15. Feather wetness
16. Expanding wakes
17. Nearby wildlife response
18. Sunlight and reflection changes

**Approved** **All eighteen.** This could eventually become our flagship demonstration of multiple engine systems working together.

### Q183 · Should water interact with smaller natural events?

[R24 · Underwater trout](Phase-6.7.4.md) · Codex · Integration 6.7.17

Study falling leaves, drifting branches, raindrops, insects touching water, dew falling from flowers, pebbles, deer crossing, bird landings, shoreline waves, bending reeds, floating pollen and dripping moss.

**Approved** **All twelve**, using localized simulation where appropriate.

### Q184 · Should we explore moving sediment and erosion?

[R24 · Underwater trout](Phase-6.7.4.md) · Codex · Integration 6.7.17

- **A.** Suspended particles
- **B.** Mud and sediment clouds
- **C.** Sand transport
- **D.** Gravel movement
- **E.** Local deposition
- **F.** Riverbed erosion
- **G.** Long-term terrain evolution

**Approved** **All seven**, prioritizing A–C for animation and E–G for reusable environment preparation.

### Q185 · Should the camera physically cross the simulated water surface?

[R03 · Camera rays](Phase-6.7.4.md) · Codex · Integration 6.7.9

Include simultaneous above-water and underwater views, moving waterlines, refraction, housing geometry, meniscus effects, trapped bubbles, lens wetness, exposure transitions, depth of field and emerging droplets.

**Approved** **Yes.** Make this a permanent renderer qualification test.

### Q186 · Should we support multiple underwater camera models?

[R03 · Camera rays](Phase-6.7.4.md) · Codex · Integration 6.7.9

- Bare virtual camera
- Flat underwater housing
- Dome-port housing
- Split-level photography
- Underwater macro lens
- High-speed underwater camera
- Surface-skimming camera
- Immersive camera passing through spray

**Approved** **All eight**, with controllable optical behavior and a physically clean diagnostic mode.

### Q187 · Should lens droplets have their own simulation?

[R03 · Camera rays](Phase-6.7.4.md) · Codex · Integration 6.7.9

Investigate adhesion, contact angles, merging, sliding, wind, gravity, evaporation, refraction, highlights, focus and shedding.

**Approved** **Yes.** Make it independently controllable so the director can choose the desired degree of immersion.

### Q188 · Should we develop slow-motion water studies?

[R03 · Camera rays](Phase-6.7.4.md) · Codex · Integration 6.7.9

Test equivalent capture rates of 48, 60, 120, 240, 480 and 960 FPS.

**Approved** **All six.** Use actual simulation states at appropriate temporal resolution, with separate research costs for demanding high-speed studies.

### Q189 · Which optimization strategies should we benchmark?

[R19 · Optimize and bound](Phase-6.7.4.md) · Codex

1. Native Metal compute
2. Sparse grids
3. Adaptive refinement
4. Narrow-band simulation
5. Particle compaction
6. Spatial hashing
7. Morton-order sorting
8. GPU prefix sums
9. Indirect dispatch
10. Mixed precision
11. Compressed particle attributes
12. Pressure-solver warm starts
13. Multigrid pressure solving
14. Conjugate-gradient methods
15. Camera-aware simulation
16. Whole-shot preparation
17. Asynchronous simulation and rendering
18. Selective simulation caching
19. Surface reconstruction by distance
20. Shared memory buffers
21. Temporal surface reuse
22. GPU-driven secondary particles
23. Predictive simulation regions
24. Adaptive optical sampling

**Approved** **All 24.** Profile each individually and in combination.

### Q190 · How much unified memory should we initially allocate to water?

[R19 · Optimize and bound](Phase-6.7.4.md) · Codex

| Profile | Proposed water allocation |
|---|---:|
| Interactive | 128–256 MB |
| Preview | 256–512 MB |
| Production | 512 MB–1 GB |
| Cinematic | 1–2 GB |
| Ultra | 2–3 GB |
| Reference | Up to 4 GB when safe |

**Approved** **Approve these as experimental limits**, subordinate to our shared memory budget and actual system pressure.

### Q191 · Should we investigate multiple simulation preparation budgets?

[R19 · Optimize and bound](Phase-6.7.4.md) · Codex

| Experiment | Preparation time |
|---|---:|
| A | 5 seconds |
| B | 10 seconds |
| C | 15 seconds |
| D | 30 seconds |
| E | 60 seconds |
| F | 120 seconds |
| G | 5 minutes |
| H | 15 minutes |
| I | 30 minutes |
| J | Unlimited reference |

**Approved** **All ten.** Start production at C and test how much more detail we can obtain through optimization and redistribution.

Every required preparation step counts toward our cold 15-minute export.

### Q192 · Should simulation caches be reusable across different renders?

[R19 · Optimize and bound](Phase-6.7.4.md) · Codex

Allow the same simulation to support changes to lighting, cameras, materials, exposure, ray counts and renderer selection where physically valid.

**Approved** **Absolutely.** Include deterministic checkpoints, dependency tracking, invalidation, compression and separate reporting of cold versus cached exports.

### Q193 · Should we develop a more expensive simulation-first workflow alongside production?

[R19 · Optimize and bound](Phase-6.7.4.md) · Codex

For example, invest 30–60 minutes creating an exceptionally detailed reusable waterfall simulation, then render multiple camera angles from it.

**Approved** **Yes.** Offer this as an additional cinematic workflow while retaining the independently qualified 15-minute cold export.

### Q194 · Should we expand our existing sixteen water tests to 32?

[R25 · Waterfall](Phase-6.7.4.md) · Codex

| Group | Tests |
|---|---|
| Fundamental flow | Still water, dam break, inflow, drainage |
| Terrain | Boulder collision, shallow rapids, ledge spill, intersecting currents |
| Waterfall | Lip separation, sheet breakup, secondary impact, plunge pool |
| Whitewater | Entrained air, bubble rise, foam aging, spray re-entry |
| Wildlife | Swimming trout, schooling wakes, talon entry, fish extraction |
| Optics | Refraction, total internal reflection, caustics, volumetric shafts |
| Environment | Sediment disturbance, floating leaves, wet rock, bending plants |
| Camera | Waterline crossing, underwater macro, lens droplets, continuous waterfall descent |

**Approved** **All 32.**

### Q195 · Should we establish quantitative physical acceptance criteria?

[R25 · Waterfall](Phase-6.7.4.md) · Codex

Measure:

- Water-volume error
- Momentum transfer
- Pressure divergence
- Numerical stability
- Boundary leakage
- Particle loss
- Surface continuity
- Impact position
- Falling-water trajectory
- Bubble rise behavior
- Foam lifetime
- Wake propagation
- Refraction accuracy
- Optical energy conservation
- Caustic agreement
- Temporal stability

**Approved** **All sixteen.** Establish tolerances through analytical tests, convergence studies and measured references.

### Q196 · Should each water milestone include a visual comparison ladder?

[R25 · Waterfall](Phase-6.7.4.md) · Codex

| Stage | Render |
|---|---|
| 1 | Current 6.7.3 |
| 2 | Stabilized 6.7.3.1 |
| 3 | Improved terrain |
| 4 | Improved shallow-water simulation |
| 5 | Local 3D simulation |
| 6 | Surface reconstruction |
| 7 | Sheet breakup and droplets |
| 8 | Foam and bubbles |
| 9 | Mist and spray |
| 10 | Physical optical transport |
| 11 | Path-traced lighting |
| 12 | Denoised production |
| 13 | Maximum-quality reference |
| 14 | Real-world footage reference |

**Approved** **All fourteen**, with matched cameras, synchronized motion, close-up crops, slow motion and performance measurements.

### Q197 · Should we establish dedicated water hero sequences?

[R25 · Waterfall](Phase-6.7.4.md) · Codex

| Sequence | Purpose |
|---|---|
| Wet granite | Thin films, rivulets and droplets |
| Mountain stream | Clear water and riverbed refraction |
| Boulder rapids | Turbulence and foam |
| Waterfall lip | Sheet separation |
| Waterfall descent | Fragmentation and spray |
| Behind the falls | Transmission and mist |
| Plunge pool | Entrained air |
| Underwater trout | Biological materials and light transport |
| Surface crossing | Immersive optics |
| Eagle catch | Multiphysics interaction |
| Lupine dew | Extreme macro water |
| Forest rainfall | Environmental coupling |

**Approved** **All twelve.** Develop them as reusable studies within our five approved hero environments and related wildlife sequences.

### Q198 · Should we explicitly reject expensive improvements that produce little visible difference?

[R25 · Waterfall](Phase-6.7.4.md) · Codex

I want to address your earlier observation that some phases have produced relatively subtle visual improvements.

For every major experiment, measure:

- Full-frame visual improvement
- Close-up improvement
- Improvement during motion
- Physical accuracy
- Additional rendering time
- Additional memory
- Additional storage
- Reusability
- Remaining artifacts
- Comparison against real footage

**Approved** **Yes.** Retain technically valuable research, but require meaningful visual or performance evidence before promoting it into production.

## Round 7

### Q199 · How ambitious should our ecosystem become?

[R01 · Scene ingestion](Phase-6.7.4.md) · Codex · Integration 6.7.10

- **A.** Individually animated environmental assets
- **B.** Procedurally populated environments
- **C.** Physically responsive natural environments
- **D.** Autonomous wildlife and vegetation systems
- **E.** Persistent ecological simulation
- **F.** Research platform for cinematic natural environments

**Approved** **I recommend C–F**, prioritizing C and D for production.

### Q200 · Should every living subject share a common architecture?

[R01 · Scene ingestion](Phase-6.7.4.md) · Codex · Integration 6.7.10

```text
Species definition
        ↓
Individual genetics and variation
        ↓
Anatomy and morphology
        ↓
Skeleton and deformation
        ↓
Physical materials
        ↓
Perception and behavior
        ↓
Environmental interaction
        ↓
Adaptive rendering
```

**Approved** **Yes.** Build reusable foundations with specialized systems for birds, fish, mammals, insects and plants.

### Q201 · Should individual organisms possess persistent identities?

[R01 · Scene ingestion](Phase-6.7.4.md) · Codex · Integration 6.7.10

Including age, size, proportions, markings, coloration, condition, temperament, movement characteristics and environmental history.

**Approved** **Absolutely.** The same trout should remain identifiable when the camera encounters it again.

### Q202 · Which environmental conditions should be shared?

[R01 · Scene ingestion](Phase-6.7.4.md) · Codex · Integration 6.7.10

1. Sunlight
2. Temperature
3. Humidity
4. Wind
5. Turbulence
6. Atmospheric pressure
7. Rainfall
8. Soil moisture
9. Soil composition
10. Elevation
11. Terrain orientation
12. Water depth
13. Current velocity
14. Water temperature
15. Water clarity
16. Nutrient availability
17. Vegetation density
18. Predator presence
19. Nearby movement
20. Seasonal state

**Approved** **All twenty.** Increase simulation detail according to the needs of each subject.

### Q203 · Should the ecosystem remain deterministic and directable?

[R01 · Scene ingestion](Phase-6.7.4.md) · Codex · Integration 6.7.10

Allow autonomous movement alongside authored paths, targeted actions, locked outcomes, adjustable timing, repeatable randomness and complete simulation replay.

**Approved** **Yes.** A director should be able to reproduce an exact moment while changing cameras and lighting.

### Q204 · Should wildlife and vegetation support independent research scenes outside River Valley?

[R01 · Scene ingestion](Phase-6.7.4.md) · Codex · Integration 6.7.10



**Approved** **Absolutely.** Every major subject should have its own development environment, turntable, movement tests, lighting studies and performance benchmarks.

### Q205 · Which wildlife species should we develop?

[R15 · Animation and shutter](Phase-6.7.4.md) · Codex · Integration 6.7.10

| Priority | Species |
|---|---|
| A | Bald eagle |
| B | Rainbow trout |
| C | Butterfly |
| D | Dragonfly |
| E | Bumblebee |
| F | Schooling freshwater fish |
| G | Great blue heron |
| H | Canada goose |
| I | Deer |
| J | Elk |
| K | River otter |
| L | Black bear |
| M | Small forest birds |
| N | Frogs |
| O | Aquatic insects |
| P | Small forest mammals |
| Q | Spiders |
| R | Freshwater invertebrates |

**Approved** **All eighteen on the roadmap**, prioritizing A–F and selecting species appropriate to our eventual geography.

### Q206 · How should we acquire wildlife models?

[R15 · Animation and shutter](Phase-6.7.4.md) · Codex · Integration 6.7.10

- **A.** Free, openly licensed production assets
- **B.** Scientific and museum resources with compatible licenses
- **C.** Photogrammetry
- **D.** Anatomical reference reconstruction
- **E.** Original Blender sculpting
- **F.** Procedural anatomy generation
- **G.** Hybrid scanned and authored models
- **H.** Selectively purchased professional assets

**Approved** **A–G first**, retaining H for exceptional gaps after discussing cost with you.

### Q207 · Should we establish a full anatomical reference pipeline?

[R15 · Animation and shutter](Phase-6.7.4.md) · Codex · Integration 6.7.10

For each hero species:

1. Front, side and dorsal references
2. Skeletal proportions
3. Joint locations
4. Joint limits
5. Major muscle groups
6. Body mass distribution
7. Skin thickness
8. Surface anatomy
9. Eye anatomy
10. Mouth and jaw anatomy
11. Respiratory movement
12. Age variation
13. Sex variation where applicable
14. Seasonal variation
15. Locomotion references
16. High-speed movement references
17. Typical poses
18. Environmental behavior

**Approved** **All eighteen**, with source provenance and documented artistic approximations.

### Q208 · How detailed should anatomical reconstruction become?

[R15 · Animation and shutter](Phase-6.7.4.md) · Codex · Integration 6.7.10

- **A.** Accurate external silhouette
- **B.** Anatomically accurate skeleton
- **C.** Joint-constrained articulation
- **D.** Muscle-driven surface deformation
- **E.** Tendons and connective tissue
- **F.** Skin sliding
- **G.** Soft-body simulation
- **H.** Research-grade biomechanical simulation

**Approved** **A–H**, targeting A–D broadly, E–G for selected hero anatomy and H for research.

### Q209 · Should we compare deformation technologies?

[R15 · Animation and shutter](Phase-6.7.4.md) · Codex · Integration 6.7.10

- Linear blend skinning
- Dual-quaternion skinning
- Corrective blend shapes
- Pose-space deformation
- Procedural muscles
- Volumetric cages
- Position-based dynamics
- Extended position-based dynamics
- Mass-spring deformation
- Finite-element experiments
- Learned deformation approximations
- Precomputed deformation libraries

**Approved** **All twelve**, measuring deformation quality, temporal stability and M1 Pro cost.

### Q210 · Should every hero animal withstand an extreme macro camera?

[R15 · Animation and shutter](Phase-6.7.4.md) · Codex · Integration 6.7.10

I would like to establish inspection distances ranging from landscape framing down to individual eyes, feathers, scales and hairs.

**Approved** **Yes.** Build adaptive representations that expose additional anatomy as the camera approaches.

### Q211 · Should we implement a dedicated biological eye renderer?

[R15 · Animation and shutter](Phase-6.7.4.md) · Codex · Integration 6.7.10

Include:

- Corneal geometry
- Refraction
- Iris depth
- Pupil response
- Species-specific pupil shape
- Tear film
- Corneal reflections
- Environmental reflections
- Eyelid contact
- Nictitating membranes where appropriate
- Subtle eye movements
- Gaze targeting
- Moisture accumulation
- Subsurface tissue
- Underwater optics
- Shadowing from surrounding anatomy

**Approved** **All sixteen.** Eyes should receive disproportionately high attention because they strongly affect perceived realism.

### Q212 · What should our bald eagle quality target be?

[R15 · Animation and shutter](Phase-6.7.4.md) · Codex · Integration 6.7.11

- **A.** Improved procedural bird
- **B.** Production-quality animated asset
- **C.** High-end cinematic wildlife
- **D.** Documentary realism during flight
- **E.** Convincing close-up portrait
- **F.** Slow-motion wildlife photography

**Approved** **C–F**, with D as the production objective.

### Q213 · Which eagle anatomy should we explicitly model?

[R15 · Animation and shutter](Phase-6.7.4.md) · Codex · Integration 6.7.11

1. Skull
2. Beak
3. Cere
4. Nostrils
5. Tongue
6. Eyes
7. Eyelids
8. Nictitating membranes
9. Articulated neck
10. Shoulder girdle
11. Breast muscles
12. Humerus
13. Radius and ulna
14. Wrist
15. Wing digits
16. Flight-feather attachment
17. Tail articulation
18. Pelvis
19. Legs
20. Feet
21. Individual toes
22. Talons
23. Skin scales
24. Breathing deformation

**Approved** **All 24**, with internal anatomy driving visible external movement.

### Q214 · Should we build a specialized flight solver?

[R15 · Animation and shutter](Phase-6.7.4.md) · Codex · Integration 6.7.11

Investigate:

- Lift
- Drag
- Gravity
- Airspeed
- Angle of attack
- Wing loading
- Changing wing area
- Wing camber
- Wing twist
- Banking
- Angular momentum
- Tail stabilization
- Asymmetric wing movement
- Thermal soaring
- Terrain-driven uplift
- Wind gusts
- Ground effect
- Energy expenditure
- Diving
- Flare and landing

**Approved** **All twenty.** Combine reference-authored animation with physically informed flight corrections.

### Q215 · Should the eagle possess independent head stabilization and gaze?

[R15 · Animation and shutter](Phase-6.7.4.md) · Codex · Integration 6.7.11

Its body should be able to bank, flap and respond to turbulence while its head tracks a target independently.

**Approved** **Absolutely.** This is one of the first improvements I would make to our current flight implementation.

### Q216 · Which flight behaviors should we develop?

[R15 · Animation and shutter](Phase-6.7.4.md) · Codex · Integration 6.7.11

1. Perching
2. Launching
3. Powerful climbing
4. Cruising
5. Gliding
6. Thermal circling
7. Terrain following
8. Banking
9. Wind correction
10. Searching
11. Target tracking
12. Diving
13. Braking
14. Water skimming
15. Talon extension
16. Catching prey
17. Missed catch
18. Carrying prey
19. Landing
20. Feather settling

**Approved** **All twenty**, assembled into reusable transitions rather than isolated animation clips.

### Q217 · Should flight be studied against high-speed footage?

[R15 · Animation and shutter](Phase-6.7.4.md) · Codex · Integration 6.7.11

Compare wingtip trajectories, cadence, angular movement, head stability, body oscillation, feather separation, takeoff acceleration and landing posture.

**Approved** **Yes.** Include synchronized overlays and trajectory plots alongside beauty renders.

### Q218 · Should we develop individual flock behavior?

[R15 · Animation and shutter](Phase-6.7.4.md) · Codex · Integration 6.7.11

Include separation, alignment, cohesion, leader changes, formation breakup, collision avoidance, wind response, fatigue, altitude selection, terrain avoidance, threat response and regrouping.

**Approved** **All twelve**, with species-specific behavior. Preserve the existing 31-bird sequence as a performance control and create more natural formations for the new cinematic version.

### Q219 · Should we create a native Metal strand and feather engine?

[R10 · Material parity](Phase-6.7.4.md) · Codex · Integration 6.7.13

Potential structure:

```text
EBGroom
├── Growth
├── Guides
├── Interpolation
├── Clumping
├── Dynamics
├── Collision
├── Wetness
├── Biological shading
├── Adaptive geometry
└── Ray intersections
```

**Approved** **Yes.** Share the underlying technology across feathers, fur, insect hairs, plant hairs, moss and selected fine vegetation.

### Q220 · How deep should feather anatomy go?

[R10 · Material parity](Phase-6.7.4.md) · Codex · Integration 6.7.13

- Feather follicles
- Calamus
- Rachis
- Vanes
- Barbs
- Barbules
- Interlocking structures
- Primary flight feathers
- Secondary flight feathers
- Coverts
- Contour feathers
- Down
- Tail feathers
- Damaged edges
- Missing sections
- Natural asymmetry
- Individual growth variation
- Overlap and compression

**Approved** **All eighteen**, representing microscopic structures explicitly when they become visible.

### Q221 · Should individual feathers respond physically?

[R10 · Material parity](Phase-6.7.4.md) · Codex · Integration 6.7.13

Simulate bending, twisting, flutter, separation, compression, contact, aerodynamic loading, water absorption, clumping, shedding, recovery and body collision.

**Approved** **All twelve.** Use hierarchical simulation with individual flight feathers receiving the highest priority.

### Q222 · Which feather and fur representations should we compare?

[R10 · Material parity](Phase-6.7.4.md) · Codex · Integration 6.7.13

| Representation | Application |
|---|---|
| Textured cards | Distant subjects |
| Layered shells | Background coverage |
| Mesh feathers | Mid-distance birds |
| Curved ribbons | Individual visible feathers |
| Procedural curves | Fine strands |
| Explicit strand geometry | Macro shots |
| Implicit strand volumes | Dense coverage |
| Native Metal curve intersections | Ray-tracing experiments |
| Clustered strand rendering | Production optimization |
| Hybrid representation | Adaptive hero subjects |

**Approved** **All ten**, testing silhouette quality, glancing angles, shadows and temporal stability.

### Q223 · How aggressively should we push strand density?

[R10 · Material parity](Phase-6.7.4.md) · Codex · Integration 6.7.13

Progressively benchmark:

- 10,000
- 50,000
- 100,000
- 250,000
- 500,000
- 1 million
- 2 million
- 5 million
- 10 million
- 25 million
- 50 million
- 100 million represented strands

**Approved** **All twelve experiments**, distinguishing represented strands, generated strands, visible strands and simultaneously resident geometry.

### Q224 · Should we develop specialized biological light transport?

[R10 · Material parity](Phase-6.7.4.md) · Codex · Integration 6.7.13

Investigate anisotropic reflection, transmission, forward scattering, multiple scattering, melanin-based coloration, structural coloration, iridescence, self-shadowing, strand glints, wetness, thin-film effects and spectral references.

**Approved** **All twelve**, with optimized production approximations validated against path-traced studies.

### Q225 · Should wet feathers and fur physically change appearance and movement?

[R10 · Material parity](Phase-6.7.4.md) · Codex · Integration 6.7.13

Include clumping, increased mass, reduced fluff, darker appearance, altered reflections, water retention, dripping, drying and shaking.

**Approved** **Absolutely.** Connect this to the water and moisture systems approved in Round 6.

### Q226 · Should rainbow trout be our first fully integrated biological and fluid subject?

[R24 · Underwater trout](Phase-6.7.4.md) · Codex · Integration 6.7.12



**Approved** **Yes.** It connects geometry, anatomy, physical materials, underwater rendering, caustics, behavior and water simulation in a single hero asset.

### Q227 · How deep should trout anatomy go?

[R24 · Underwater trout](Phase-6.7.4.md) · Codex · Integration 6.7.12

1. Anatomically proportioned skull
2. Jaw articulation
3. Mouth interior
4. Teeth
5. Operculum
6. Gill structures
7. Eyes
8. Lateral line
9. Articulated spine
10. Muscle segmentation
11. Body compression
12. Skin deformation
13. Individual scales
14. Mucus layer
15. Dorsal fin
16. Adipose fin
17. Pectoral fins
18. Pelvic fins
19. Anal fin
20. Caudal fin
21. Individual fin rays
22. Translucent membranes
23. Pigmentation
24. Natural injuries and imperfections

**Approved** **All 24**, with species-specific reference measurements.

### Q228 · Should swimming be driven by movement through water?

[R24 · Underwater trout](Phase-6.7.4.md) · Codex · Integration 6.7.12

Study:

- Tailbeat frequency
- Tailbeat amplitude
- Propagating body waves
- Body stiffness
- Fin control
- Buoyancy
- Drag
- Thrust
- Turning radius
- Acceleration
- Braking
- Current compensation
- Station holding
- Vortex interaction
- Burst swimming
- Energy conservation

**Approved** **All sixteen.** Replace the current independent sine-driven movement progressively.

### Q229 · Should trout behavior include environmental decision-making?

[R24 · Underwater trout](Phase-6.7.4.md) · Codex · Integration 6.7.12

Feeding, resting, hiding, holding position behind rocks, seeking oxygenated water, avoiding predators, reacting to shadows, curiosity, territorial behavior, group movement, depth selection and disturbance recovery.

**Approved** **All twelve**, with species and habitat-specific tuning.

### Q230 · Should we investigate advanced hydrodynamic interaction?

[R24 · Underwater trout](Phase-6.7.4.md) · Codex · Integration 6.7.12

- **A.** Velocity-derived wakes
- **B.** Displacement-based interaction
- **C.** Vortex shedding
- **D.** Local pressure coupling
- **E.** Hydrodynamic force feedback
- **F.** Flexible fin interaction
- **G.** Fully coupled fluid–structure research

**Approved** **A–G**, targeting A–E selectively for production.

### Q231 · How large should our aquatic populations become?

[R24 · Underwater trout](Phase-6.7.4.md) · Codex · Integration 6.7.12

Test 1, 5, 10, 25, 50, 100, 250, 500, 1,000 and 5,000 fish.

**Approved** **All ten**, separating hero trout behavior from large-school performance experiments. Use ecologically plausible populations in the final film.

### Q232 · Should we preserve individual fish markings through every representation?

[R24 · Underwater trout](Phase-6.7.4.md) · Codex · Integration 6.7.12

The same markings, scale layout, coloration and imperfections should persist from distant views to macro close-ups.

**Approved** **Yes.** Include identity preservation in geometry and material validation.

### Q233 · Should insects receive the same anatomical treatment as larger animals?

[R22 · Lupine](Phase-6.7.4.md) · Codex · Integration 6.7.13

Include:

- Head
- Thorax
- Abdomen
- Compound eyes
- Ocelli where applicable
- Antennae
- Mouthparts
- Six articulated legs
- Feet and claws
- Segmented joints
- Wing hinges
- Wing membranes
- Wing veins
- Scales or hairs
- Exoskeleton
- Breathing movement

**Approved** **All sixteen**, adapted to each species.

### Q234 · Which insect hero studies should we create?

[R22 · Lupine](Phase-6.7.4.md) · Codex · Integration 6.7.13

1. Butterfly landing on lupine
2. Butterfly wing macro
3. Bumblebee collecting pollen
4. Pollen transferring to body hairs
5. Dragonfly hovering
6. Dragonfly changing direction
7. Dragonfly landing on a reed
8. Water strider disturbing the surface
9. Mayfly emerging from water
10. Spider moving across a web
11. Ant navigating forest debris
12. Insect interacting with dew

**Approved** **All twelve**, prioritizing the first seven.

### Q235 · Should insect flight use specialized kinematics?

[R22 · Lupine](Phase-6.7.4.md) · Codex · Integration 6.7.13

Study independent wing movement, flapping trajectories, pitching, twisting, stroke reversal, hovering, aerodynamic corrections, turbulence response, banking, landing and leg deployment.

**Approved** **Yes.** Include high-speed reference studies and exposure-aware motion blur.

### Q236 · Should pollination become a physical interaction system?

[R22 · Lupine](Phase-6.7.4.md) · Codex · Integration 6.7.13

Model contact, flower bending, pollen release, adhesion to hairs, transfer between flowers, dislodged droplets and recovery.

**Approved** **Absolutely.** This could become our flagship botanical macro demonstration.

### Q237 · Should butterfly wings and insect surfaces receive microscopic optical studies?

[R22 · Lupine](Phase-6.7.4.md) · Codex · Integration 6.7.13

Investigate scale geometry, overlapping structures, pigmentation, structural color, iridescence, anisotropy, translucency, diffraction approximations and spectral references.

**Approved** **Yes.** Translate expensive microscopic studies into efficient reusable shading models where possible.

### Q238 · How ambitious should our vegetation engine become?

[R23 · Forest floor](Phase-6.7.4.md) · Codex · Integration 6.7.14

- **A.** Imported vegetation assets
- **B.** Procedural forests
- **C.** Species-specific biological reconstruction
- **D.** Environment-driven growth
- **E.** Persistent forest development
- **F.** Cinematic botanical macro rendering
- **G.** Reusable natural-world generation

**Approved** **B–G**, using A as an additional asset source.

### Q239 · Which vegetation families should we develop?

[R23 · Forest floor](Phase-6.7.4.md) · Codex · Integration 6.7.14

1. Evergreen conifers
2. Deciduous canopy trees
3. Riverbank trees
4. Saplings
5. Shrubs
6. Ferns
7. Grasses
8. Sedges
9. Reeds
10. Wildflowers
11. Mosses
12. Liverworts
13. Lichen
14. Fungi
15. Aquatic plants
16. Algae
17. Climbing plants
18. Ground cover
19. Dead vegetation
20. Fallen timber

**Approved** **All twenty**, with species selected according to the approved watershed and habitat references.

### Q240 · Which procedural growth techniques should we investigate?

[R23 · Forest floor](Phase-6.7.4.md) · Codex · Integration 6.7.14

- L-systems
- Space colonization
- Attraction-point growth
- Resource competition
- Light-directed growth
- Gravity response
- Wind-shaped development
- Self-pruning
- Branch mechanics
- Root competition
- Iterative biological growth
- Scan-guided procedural reconstruction
- Modular plant assembly
- Environment-conditioned variation

**Approved** **All fourteen.** Compare their results against actual plant silhouettes and growth patterns.

### Q241 · Should every hero tree have a developmental history?

[R23 · Forest floor](Phase-6.7.4.md) · Codex · Integration 6.7.14

Including seed origin, age, sunlight competition, branch loss, storm damage, moisture availability, seasonal development, root growth and nearby obstacles.

**Approved** **Yes.** Generate this during reusable asset and environment preparation.

### Q242 · How detailed should tree geometry become?

[R23 · Forest floor](Phase-6.7.4.md) · Codex · Integration 6.7.14

1. Trunk taper
2. Root flare
3. Exposed roots
4. Buttressing
5. Branch collars
6. Branch junctions
7. Bark plates
8. Bark fissures
9. Knots
10. Broken limbs
11. Dead branches
12. Sap
13. Moss
14. Lichen
15. Fungal growth
16. Insect damage
17. Individual twigs
18. Buds
19. Needles
20. Cones
21. Leaf attachment
22. Seasonal growth
23. Natural asymmetry
24. Wind deformation

**Approved** **All 24**, with an ancient conifer as the primary tree study.

### Q243 · Should we reconstruct leaves and needles as physical botanical structures?

[R23 · Forest floor](Phase-6.7.4.md) · Codex · Integration 6.7.14

Include primary and secondary venation, tertiary veins, petiole, thickness, curvature, edge serration, wax, pigmentation, translucency, veins beneath the surface, hairs, pores, damage, curling, aging and moisture.

**Approved** **All sixteen.** Investigate actual geometry at macro distances and baked representations at distance.

### Q244 · Should we investigate extreme vegetation density?

[R23 · Forest floor](Phase-6.7.4.md) · Codex · Integration 6.7.14

| Experiment | Represented vegetation elements |
|---|---:|
| A | 100,000 |
| B | 500,000 |
| C | 1 million |
| D | 5 million |
| E | 10 million |
| F | 50 million |
| G | 100 million |
| H | 500 million |
| I | 1 billion |
| J | 10 billion or more |

**Approved** **A–J progressively**, using hierarchical instancing, procedural generation and aggregate representations. Report actual resident memory and rendered geometry separately.

### Q245 · Should the lupine become a botanical digital specimen?

[R22 · Lupine](Phase-6.7.4.md) · Codex · Integration 6.7.15

Reconstruct an individual plant from roots through its youngest buds, including the full flower structure, developmental stages, seed pods, leaf arrangement, hairs, pigmentation and imperfections.

**Approved** **Absolutely.** Build multiple biologically plausible individuals from the same species definition.

### Q246 · Should we build a specialized moss and forest-floor system?

[R23 · Forest floor](Phase-6.7.4.md) · Codex · Integration 6.7.15

Include:

- Individual moss shoots
- Tiny leaves
- Spore capsules
- Water retention
- Capillary moisture
- Interwoven growth
- Carpet formation
- Different moss species
- Lichen colonies
- Fungal structures
- Decomposing leaves
- Pine needles
- Organic soil
- Root networks
- Small stones
- Insect pathways
- Spiderwebs
- Moisture-dependent coloration

**Approved** **All eighteen.** Make the camera convincing at ground level and in extreme macro views.

### Q247 · Should we replace the current wind shader with a shared wind simulation?

[R23 · Forest floor](Phase-6.7.4.md) · Codex · Integration 6.7.16

```text
Regional weather
       ↓
Terrain-influenced airflow
       ↓
Canopy shelter and turbulence
       ↓
Individual plant mechanics
       ↓
Leaves, feathers, spray and pollen
```

**Approved** **Yes.** Preserve inexpensive shader-driven movement as a distant representation.

### Q248 · Which physical effects should the wind system include?

[R23 · Forest floor](Phase-6.7.4.md) · Codex · Integration 6.7.16

1. Prevailing direction
2. Changing velocity
3. Traveling gusts
4. Terrain acceleration
5. Valley channeling
6. Obstacle shelter
7. Canopy attenuation
8. Wake turbulence
9. Vertical uplift
10. Thermal currents
11. Surface friction
12. Wind shear
13. Vortices
14. Waterfall-induced airflow
15. Localized wing disturbance
16. Wind-driven precipitation

**Approved** **All sixteen**, with scalable simulation detail.

### Q249 · Which vegetation dynamics should we compare?

[R23 · Forest floor](Phase-6.7.4.md) · Codex · Integration 6.7.16

- Vertex deformation
- Hierarchical bone animation
- Procedural oscillators
- Damped springs
- Mass-spring networks
- Position-based dynamics
- Extended position-based dynamics
- Elastic rods
- Beam models
- Shell simulation
- Precomputed motion modes
- Localized aerodynamic simulation

**Approved** **All twelve**, using inexpensive representations for distant movement and physically responsive deformation near the camera.

### Q250 · Should vegetation react to physical contact?

[R23 · Forest floor](Phase-6.7.4.md) · Codex · Integration 6.7.16

Study:

- Deer moving through grass
- Birds landing on branches
- Butterfly landings
- Bee weight on flowers
- Dragonflies on reeds
- Falling branches
- Rain striking leaves
- Dew rolling across petals
- Water striking moss
- Fish disturbing aquatic plants
- Eagle wing disturbances
- Wind-driven collisions
- Snow loading
- Footprints
- Branch relaxation
- Permanent damage

**Approved** **All sixteen**, prioritizing interactions visible within our existing hero environments.

### Q251 · Should plants have persistent physical states?

[R23 · Forest floor](Phase-6.7.4.md) · Codex · Integration 6.7.16

Track bending, compression, recovery, broken stems, displaced litter, wetness, wilting, aging and accumulated damage.

**Approved** **Yes.** Changes should remain consistent when revisiting a location during the film.

### Q252 · Should we simulate airborne and drifting natural matter?

[R23 · Forest floor](Phase-6.7.4.md) · Codex · Integration 6.7.16

Pollen, seeds, dust, leaves, pine needles, petals, insects, fungal spores, spider silk, moisture, river debris and organic underwater particles.

**Approved** **All twelve.** Tie movement to shared physical conditions.

### Q253 · Should we investigate seasonal ecosystem evolution?

[R23 · Forest floor](Phase-6.7.4.md) · Codex · Integration 6.7.16

- Spring emergence
- Flowering
- Summer growth
- Late-summer drying
- Autumn coloration
- Leaf fall
- Winter dormancy
- Snow accumulation
- Frost
- Thaw
- Drought
- Storm recovery

**Approved** **All twelve on the roadmap**, with late spring and early summer remaining our production priority.

### Q254 · How autonomous should wildlife become?

[R15 · Animation and shutter](Phase-6.7.4.md) · Codex · Integration 6.7.17

- **A.** Authored animation
- **B.** Procedural movement
- **C.** Behavior trees
- **D.** Utility-based decision-making
- **E.** Perception-driven agents
- **F.** Persistent individual memory
- **G.** Ecosystem-level relationships
- **H.** Learned behavioral research

**Approved** **A–H**, prioritizing deterministic approaches A–G and treating H as a separate research direction.

### Q255 · Which senses should animals possess?

[R15 · Animation and shutter](Phase-6.7.4.md) · Codex · Integration 6.7.17

Vision, peripheral awareness, motion detection, hearing, smell, touch, vibration, pressure changes, water-current sensing, obstacle detection, light adaptation and species-specific sensory capabilities.

**Approved** **All twelve where biologically appropriate.**

### Q256 · Should we simulate predator–prey awareness?

[R15 · Animation and shutter](Phase-6.7.4.md) · Codex · Integration 6.7.17

An approaching eagle could cast a shadow, enter a trout's field of view, trigger an escape response, disturb nearby fish and change the outcome of the encounter.

**Approved** **Absolutely.** Support both autonomous outcomes and director-controlled sequences.

### Q257 · Should animals possess internal motivations?

[R15 · Animation and shutter](Phase-6.7.4.md) · Codex · Integration 6.7.17

Hunger, energy, safety, curiosity, rest, social behavior, territory, temperature preference, stress, reproduction, habitat preference and learned familiarity.

**Approved** **All twelve**, with only relevant motivations evaluated for each species and shot.

### Q258 · Should wildlife operate at multiple simulation distances?

[R15 · Animation and shutter](Phase-6.7.4.md) · Codex · Integration 6.7.17

| Level | Behavior |
|---|---|
| Hero | Full anatomy, perception and interaction |
| Near | Detailed behavior and movement |
| Mid | Simplified physical agents |
| Far | Group simulation |
| Distant | Statistical population |
| Off-camera | Persistent environmental state |

**Approved** **Yes.** Preserve continuity when an animal transitions between levels.

### Q259 · Should our future editor expose directorial controls over animal behavior?

[R15 · Animation and shutter](Phase-6.7.4.md) · Codex · Integration 6.7.17

Examples include targeting a location, following another animal, landing on a branch, escaping, investigating movement, swimming upstream or performing a catch at a specific time.

**Approved** **Absolutely.** Define the underlying commands during engine development so the editor can use them later.

### Q260 · Which optimization techniques should we investigate?

[R19 · Optimize and bound](Phase-6.7.4.md) · Codex

1. GPU skinning
2. GPU-driven animation
3. Pose caching
4. Shared skeletons
5. Animation instancing
6. Motion compression
7. Sparse corrective deformation
8. GPU-generated strands
9. Guide-based interpolation
10. Hierarchical vegetation
11. Procedural geometry expansion
12. Mesh clusters
13. Indirect drawing
14. Visibility culling
15. Occlusion culling
16. Projected-size detail selection
17. Predictive streaming
18. Acceleration-structure refitting
19. Selective ray-tracing geometry
20. Analytic distant vegetation
21. Compressed biological materials
22. Shared environmental simulation
23. Asynchronous preparation
24. Temporal detail reuse

**Approved** **All 24**, benchmarking each individually and in combination.

### Q261 · Should the renderer allocate detail according to perceptual importance?

[R19 · Optimize and bound](Phase-6.7.4.md) · Codex

Consider projected size, focus, contrast, silhouette, eye visibility, motion, camera direction, shadow contribution, reflection contribution and upcoming camera movement.

**Approved** **Yes.** Give an eagle's visible eye greater priority than hundreds of distant feathers when appropriate.

### Q262 · How much unified memory should wildlife and vegetation initially receive?

[R19 · Optimize and bound](Phase-6.7.4.md) · Codex

| Resource | Proposed incremental allocation |
|---|---:|
| Wildlife rigs and animation | 64–128 MB |
| Anatomical deformation | 64–128 MB |
| Feathers and fur | 128–256 MB |
| Vegetation dynamics | 64–128 MB |
| Behavior and interactions | 16–64 MB |
| Environmental fields | 32–64 MB |
| **Total** | **368–768 MB** |

**Approved** **Approve as experimental targets**, excluding geometry, textures and acceleration structures already counted elsewhere. Keep the combined production working set within our shared memory objective.

### Q263 · Should we investigate highly detailed offline biological preparation?

[R19 · Optimize and bound](Phase-6.7.4.md) · Codex

For example, prepare an anatomically detailed eagle, generate its feather distribution, calculate corrective deformation and compress the resulting data into a reusable native asset.

**Approved** **Absolutely.** Separate reusable asset construction from shot-specific preparation, and include required shot-specific work in cold export timing.

### Q264 · Should we measure the practical ceiling of animal populations?

[R19 · Optimize and bound](Phase-6.7.4.md) · Codex

Benchmark combinations of:

- 1–100 detailed birds
- 100–10,000 distant birds
- 1–1,000 physically responsive fish
- 1–10,000 insects
- 1–100 detailed mammals
- Thousands of independently animated plants
- Millions of simplified vegetation elements

**Approved** **Yes.** Establish practical limits separately for simulation, geometry, shading and ray tracing.

### Q265 · Should we investigate Neural Engine assistance?

[R19 · Optimize and bound](Phase-6.7.4.md) · Codex

Possible research areas include pose approximation, deformation prediction, animation compression, plant-motion approximation, motion classification and reconstruction.

**Approved** **Yes, experimentally.** Your M1 Pro's Neural Engine could be useful for compatible inference workloads. Require demonstrated end-to-end improvements before allocating it production responsibilities.

### Q266 · Should we create 32 dedicated wildlife and vegetation benchmarks?

[R28 · Showcase](Phase-6.7.4.md) · Codex

| Group | Studies |
|---|---|
| Eagle | Portrait, takeoff, banking, landing |
| Feathers | Wing unfolding, backlighting, wind, wet feathers |
| Trout | Portrait, swimming, current response, escape |
| Insects | Butterfly landing, bee pollination, dragonfly hover, wing macro |
| Forest | Ancient conifer, canopy flight, exposed roots, forest floor |
| Botanical | Lupine, leaf macro, moss, dew |
| Environment | Traveling gust, rainfall, waterfall spray, underwater vegetation |
| Interaction | Eagle catch, deer crossing, branch landing, drifting leaf |

**Approved** **All 32.**

### Q267 · Should each hero animal pass an anatomical acceptance review?

[R28 · Showcase](Phase-6.7.4.md) · Codex

Measure:

- Anatomical proportions
- Silhouette accuracy
- Joint limits
- Limb lengths
- Volume preservation
- Skin deformation
- Eye placement
- Ground contact
- Foot sliding
- Self-intersections
- Feather intersections
- Movement cadence
- Trajectory accuracy
- Environmental response
- Material consistency
- Temporal stability

**Approved** **All sixteen**, supported by reference imagery and measurements wherever available.

### Q268 · Should each major subject receive a complete visual progression?

[R28 · Showcase](Phase-6.7.4.md) · Codex

| Stage | Comparison |
|---|---|
| 1 | Existing 6.7.3 |
| 2 | Anatomical or botanical reference |
| 3 | Base reconstruction |
| 4 | High-resolution geometry |
| 5 | Skeleton or growth structure |
| 6 | Deformation |
| 7 | Physical materials |
| 8 | Microgeometry |
| 9 | Environmental movement |
| 10 | Physical interaction |
| 11 | Hybrid lighting |
| 12 | Path-traced reference |
| 13 | Denoised production |
| 14 | Final cinematic animation |
| 15 | Real-world comparison |

**Approved** **All fifteen**, including side-by-side stills, synchronized animation, slow motion, crops and benchmarks.

### Q269 · Should we establish five flagship living-environment sequences?

[R28 · Showcase](Phase-6.7.4.md) · Codex

| Sequence | Primary realism challenge |
|---|---|
| **The Hunt** | Eagle flight, perception, trout escape, talon entry and water interaction |
| **Beneath the Current** | Trout anatomy, swimming, underwater vegetation and caustics |
| **The Pollinator** | Lupine, bee, pollen, dew and flower deformation |
| **The Forest Floor** | Moss, roots, insects, fungi, rainfall and macro lighting |
| **The Living Valley** | Forest canopy, wildlife populations, wind, atmosphere and river |

**Approved** **All five**, integrated with our existing five hero environments and maintained as reusable cinematic studies.

### Q270 · Should we institute a realism review that explicitly evaluates artificial-looking behavior?

[R28 · Showcase](Phase-6.7.4.md) · Codex

For example:

- Does the eagle feel weightless?
- Does its head move unnaturally?
- Do feathers move in unison?
- Do fish appear to slide through water?
- Does the forest move with a repeating rhythm?
- Do plants look duplicated?
- Do insects make credible contact?
- Does vegetation float above terrain?
- Does the environment react consistently?
- Could the scene be mistaken for real footage?

**Approved** **Absolutely.** Record failures alongside benchmark results and continue iterating on meaningful deficiencies.

## Round 8

### Q271 · What visual references should define EB Engine's cinematography?

[R03 · Camera rays](Phase-6.7.4.md) · Codex · Integration 6.7.18

- **A.** National Geographic wildlife photography
- **B.** BBC Earth and Planet Earth-style documentaries
- **C.** Large-format IMAX nature cinematography
- **D.** Premium cinematic landscape photography
- **E.** High-speed scientific photography
- **F.** Extreme macro photography
- **G.** High-end underwater cinematography
- **H.** Feature-film visual effects
- **I.** Professional architectural and product photography

**Approved** A–I have equal priority, including feature-film VFX and professional architectural and product photography.

### Q272 · Should we support three distinct visual directions?

[R03 · Camera rays](Phase-6.7.4.md) · Codex · Integration 6.7.18

| Direction | Objective |
|---|---|
| Physical reference | Neutral, measurable and reproducible |
| Documentary | Natural, believable and photographically convincing |
| Cinematic | Expressive lighting, composition and grading |

**Approved** **Yes.** Maintain the ability to evaluate a scene without artistic processing and then independently explore cinematic treatments.

### Q273 · Should EB Engine become a complete virtual camera system?

[R03 · Camera rays](Phase-6.7.4.md) · Codex · Integration 6.7.18

```text
Camera body
    ↓
Sensor
    ↓
Lens
    ↓
Aperture and focus
    ↓
Shutter and motion
    ↓
Optical imperfections
    ↓
Sensor response
    ↓
Color management
    ↓
Creative grade
    ↓
Delivery format
```

**Approved** **Absolutely.** Share this system between interactive rendering, hybrid production, path tracing and the future editor.

### Q274 · Should we support interchangeable camera formats?

[R03 · Camera rays](Phase-6.7.4.md) · Codex · Integration 6.7.18

- 1-inch sensor
- Micro Four Thirds
- Super 35
- APS-C
- Full frame
- Large-format cinema
- Medium format
- IMAX-style large format
- Custom scientific sensors
- Custom virtual sensors

**Approved** **All ten**, prioritizing Super 35, full frame and large format.

### Q275 · Should every camera setting use real-world units?

[R03 · Camera rays](Phase-6.7.4.md) · Codex · Integration 6.7.18

Focal length in millimeters, sensor dimensions, aperture, transmission, focus distance, shutter angle, shutter speed, ISO, exposure compensation, white balance and physical camera dimensions.

**Approved** **Yes.** Preserve a simplified interface for quick experimentation.

### Q276 · How far should we take physical lens simulation?

[R03 · Camera rays](Phase-6.7.4.md) · Codex · Integration 6.7.18

- **A.** Pinhole camera
- **B.** Thin lens
- **C.** Calibrated photographic lens
- **D.** Multi-element ray-traced lens
- **E.** Wavelength-dependent lens transport
- **F.** Wave-optics research
- **G.** Measured real-world lens reproduction

**Approved** **A–G**, targeting B–C for general production, selective D for hero shots and E–G for advanced research.

### Q277 · Which lens families should we develop?

[R03 · Camera rays](Phase-6.7.4.md) · Codex · Integration 6.7.18

| Lens family | River Valley application |
|---|---|
| 8–14 mm | Extreme wide-angle studies |
| 16–24 mm | Landscape and waterfall |
| 24–35 mm | Environmental storytelling |
| 40–65 mm | Natural perspective |
| 75–105 mm | Subject isolation |
| 100–200 mm | Botanical macro |
| 200–400 mm | Wildlife |
| 400–600 mm | Distant eagle and animal observation |
| 800–1200 mm | Extreme wildlife studies |
| Anamorphic | Cinematic landscape |
| Tilt-shift | Controlled focus planes |
| Probe lens | Forest-floor and insect movement |
| Fisheye | Special perspectives |
| Underwater optics | Submerged and split-level studies |

**Approved** **All fourteen**, prioritizing the lenses most relevant to the five hero environments.

### Q278 · Which optical phenomena should we simulate?

[R03 · Camera rays](Phase-6.7.4.md) · Codex · Integration 6.7.18

1. Depth of field
2. Bokeh
3. Aperture-blade geometry
4. Cat-eye bokeh
5. Optical vignetting
6. Mechanical vignetting
7. Barrel distortion
8. Pincushion distortion
9. Complex radial distortion
10. Lateral chromatic aberration
11. Longitudinal chromatic aberration
12. Spherical aberration
13. Coma
14. Astigmatism
15. Field curvature
16. Diffraction
17. Focus breathing
18. Lens flare
19. Internal reflections
20. Veiling glare
21. Transmission loss
22. Spectral transmission
23. Anamorphic characteristics
24. Edge softness

**Approved** **All 24**, with individually controllable effects and physically clean validation modes.

### Q279 · Should we develop an actual multi-element lens path tracer?

[R03 · Camera rays](Phase-6.7.4.md) · Codex · Integration 6.7.18

Trace rays through individual glass elements, aperture stops, air gaps and lens surfaces.

Investigate:

- Surface curvature
- Glass refractive indices
- Dispersion
- Element spacing
- Entrance and exit pupils
- Aperture clipping
- Internal reflections
- Coating transmission
- Focus-group movement
- Lens housing

**Approved** **Yes.** Build a reference implementation and investigate efficient approximations for production.

### Q280 · Should we investigate precomputed optical models?

[R03 · Camera rays](Phase-6.7.4.md) · Codex · Integration 6.7.18

We could perform expensive lens calculations independently, then reuse the results through:

- Ray-transfer functions
- Point-spread functions
- Spatially varying blur kernels
- Distortion maps
- Aperture lookup tables
- Pupil sampling maps
- Spectral transmission tables
- Lens shading maps
- Flare response libraries
- Focus-dependent interpolation

**Approved** **All ten.** This is particularly promising for our M1 Pro because reusable lens preparation could reduce per-frame work.

### Q281 · How aggressively should we push aperture sampling?

[R03 · Camera rays](Phase-6.7.4.md) · Codex · Integration 6.7.18

Benchmark 1, 2, 4, 8, 16, 32, 64, 128, 256, 512 and 1,024 samples through the aperture.

**Approved** **All eleven**, concentrating expensive tests on cropped references and difficult highlights. Explore combining spatial, temporal and aperture sampling within the existing sample budget.

### Q282 · Should aperture geometry be physically configurable?

[R03 · Camera rays](Phase-6.7.4.md) · Codex · Integration 6.7.18

Include circular apertures, 3–16 blades, curved blades, rounded polygons, custom aperture shapes, changing blade curvature and lens-dependent clipping.

**Approved** **Absolutely.**

### Q283 · Should diffraction influence the final image?

[R03 · Camera rays](Phase-6.7.4.md) · Codex · Integration 6.7.18

Investigate aperture-dependent diffraction, wavelength-dependent diffraction, starbursts, sharpness loss and optical resolution limits.

**Approved** **Yes.** Compare physically derived approximations against more expensive reference calculations.

### Q284 · Should we investigate polarization?

[R03 · Camera rays](Phase-6.7.4.md) · Codex · Integration 6.7.18

Potential applications include:

- Water reflections
- Wet rock
- Leaf highlights
- Atmospheric scattering
- Blue-sky gradients
- Fish scales
- Underwater visibility
- Virtual polarizing filters

**Approved** **All eight**, beginning with Fresnel-based experiments and progressing toward polarization-aware transport research.

### Q285 · Should we develop original lens profiles?

[R03 · Camera rays](Phase-6.7.4.md) · Codex · Integration 6.7.18

For example:

| Proposed profile | Character |
|---|---|
| EB Neutral | Calibrated reference |
| EB Landscape | Wide, controlled and detailed |
| EB Wildlife | Long-lens subject isolation |
| EB Macro | Close-focus precision |
| EB Vintage | Softer contrast and optical character |
| EB Anamorphic | Cinematic widescreen |
| EB Underwater | Housing-aware optics |
| EB Scientific | Minimal artistic processing |

**Approved** **All eight.** Use measured profiles where legally available and document original approximations.

### Q286 · Should depth of field respond to real photographic parameters?

[R22 · Lupine](Phase-6.7.4.md) · Codex · Integration 6.7.18

Include sensor size, focal length, focus distance, aperture, magnification, entrance pupil and effective aperture at macro distances.

**Approved** **Yes.** Establish validation scenes with known focus planes and measurable blur diameters.

### Q287 · Which depth-of-field techniques should we compare?

[R22 · Lupine](Phase-6.7.4.md) · Codex · Integration 6.7.18

- Physical aperture ray sampling
- Rasterized multi-aperture sampling
- Scatter-based depth of field
- Gather-based depth of field
- Layered depth reconstruction
- Depth-aware bokeh rendering
- Hybrid ray-traced foreground blur
- Temporal aperture accumulation
- Adaptive aperture sampling
- Precomputed lens-response filtering
- Stochastic transparency
- Fully path-traced reference

**Approved** **All twelve.** Pay particular attention to foreground occlusion and visibility through out-of-focus vegetation.

### Q288 · Should we develop a professional focus-pulling system?

[R22 · Lupine](Phase-6.7.4.md) · Codex · Integration 6.7.18

Support:

- Manual focus
- Focus keyframes
- Subject tracking
- Eye tracking
- Object tracking
- Predictive movement
- Focus acceleration
- Focus damping
- Focus transitions
- Intentional focus misses
- Focus breathing
- Rack focus
- Focus limits
- Hyperfocal studies
- Macro focus
- Multi-subject focus planning

**Approved** **All sixteen**, with repeatable, director-controlled behavior.

### Q289 · Should macro photography receive its own optical model?

[R22 · Lupine](Phase-6.7.4.md) · Codex · Integration 6.7.18

Test magnification ratios from 1:10 through 1:1, 2:1, 5:1 and 10:1.

Applications include pollen, moss, insect eyes, individual feather structures, droplets, fish scales and leaf hairs.

**Approved** **Absolutely.** Account for the extremely shallow focus and changing optical behavior associated with high magnification.

### Q290 · Should we support focus stacking?

[R22 · Lupine](Phase-6.7.4.md) · Codex · Integration 6.7.18

- Static botanical studies
- Scientific macro renders
- Extended-depth landscape photography
- Controlled animation experiments
- Selective focus compositing

**Approved** **Yes.** Keep focus-stacked outputs independently labeled so they can be compared with physically captured single-exposure imagery.

### Q291 · Should we integrate actual shutter-time sampling into native Metal?

[R15 · Animation and shutter](Phase-6.7.4.md) · Codex · Integration 6.7.18

This would allow the camera, geometry, wildlife, vegetation, fluids and illumination to evolve during each exposure.

**Approved** **Absolutely.** I would prioritize this early in our implementation.

### Q292 · Which shutter angles should we test?

[R15 · Animation and shutter](Phase-6.7.4.md) · Codex · Integration 6.7.18

At our production frame rate of 24 FPS:

| Shutter angle | Exposure duration |
|---|---:|
| 11.25° | 1/768 s |
| 22.5° | 1/384 s |
| 45° | 1/192 s |
| 90° | 1/96 s |
| 144° | 1/60 s |
| 172.8° | 1/50 s |
| 180° | 1/48 s |
| 216° | 1/40 s |
| 270° | 1/32 s |
| 360° | 1/24 s |

**Approved** **All ten**, with 180° as our initial documentary baseline and shorter exposures for particular wildlife and water studies.

### Q293 · Which motion-blur approaches should we investigate?

[R15 · Animation and shutter](Phase-6.7.4.md) · Codex · Integration 6.7.18

1. Full temporal supersampling
2. Camera-motion sampling
3. Per-object motion vectors
4. Skeletal motion interpolation
5. Vertex deformation interpolation
6. Analytic linear motion
7. Curved motion paths
8. Multi-segment motion
9. Stochastic ray time
10. Temporal reservoir experiments
11. Layered velocity reconstruction
12. Adaptive motion sampling
13. Rolling-shutter integration
14. Hybrid physical and reconstructed blur

**Approved** **All fourteen**, comparing each against temporally converged references.

### Q294 · Should we investigate joint sampling across multiple dimensions?

[R15 · Animation and shutter](Phase-6.7.4.md) · Codex · Integration 6.7.18

Instead of independently multiplying every sample count, distribute existing samples across:

- Pixel position
- Aperture position
- Shutter time
- Light source
- Reflection
- Refraction
- Indirect illumination
- Volumetric scattering
- Wavelength

**Approved** **Absolutely.** Develop carefully stratified sampling patterns and measure noise, bias and convergence.

This may be one of our best opportunities to increase photographic realism without proportionally increasing export time.

### Q295 · How far should temporal sampling go?

[R15 · Animation and shutter](Phase-6.7.4.md) · Codex · Integration 6.7.18

Test 1, 2, 4, 8, 16, 32, 64, 128 and 256 temporal samples per frame.

**Approved** **All nine**, using selective high-sample references for eagle wings, waterfall spray, insects and rapid camera movement.

### Q296 · Should motion blur account for reflected and refracted motion?

[R15 · Animation and shutter](Phase-6.7.4.md) · Codex · Integration 6.7.18

A moving eagle reflected in a moving river presents a substantially different motion problem from a directly visible eagle.

**Approved** **Yes.** Include reflections, refractions, shadows, transparent surfaces, caustics, spray and volumetric movement.

### Q297 · Should we develop specialized high-speed cinematography?

[R15 · Animation and shutter](Phase-6.7.4.md) · Codex · Integration 6.7.18

Test equivalent capture rates of:

- 24 FPS
- 30 FPS
- 48 FPS
- 60 FPS
- 120 FPS
- 240 FPS
- 480 FPS
- 960 FPS
- 1,000 FPS
- 2,000 FPS
- 5,000 FPS
- 10,000 FPS

**Approved** **All twelve as research targets**, with the highest rates reserved for tightly bounded physical studies. Require simulation precision sufficient for the claimed capture rate.

### Q298 · Should we simulate multiple shutter mechanisms?

[R15 · Animation and shutter](Phase-6.7.4.md) · Codex · Integration 6.7.18

Global shutter, rolling shutter, mechanical shutter, electronic shutter, adjustable scan direction, shutter curves, opening and closing ramps, and programmable exposures.

**Approved** **Yes.** Keep global shutter as the clean reference and evaluate other characteristics individually.

### Q299 · Which camera rigs should EB Engine support?

[R28 · Showcase](Phase-6.7.4.md) · Codex · Integration 6.7.18

1. Tripod
2. Pan-and-tilt head
3. Dolly
4. Slider
5. Crane
6. Jib
7. Cable camera
8. Drone
9. Helicopter
10. Handheld
11. Steadicam
12. Gimbal
13. Shoulder-mounted camera
14. Telephoto wildlife tripod
15. Macro rail
16. Probe lens
17. Underwater housing
18. Floating camera
19. Body-mounted camera
20. Unrestricted virtual camera

**Approved** **All twenty**, with reusable physical constraints and motion characteristics.

### Q300 · Should camera rigs have physical properties?

[R28 · Showcase](Phase-6.7.4.md) · Codex · Integration 6.7.18

Mass, inertia, center of gravity, acceleration limits, angular momentum, damping, vibration, stabilization, wind response, operator movement, lens weight and collision.

**Approved** **Yes.** Allow idealized movement alongside physically constrained rigs.

### Q301 · Which camera-path algorithms should we explore?

[R28 · Showcase](Phase-6.7.4.md) · Codex · Integration 6.7.18

- Bézier curves
- Catmull–Rom splines
- B-splines
- Quaternion interpolation
- Arc-length parameterization
- Minimum-jerk trajectories
- Velocity planning
- Acceleration planning
- Collision-aware planning
- Subject-relative motion
- Predictive tracking
- Constraint-based composition

**Approved** **All twelve**, prioritizing smooth acceleration and orientation continuity.

### Q302 · Should we develop virtual camera operators?

[R28 · Showcase](Phase-6.7.4.md) · Codex · Integration 6.7.18

Examples include operators that:

- Follow an eagle through changing terrain.
- Track a trout underwater.
- Maintain focus on a moving insect.
- Anticipate a landing.
- Hold a composition while vegetation moves.
- Recover naturally after temporarily losing a subject.
- Respond to unexpected animal behavior.
- Preserve framing during lens changes.

**Approved** **Absolutely.** Make automation deterministic, adjustable and overridable.

### Q303 · Should the camera understand composition?

[R28 · Showcase](Phase-6.7.4.md) · Codex · Integration 6.7.18

Investigate:

1. Rule of thirds
2. Leading lines
3. Subject headroom
4. Look direction
5. Negative space
6. Foreground framing
7. Background separation
8. Horizon placement
9. Visual balance
10. Depth layering
11. Subject contrast
12. Motion direction
13. Eyeline continuity
14. Screen direction
15. Occlusion avoidance
16. Composition continuity between cuts

**Approved** **All sixteen**, providing guidance and automated options while retaining complete artistic control.

### Q304 · Should we model subtle imperfections in camera operation?

[R28 · Showcase](Phase-6.7.4.md) · Codex · Integration 6.7.18

Microcorrections, breathing movement, operator reaction time, small overshoots, tripod settling, wind vibration, drone corrections and stabilization recovery.

**Approved** **Yes.** Keep these subtle, physically motivated and optional.

### Q305 · Should we maintain multiple camera versions for River Valley?

[R28 · Showcase](Phase-6.7.4.md) · Codex · Integration 6.7.18

- **A.** Original eight-shot matched benchmark
- **B.** Physically calibrated recreation of the original shots
- **C.** Entirely redesigned documentary edit
- **D.** Cinematic showcase edit
- **E.** Continuous exploratory camera
- **F.** Dedicated scientific and macro studies
- **G.** High-speed wildlife and water studies

**Approved** **All seven.** Preserve comparable benchmark evidence while giving ourselves freedom to explore dramatically better cinematography.

### Q306 · How ambitious should atmospheric simulation become?

[R13 · Sky and cloud](Phase-6.7.4.md) · Codex · Integration 6.7.18

- **A.** Improved exponential fog
- **B.** Physically calibrated aerial perspective
- **C.** Planetary atmospheric scattering
- **D.** Dynamic volumetric weather
- **E.** Multiple-scattering light transport
- **F.** Spectral atmospheric research
- **G.** Physically connected weather and ecosystems

**Approved** **B–G**, prioritizing B–E for River Valley.

### Q307 · Which atmospheric phenomena should we investigate?

[R13 · Sky and cloud](Phase-6.7.4.md) · Codex · Integration 6.7.18

1. Rayleigh scattering
2. Mie scattering
3. Multiple scattering
4. Ozone absorption
5. Aerosol concentration
6. Atmospheric density
7. Humidity
8. Altitude-dependent visibility
9. Aerial perspective
10. Horizon brightening
11. Atmospheric extinction
12. Solar disk appearance
13. Sun aureole
14. Mountain shadows
15. Terrain occlusion
16. Cloud shadows
17. Crepuscular rays
18. Anticrepuscular rays
19. Atmospheric refraction
20. Twilight
21. Earth shadow
22. Moonlight
23. Airglow
24. Light pollution

**Approved** **All 24**, beginning with natural daylight, sunrise, sunset and mountain-valley atmospheric depth.

### Q308 · Which atmospheric rendering techniques should we compare?

[R13 · Sky and cloud](Phase-6.7.4.md) · Codex · Integration 6.7.18

- Analytical sky models
- Precomputed atmospheric scattering
- Transmittance lookup tables
- Multiple-scattering lookup tables
- Sky-view lookup tables
- Aerial-perspective volumes
- Adaptive ray marching
- Froxel-based rendering
- Sparse volumetric grids
- Temporal volume reconstruction
- Monte Carlo volume transport
- Spectral path tracing

**Approved** **All twelve**, using precomputation and adaptive sampling as leading production candidates.

### Q309 · Should we build a physically calibrated sun and moon system?

[R13 · Sky and cloud](Phase-6.7.4.md) · Codex · Integration 6.7.18

Include geographic position, date, time, elevation, solar direction, solar angular extent, atmospheric extinction, sky color, moon phase, moon position and twilight transitions.

**Approved** **Yes.** Support both geographically accurate illumination and artistic overrides.

### Q310 · Should sky lighting drive the entire scene?

[R13 · Sky and cloud](Phase-6.7.4.md) · Codex · Integration 6.7.18

The actual atmosphere should influence:

- Direct sunlight
- Diffuse skylight
- Indirect illumination
- Shadows
- Water reflections
- Wet surfaces
- Animal eyes
- Leaf transmission
- Underwater lighting
- Mist
- Camera exposure
- White balance

**Approved** **Absolutely.** Eliminate disconnected lighting assumptions where practical.

### Q311 · Should distant terrain participate in atmospheric transport?

[R13 · Sky and cloud](Phase-6.7.4.md) · Codex · Integration 6.7.18

Introduce mountain ranges, distant forests, snowfields, valleys, cliffs, lakes and terrain silhouettes extending beyond the immediate hero environment.

**Approved** **Yes.** Investigate kilometer-scale atmospheric depth and distant geometry representations.

### Q312 · Should atmospheric visibility be physically configurable?

[R13 · Sky and cloud](Phase-6.7.4.md) · Codex · Integration 6.7.18

Test visibility ranges from dense local mist at approximately 10 meters through exceptionally clear mountain conditions extending tens of kilometers.

**Approved** **Yes.** Compare color, contrast and detail loss against real landscape references.

### Q313 · Which cloud families should we simulate?

[R13 · Sky and cloud](Phase-6.7.4.md) · Codex · Integration 6.7.18

1. Cirrus
2. Cirrostratus
3. Cirrocumulus
4. Altostratus
5. Altocumulus
6. Stratus
7. Stratocumulus
8. Cumulus
9. Nimbostratus
10. Cumulonimbus
11. Mountain cap clouds
12. Lenticular clouds
13. Valley fog
14. Ground mist
15. Waterfall mist
16. Localized vapor formations

**Approved** **All sixteen**, prioritizing conditions appropriate to mountain landscapes and River Valley. **Amendment** Retain all sixteen families. Add Walt Disney Animation Studios’ Cloud Data Set as the volume benchmark under Q471.

### Q314 · How physically detailed should clouds become?

[R13 · Sky and cloud](Phase-6.7.4.md) · Codex · Integration 6.7.18

Explore density, altitude, humidity, vertical development, turbulent edges, internal shadows, multiple scattering, silver lining, precipitation, wind advection, erosion, formation, dissipation and terrain interaction.

**Approved** **All fourteen.**

### Q315 · Which volumetric representations should we investigate?

[R13 · Sky and cloud](Phase-6.7.4.md) · Codex · Integration 6.7.18

- Procedural density fields
- Three-dimensional noise
- Layered cloud volumes
- Sparse voxel grids
- Adaptive octrees
- Clipmaps
- Signed-distance acceleration
- Weather maps
- Precomputed lighting volumes
- Fluid-driven density
- Particle-derived volumes
- Hybrid representations

**Approved** **All twelve.** Prioritize representations that minimize memory and unnecessary ray marching.

### Q316 · Should clouds cast physically connected moving shadows?

[R13 · Sky and cloud](Phase-6.7.4.md) · Codex · Integration 6.7.18

A cloud passing over the valley should change illumination across the forest, river, waterfall, wildlife, underwater environment and camera exposure.

**Approved** **Absolutely.** This could make the entire valley feel significantly more alive.

### Q317 · Should we develop localized volumetric lighting for forest scenes?

[R13 · Sky and cloud](Phase-6.7.4.md) · Codex · Integration 6.7.18

Investigate:

- Sunlight penetrating branches
- Leaf-filtered light
- Moving sunbeams
- Dust and pollen
- Ground fog
- Moisture evaporating
- Volumetric shadows
- Light scattering through rain
- Layered canopy transmission
- Mist illuminated from behind

**Approved** **All ten**, with forest-floor cinematography as the primary benchmark.

### Q318 · Which weather conditions should River Valley support?

[R13 · Sky and cloud](Phase-6.7.4.md) · Codex · Integration 6.7.18

1. Clear morning
2. Golden hour
3. Midday
4. Overcast
5. Broken clouds
6. Light drizzle
7. Heavy rain
8. Thunderstorm
9. Post-rain sunlight
10. Morning fog
11. Dense valley mist
12. Strong wind
13. Sunset
14. Blue hour
15. Moonlight
16. Starlight
17. Snowfall
18. Frost
19. Snowmelt
20. Seasonal transitions

**Approved** **All twenty on the roadmap**, with the first production emphasis on daylight, broken clouds, post-rain conditions, golden hour and mist.

### Q319 · Should weather transitions occur continuously?

[R13 · Sky and cloud](Phase-6.7.4.md) · Codex · Integration 6.7.18

For example, begin with morning fog, allow sunlight to break through, expose dew-covered vegetation and gradually reveal the entire valley.

**Approved** **Yes.** Support accelerated environmental time alongside real-time weather evolution.

### Q320 · Should we investigate advanced atmospheric optical effects?

[R13 · Sky and cloud](Phase-6.7.4.md) · Codex · Integration 6.7.18

Rainbows, secondary rainbows, halos, sundogs, glories, cloud iridescence, light pillars, fogbows, heat shimmer and atmospheric mirages.

**Approved** **All ten as research studies**, prioritizing waterfall rainbows, mist scattering and heat shimmer.

### Q321 · Should the renderer adopt a physically calibrated exposure system?

[S09 · Audit scene-linear output](Phase-6.7.3.1.md) · Codex · Integration 6.7.18

Include aperture, shutter duration, ISO, exposure value, scene luminance, lens transmission, neutral-density filters and exposure compensation.

**Approved** **Absolutely.** Define calibration scenes for sunlight, shade, overcast conditions, interiors and underwater environments.

### Q322 · Should we separate physical lens opening from exposure control?

[S09 · Audit scene-linear output](Phase-6.7.3.1.md) · Codex · Integration 6.7.18

Allow physically linked settings while supporting neutral-density filters and explicit artistic exposure overrides.

**Approved** **Yes.** This would let us explore shallow depth of field in bright daylight without sacrificing highlight detail.

### Q323 · Which exposure modes should we support?

[S09 · Audit scene-linear output](Phase-6.7.3.1.md) · Codex · Integration 6.7.18

- Manual
- Aperture priority
- Shutter priority
- ISO priority
- Spot metering
- Center-weighted metering
- Evaluative metering
- Highlight protection
- Subject-aware exposure
- Eye-aware wildlife exposure
- Underwater exposure
- Director-authored exposure curves

**Approved** **All twelve**, with manual exposure as the baseline for matched comparisons.

### Q324 · Should exposure adaptation behave temporally?

[S09 · Audit scene-linear output](Phase-6.7.3.1.md) · Codex · Integration 6.7.18

Include different brightening and darkening speeds, hysteresis, adjustable response, highlight protection, subject priority and cut-aware transitions.

**Approved** **Yes.** Test forest-to-sunlight movement and underwater camera crossings for distracting exposure pumping.

### Q325 · Should we simulate physical sensor behavior?

[S09 · Audit scene-linear output](Phase-6.7.3.1.md) · Codex · Integration 6.7.18

1. Photon response
2. Shot noise
3. Read noise
4. Dark current
5. Full-well capacity
6. Saturation
7. Dynamic range
8. Channel sensitivity
9. Color filter arrays
10. Demosaicing
11. Optical low-pass filtering
12. Pixel pitch
13. Blooming
14. Fixed-pattern noise
15. Quantization
16. Highlight clipping

**Approved** **All sixteen as controllable experiments.** Keep sensor artifacts disabled during physical renderer validation.

### Q326 · Should we explore different photographic dynamic ranges?

[S09 · Audit scene-linear output](Phase-6.7.3.1.md) · Codex · Integration 6.7.18

Test simulated response profiles spanning 8, 10, 12, 14, 16, 18, 20 and 24 stops.

**Approved** **Yes.** Measure highlight retention, shadow separation, noise and color stability. Treat the higher ranges as synthetic research profiles.

### Q327 · Should we implement an end-to-end scene-linear color pipeline?

[S09 · Audit scene-linear output](Phase-6.7.3.1.md) · Codex · Integration 6.7.18

```text
Spectral or RGB light transport
              ↓
Scene-linear working space
              ↓
Physical exposure
              ↓
White balance
              ↓
Creative color adjustments
              ↓
Display rendering transform
              ↓
Output color encoding
              ↓
Video or image delivery
```

**Approved** **Absolutely.** Preserve unclipped floating-point scene data for reference evaluation.

### Q328 · Which color spaces should we investigate?

[S09 · Audit scene-linear output](Phase-6.7.3.1.md) · Codex · Integration 6.7.18

- Linear Rec.709
- sRGB
- Display P3
- DCI-P3
- Rec.2020
- ACEScg
- ACES2065-1
- ACEScct
- CIE XYZ
- CIE Lab
- Oklab
- Spectral representations

**Approved** **All twelve**, evaluating wide-gamut scene-linear working spaces independently from grading, measurement and delivery spaces.

### Q329 · Which display transforms should we compare?

[S09 · Audit scene-linear output](Phase-6.7.3.1.md) · Codex · Integration 6.7.18

| Transform | Purpose |
|---|---|
| Current EB AgX approximation | Existing control |
| Blender AgX through its color configuration | Matched Blender comparison |
| AgX variations | Photographic contrast studies |
| ACES 1.x | Established comparison |
| ACES 2.x | Alternative display rendering |
| Filmic | Historical comparison |
| Reinhard | Simple baseline |
| Hable | Filmic curve comparison |
| Neutral rendering | Material evaluation |
| Custom EB transform | Optimized natural imagery |
| HDR-specific rendering | Extended highlight delivery |

**Approved** **All eleven**, using identical scene-linear source images before deciding on the production default.

### Q330 · Should we integrate OpenColorIO?

[S09 · Audit scene-linear output](Phase-6.7.3.1.md) · Codex · Integration 6.7.18

Investigate shared color configurations across Blender, EB Engine, offline image processing and professional grading software.

**Approved** **Yes.** Evaluate generated Metal transforms and lookup tables against CPU reference results, with versioned configurations.

### Q331 · Should we establish comprehensive color calibration tests?

[S09 · Audit scene-linear output](Phase-6.7.3.1.md) · Codex · Integration 6.7.18

Include:

1. ColorChecker-style reference charts
2. Neutral gray cards
3. White reference
4. Black reference
5. Exposure ramps
6. Saturated color ramps
7. Skin-independent biological pigments
8. Green foliage
9. Blue sky
10. Turquoise water
11. Purple lupine
12. White feathers
13. Dark wet rock
14. Specular highlights
15. Sunset gradients
16. Underwater color attenuation

**Approved** **All sixteen**, with numerical color measurements and matched visual comparisons.

### Q332 · Should we investigate automatic and physical white balance?

[S09 · Audit scene-linear output](Phase-6.7.3.1.md) · Codex · Integration 6.7.18

Support correlated color temperature, tint, measured illuminants, chromatic adaptation, mixed lighting, manual reference cards and camera-specific response.

**Approved** **Yes.** Preserve natural differences between sunlight, shade, atmospheric light and underwater illumination.

### Q333 · Should we explore spectral rendering beyond material studies?

[S09 · Audit scene-linear output](Phase-6.7.3.1.md) · Codex · Integration 6.7.18

Investigate:

- Spectral sunlight
- Atmospheric scattering
- Plant pigments
- Flower pigmentation
- Water absorption
- Fish iridescence
- Butterfly wings
- Feather coloration
- Lens dispersion
- Rainbow formation
- Camera sensor response
- Metamerism

**Approved** **All twelve**, with full spectral references and optimized RGB approximations for production.

### Q334 · How many wavelength samples should we investigate?

[S09 · Audit scene-linear output](Phase-6.7.3.1.md) · Codex · Integration 6.7.18

Compare RGB against 4, 6, 8, 12, 16, 24, 32, 48, 64 and higher-resolution spectral approaches, including stochastic hero-wavelength sampling.

**Approved** **Yes.** Use convergence measurements to determine which effects benefit visibly from spectral transport.

### Q335 · Should we build professional grading controls into the engine?

[S09 · Audit scene-linear output](Phase-6.7.3.1.md) · Codex · Integration 6.7.18

1. Exposure
2. Contrast
3. Lift
4. Gamma
5. Gain
6. Offset
7. Saturation
8. Vibrance
9. Temperature
10. Tint
11. Tone curves
12. RGB curves
13. Hue versus hue
14. Hue versus saturation
15. Hue versus luminance
16. Shadow color
17. Midtone color
18. Highlight color
19. Gamut compression
20. Selective color adjustments
21. Power windows
22. Object-based masks
23. Depth-based grading
24. LUT import and export

**Approved** **All 24**, staged for the future editor while defining the underlying rendering interfaces now.

### Q336 · Should we develop original photographic looks?

[S09 · Audit scene-linear output](Phase-6.7.3.1.md) · Codex · Integration 6.7.18

- Natural documentary
- Neutral scientific
- Large-format landscape
- Soft morning light
- Rich forest greens
- Alpine clarity
- Golden-hour warmth
- Moody overcast
- Underwater natural
- High-speed wildlife
- Vintage photographic
- Cinematic film print

**Approved** **All twelve**, keeping the original scene-linear source available for independent evaluation.

### Q337 · Should we investigate film-emulation characteristics?

[S09 · Audit scene-linear output](Phase-6.7.3.1.md) · Codex · Integration 6.7.18

Grain, halation, highlight bloom, color crossover, density response, dye behavior, film weave, gate movement, contrast curves and print emulation.

**Approved** **Yes**, as optional creative treatments after our physically neutral image is established.

### Q338 · Which delivery formats should EB Engine support?

[S17 · Qualify and hand off](Phase-6.7.3.1.md) · Independent review + Codex · Integration 6.7.18

| Format | Application |
|---|---|
| H.264 8-bit | Existing benchmark |
| HEVC 8-bit | Efficient delivery |
| HEVC 10-bit | Higher-precision delivery |
| ProRes 422 | Editing |
| ProRes 422 HQ | Professional master |
| ProRes 4444 | High-quality compositing |
| ProRes 4444 XQ | Extended mastering studies |
| OpenEXR half | Scene-linear production |
| OpenEXR float | Reference rendering |
| Multilayer OpenEXR | Compositing |
| TIFF 16-bit | Photography |
| PNG 16-bit | High-quality stills |

**Approved** **All twelve**, subject to available encoders, storage and measured system performance.

### Q339 · Should we establish separate SDR and HDR mastering pipelines?

[S17 · Qualify and hand off](Phase-6.7.3.1.md) · Independent review + Codex · Integration 6.7.18

- Rec.709 SDR
- Display P3 photography
- Rec.2020 container studies
- HDR10/PQ
- HLG
- Extended dynamic range previews
- Scene-linear archival masters

**Approved** **All seven.** Preserve the existing Rec.709 export as the primary qualification benchmark while separately qualifying HDR output.

### Q340 · Should we use your MacBook Pro display for HDR studies?

[S17 · Qualify and hand off](Phase-6.7.3.1.md) · Independent review + Codex · Integration 6.7.18

Investigate native extended-dynamic-range previews, highlight visibility, shadow detail, display configuration and consistency across supported playback applications.

**Approved** **Yes.** Verify the actual display settings and rendering behavior during implementation. Use external calibrated references when available for mastering decisions.

### Q341 · Should we build professional monitoring tools?

[S17 · Qualify and hand off](Phase-6.7.3.1.md) · Independent review + Codex · Integration 6.7.18

- Waveform
- RGB parade
- Vectorscope
- Histogram
- False color
- Zebra exposure
- Highlight clipping
- Shadow clipping
- Gamut warnings
- Focus peaking
- Depth visualization
- Motion-vector visualization
- Luminance heatmaps
- HDR peak measurements
- Exposure differences
- Color-difference maps

**Approved** **All sixteen**, integrated into our diagnostic review tools.

### Q342 · Should we explicitly test consistency between applications?

[S17 · Qualify and hand off](Phase-6.7.3.1.md) · Independent review + Codex · Integration 6.7.18

Compare native EB Engine, QuickTime Player, macOS Preview, Blender, browser playback, DaVinci Resolve and other available professional tools.

**Approved** **Yes.** Measure decoded pixel values, transfer functions, color metadata and actual display appearance separately.

### Q343 · Should we initially allocate ten additional seconds to cinematography and atmospheric improvements?

[R19 · Optimize and bound](Phase-6.7.4.md) · Codex · Integration 6.7.18

| Improvement | Initial additional target |
|---|---:|
| Lens and focus | 2s |
| Motion integration | 3s |
| Atmospheric improvements | 3s |
| Color and output | 2s |
| **Total** | **10s** |

This would leave approximately **10.92 seconds of contingency**, assuming all earlier allocations hold.

**Approved** **Yes, as an initial stress target.** Pursue shared sampling, replacement of existing work and recovered performance before consuming the reserve. Round 9 should reconsider the complete budget because this margin is too narrow for comfortable qualification. **Amendment** Historical estimate only. Q423 and Q495 govern the combined budget.

### Q344 · Which optimization approaches should we investigate?

[R19 · Optimize and bound](Phase-6.7.4.md) · Codex · Integration 6.7.18

1. Combined aperture and temporal sampling
2. Low-discrepancy sequences
3. Blue-noise sampling
4. Adaptive lens sampling
5. Focus-aware ray allocation
6. Motion-aware sampling
7. Lens lookup tables
8. Precomputed optical responses
9. Atmospheric lookup tables
10. Cached sky illumination
11. Sparse volume sampling
12. Adaptive ray marching
13. Empty-space skipping
14. Early transmittance termination
15. Temporal cloud reconstruction
16. Mixed-precision rendering
17. Fused color operations
18. Three-dimensional color lookup tables
19. GPU-native color conversion
20. Hardware-assisted encoding
21. Asynchronous frame delivery
22. Persistent render resources
23. Shared camera-path analysis
24. Shot-specific specialization

**Approved** **All 24**, measuring total wall-clock savings and visual consequences.

### Q345 · Should we establish a separate memory budget for photographic rendering?

[R19 · Optimize and bound](Phase-6.7.4.md) · Codex · Integration 6.7.18

| Resource | Experimental target |
|---|---:|
| Atmospheric lookup tables | 16–64 MB |
| Volumetric working memory | 64–256 MB |
| Lens profiles | 8–64 MB |
| Motion and optical data | 32–128 MB |
| Color transforms | 4–32 MB |

**Approved** **Yes.** Share existing frame, motion and reconstruction buffers wherever possible. Maintain the overall production memory constraint established previously.

### Q346 · Should we prioritize photographic improvements that can replace existing calculations?

[R19 · Optimize and bound](Phase-6.7.4.md) · Codex · Integration 6.7.18

Examples include replacing the current haze, combining existing aperture samples with shutter sampling, consolidating vignetting and integrating calibrated color transforms into the existing output pass.

**Approved** **Absolutely.** I would pursue these before adding independent expensive passes.

### Q347 · Should we develop 40 dedicated photographic benchmarks?

[R28 · Showcase](Phase-6.7.4.md) · Codex · Integration 6.7.18

| Group | Studies |
|---|---|
| Lens | Distortion grid, optical resolution, bokeh, flare |
| Focus | Rack focus, foreground occlusion, moving subject, macro |
| Motion | Flying eagle, waterfall, insect wings, camera pan |
| Atmosphere | Clear valley, mountain haze, sunrise, twilight |
| Volumes | Forest beams, waterfall mist, cloud shadows, fog |
| Exposure | Sun to shade, underwater crossing, backlighting, bright reflections |
| Color | Neutral chart, foliage, flower pigmentation, sunset |
| HDR | Sun highlights, wet rock, water glints, shadow recovery |
| Cinematography | Drone descent, telephoto tracking, macro rail, underwater pursuit |
| Delivery | SDR, HDR, professional master, scene-linear reference |

**Approved** **All forty.**

### Q348 · Should we establish a photographic quality scorecard?

[R28 · Showcase](Phase-6.7.4.md) · Codex · Integration 6.7.18

Evaluate:

1. Composition
2. Perspective
3. Lens behavior
4. Focus accuracy
5. Bokeh
6. Motion authenticity
7. Atmospheric depth
8. Lighting plausibility
9. Highlight retention
10. Shadow detail
11. Color accuracy
12. Color continuity
13. Dynamic range
14. Temporal stability
15. Optical artifacts
16. Image sharpness
17. Fine-detail preservation
18. Natural variation
19. Perceived realism
20. Similarity to real photography

**Approved** **All twenty**, separating measurable technical accuracy from subjective photographic preference.

### Q349 · Should each milestone receive a photographic comparison ladder?

[R28 · Showcase](Phase-6.7.4.md) · Codex · Integration 6.7.18

| Stage | Image |
|---|---|
| 1 | Current 6.7.3 |
| 2 | Unprocessed scene-linear visualization |
| 3 | Corrected physical exposure |
| 4 | Calibrated camera |
| 5 | Physical depth of field |
| 6 | Physical shutter |
| 7 | Atmospheric scattering |
| 8 | Volumetric weather |
| 9 | Improved light transport |
| 10 | Lens characteristics |
| 11 | Calibrated color transform |
| 12 | Documentary grade |
| 13 | Cinematic grade |
| 14 | Maximum-quality reference |
| 15 | Real photographic reference |

**Approved** **All fifteen**, with synchronized videos, crops, measurements and benchmarks.

### Q350 · Should we create ten signature cinematography sequences?

[R28 · Showcase](Phase-6.7.4.md) · Codex · Integration 6.7.18

| Sequence | Primary study |
|---|---|
| **First Light** | Sunrise emerging over mountain ridges |
| **Above the Canopy** | Large-format aerial descent through clouds |
| **Through the Forest** | Moving sunlight, vegetation and atmospheric depth |
| **A World Within** | Extreme macro journey across moss and dew |
| **The Pollinator** | Bee approaching a lupine with controlled focus |
| **Liquid Glass** | Wet granite, moving reflections and polarization |
| **The Descent** | Continuous waterfall and underwater camera movement |
| **Beneath the Surface** | Trout, moving caustics and underwater optics |
| **The Pursuit** | Telephoto eagle tracking and high-speed action |
| **Last Light** | Sunset, atmospheric layering and twilight |

**Approved** **All ten**, built from our shared environments and reusable assets.

### Q351 · Should we conduct blind photographic realism reviews?

[R28 · Showcase](Phase-6.7.4.md) · Codex · Integration 6.7.18

Present real photographs, existing renders, improved production renders and maximum-quality references without identifying them initially.

Evaluate which details reveal the synthetic image, how quickly reviewers identify it and which changes improve credibility.

**Approved** **Absolutely.** This would give us a valuable external check on whether our technical improvements are producing meaningful visual progress.

## Round 9

### Q352 · How aggressively should we pursue export optimization?

[S15 · Combine winners](Phase-6.7.3.1.md) · Codex

- **A.** Recover consistent sub-11-minute exports
- **B.** Consistent sub-10-minute exports
- **C.** Consistent sub-9-minute exports
- **D.** Consistent sub-8-minute exports
- **E.** Investigate six-to-seven-minute exports
- **F.** Determine the absolute hardware performance ceiling

**Approved** **I recommend B–F**, prioritizing C, pursuing D aggressively and treating E–F as research.

### Q353 · Should we optimize the current Phase 6.7.3 visual quality first?

[S15 · Combine winners](Phase-6.7.3.1.md) · Codex

Maintain the current geometry, physical materials, native resolution, camera paths, animation, samples and output quality while developing the first optimization candidates.

**Approved** **Absolutely.** Establish a trustworthy optimized foundation before introducing additional realism.

### Q354 · Should we maintain separate optimization categories?

[S15 · Combine winners](Phase-6.7.3.1.md) · Codex

| Category | Qualification |
|---|---|
| Exact | Identical decoded or intermediate results where applicable |
| Numerically equivalent | Differences within documented numerical tolerances |
| Perceptually equivalent | No meaningful visible degradation in stills or motion |
| Improved efficiency | Better visual quality at the same cost |
| Experimental | Potentially valuable trade-offs requiring review |

**Approved** **All five.** Keep their evidence separate so we know exactly how performance was recovered.

### Q355 · Should we establish multiple renderer performance profiles?

[S15 · Combine winners](Phase-6.7.3.1.md) · Codex

| Profile | Target for 60-second film |
|---|---:|
| Interactive | Responsive viewport |
| Draft | Under 1 minute |
| Preview | Under 3 minutes |
| High preview | Under 5 minutes |
| Optimized | 8–10 minutes |
| Production | Under 15 minutes |
| Cinematic | Under 30 minutes |
| Ultra | Under 55 minutes |
| Reference | Unrestricted |

**Approved** **All nine**, retaining the 15-minute production profile as our primary quality objective.

### Q356 · Should the optimized and photorealistic profiles remain independently available?

[S15 · Combine winners](Phase-6.7.3.1.md) · Codex

For example, retain a nine-minute renderer for rapid production even after introducing a substantially more realistic 15-minute profile.

**Approved** **Yes.** Every substantial performance improvement should remain reusable.

### Q357 · Should we establish a stricter internal production target?

[S15 · Combine winners](Phase-6.7.3.1.md) · Codex

- 15:00 — qualification ceiling
- 14:30 — minimum operational reserve
- 14:00 — preferred production target
- 13:30 — additional safety margin

**Approved** **Target 14:00 internally**, with three consecutive cold exports below 15 minutes required for production qualification.

### Q358 · Should we build dedicated performance instrumentation into EB Engine?

[S03 · Profile normal execution](Phase-6.7.3.1.md) · Codex

I would like to measure:

1. CPU preparation
2. Command encoding
3. Pipeline creation
4. Resource loading
5. Geometry processing
6. Vertex shading
7. Fragment shading
8. Depth testing
9. Visibility determination
10. Shadow rendering
11. Reflection rendering
12. Indirect illumination
13. Ray intersections
14. Material evaluation
15. Ambient occlusion
16. Water optics
17. Volumetric rendering
18. Surface reconstruction
19. Denoising
20. Temporal reconstruction
21. Tone mapping
22. GPU transfers
23. Video encoding
24. Disk activity

**Approved** **All 24**, including separate diagnostic and production timing modes.

### Q359 · Should we investigate Apple's native profiling tools extensively?

[S03 · Profile normal execution](Phase-6.7.3.1.md) · Codex

Use available capabilities from:

- Xcode GPU Frame Capture
- Metal System Trace
- Instruments
- GPU counters
- Shader profiling
- Memory allocation tracking
- CPU sampling
- Thread-state analysis
- Energy diagnostics
- Thermal monitoring
- Disk instrumentation
- VideoToolbox diagnostics

**Approved** **All twelve**, recording which measurements are actually supported on your M1 Pro.

### Q360 · Should we classify every significant workload by its bottleneck?

[S03 · Profile normal execution](Phase-6.7.3.1.md) · Codex

- Arithmetic throughput
- Memory bandwidth
- Texture sampling
- Geometry throughput
- Fragment processing
- Register pressure
- Occupancy
- Divergent execution
- Synchronization
- CPU submission
- Resource contention
- Ray traversal
- Encoder throughput
- Storage

**Approved** **All fourteen.** Require a measured explanation for significant optimization decisions.

### Q361 · Should we generate a full performance map of River Valley?

[S03 · Profile normal execution](Phase-6.7.3.1.md) · Codex

Every frame should be traceable to its scene, camera position, visible geometry, rendering features, GPU duration, memory usage and expensive passes.

**Approved** **Absolutely.** Identify expensive portions within a shot instead of treating every frame equally.

### Q362 · Should we investigate performance variability?

[S03 · Profile normal execution](Phase-6.7.3.1.md) · Codex

Our Phase 6.7.1 trials ranged from approximately nine to twelve minutes across different configurations and conditions.

Track:

- Background applications
- Available memory
- Swap growth
- Thermal state
- Power source
- GPU contention
- CPU contention
- Driver caches
- File-system caches
- Build configuration
- Execution order
- Sustained workload duration

**Approved** **All twelve**, using controlled, repeatable conditions without closing your applications or changing system settings without permission.

### Q363 · How open should we be to another substantial renderer architecture redesign?

[S12 · Geometry and shading](Phase-6.7.3.1.md) · Codex

- **A.** Optimize existing shaders
- **B.** Refactor expensive passes
- **C.** Redesign geometry submission
- **D.** Redesign the frame graph
- **E.** Introduce alternative rendering pipelines
- **F.** Replace the underlying production architecture if evidence supports it

**Approved** **A–F**, preserving the existing renderer as a reproducible control.

### Q364 · Which rendering architectures should we benchmark?

[S12 · Geometry and shading](Phase-6.7.3.1.md) · Codex

| Architecture | Primary opportunity |
|---|---|
| Forward rendering | Existing control |
| Forward+ | Spatial lighting organization |
| Deferred rendering | Separate geometry and shading |
| Visibility buffer | Compact visible-surface information |
| Tile-based deferred rendering | On-chip data reuse |
| Clustered rendering | Localized processing |
| Deferred material evaluation | Avoid unnecessary shading |
| Compute-based shading | Specialized work scheduling |
| Hybrid raster and ray tracing | Selective physical transport |
| Wavefront path tracing | Organized ray workloads |
| Megakernel path tracing | Reduced dispatch overhead |
| Adaptive hybrid architecture | Shot-dependent execution |

**Approved** **All twelve**, prioritizing visibility buffers, tile-local processing and hybrid rasterization.

### Q365 · Should we investigate separating visibility sampling from shading sampling?

[S12 · Geometry and shading](Phase-6.7.3.1.md) · Codex

For example, evaluate:

```text
22 visibility samples
          ↓
Identify shared surfaces
          ↓
Evaluate expensive materials selectively
          ↓
Reuse validated lighting
          ↓
Reconstruct final 22-sample image
```

**Approved** **Absolutely.** This is one of my highest-priority experiments.

Protect silhouettes, fine vegetation, glossy highlights, transparency, disocclusion and depth of field.

### Q366 · Should we investigate shading each visible surface at different rates?

[S12 · Geometry and shading](Phase-6.7.3.1.md) · Codex

- Once per sample
- Once per pixel
- Once per visible surface within a pixel
- Once per small pixel neighborhood
- Once per stable surface region
- Once per frame
- Once per object
- Once per reusable material-space region

**Approved** **All eight where valid**, with strict comparison against the full-sampling reference.

### Q367 · Should we investigate visibility-buffer rendering for exceptionally dense geometry?

[S12 · Geometry and shading](Phase-6.7.3.1.md) · Codex

Store compact primitive identifiers, barycentric coordinates, depth, material references and motion information before expensive surface evaluation.

**Approved** **Yes.** This could become particularly useful as we introduce scanned rocks, millions of leaves, feathers and detailed wildlife.

### Q368 · Should we restructure the existing water and scene resolve pass?

[S11 · Remove redundant work](Phase-6.7.3.1.md) · Codex

Break its responsibilities into independently measurable components:

- Sky
- Background
- Ambient occlusion
- Contact illumination
- Reflections
- Refraction
- Water optics
- Underwater optics
- Foam
- Caustics
- Volumetric spray
- Atmospheric integration
- Sample accumulation

**Approved** **Yes.** Benchmark specialized, fused and selectively dispatched variants.

### Q369 · Should we eliminate unnecessary full-screen work?

[S11 · Remove redundant work](Phase-6.7.3.1.md) · Codex

Investigate classified tiles for:

- Sky
- Opaque terrain
- Vegetation
- Water
- Underwater regions
- Wildlife
- Transparent surfaces
- Volumes
- High-frequency boundaries
- Empty regions

**Approved** **All ten.** Avoid performing expensive water or volumetric calculations where they cannot affect the final image.

### Q370 · Should we investigate rendering static and dynamic content independently?

[S11 · Remove redundant work](Phase-6.7.3.1.md) · Codex

Separate persistent terrain, static rocks, slowly moving vegetation, animated wildlife, fluid surfaces, particles and atmospheric effects.

**Approved** **Absolutely.** Reuse only information that remains valid for the current camera, lighting and visibility.

### Q371 · Should we design specifically around the M1 Pro's GPU architecture?

[S13 · Metal residency and scheduling](Phase-6.7.3.1.md) · Codex

Explore:

- Tile-based rendering
- Unified memory
- Memoryless attachments
- Tile-local processing
- Attachment load and store actions
- Render-pass fusion
- SIMD-group operations
- Threadgroup memory
- GPU-driven command generation
- Asynchronous command submission
- Specialized Metal pipelines
- Hardware video encoding

**Approved** **All twelve**, verifying feature availability and profiling actual performance.

### Q372 · How deeply should we investigate tile memory?

[S13 · Metal residency and scheduling](Phase-6.7.3.1.md) · Codex

Experiment with tile dimensions, attachment formats, intermediate data, depth reuse, local accumulation, lighting reuse, sample resolution and tile-specific scheduling.

**Approved** **As deeply as practical.** Reducing intermediate memory traffic is a major research priority.

### Q373 · Should we investigate custom texture and intermediate-buffer formats?

[S13 · Metal residency and scheduling](Phase-6.7.3.1.md) · Codex

| Format | Potential application |
|---|---|
| 8-bit normalized | Masks |
| 10-bit packed | Selected display and directional data |
| 16-bit normalized | High-precision attributes |
| FP16 | Lighting and shading |
| FP32 | Sensitive physical calculations |
| Packed normals | Geometry buffers |
| Quantized positions | Local geometry |
| Shared-exponent RGB | Selected HDR data |
| Compressed textures | Large asset collections |
| Sparse representations | Localized volumes |

**Approved** **All ten**, requiring precision and image-quality verification for each change.

### Q374 · Should we aggressively investigate mixed precision?

[S13 · Metal residency and scheduling](Phase-6.7.3.1.md) · Codex

Use lower precision selectively for intermediate colors, texture coordinates, material parameters, normals, lighting and atmospheric calculations.

Preserve higher precision for geometry where necessary, transformations, sensitive intersections, simulation stability, reference measurements and accumulation.

**Approved** **Yes.** Produce numerical error maps and test pathological scenes.

### Q375 · Should we investigate shader specialization?

[S13 · Metal residency and scheduling](Phase-6.7.3.1.md) · Codex

Generate optimized variants based on:

1. Material family
2. Geometry family
3. Camera location
4. Underwater state
5. Water visibility
6. Lighting conditions
7. Atmospheric conditions
8. Reflection requirements
9. Shadow requirements
10. Motion requirements
11. Lens configuration
12. Path-tracing requirements
13. Sample count
14. Output quality

**Approved** **All fourteen**, limiting variant growth and measuring compilation overhead.

### Q376 · Should we optimize individual shaders at the instruction level?

[S13 · Metal residency and scheduling](Phase-6.7.3.1.md) · Codex

Investigate:

- Branch divergence
- Register pressure
- Redundant calculations
- Vectorization
- Texture-fetch locality
- Mathematical simplification
- Reciprocal reuse
- Trigonometric approximations
- Lookup tables
- Constant folding
- Loop restructuring
- Function specialization
- Arithmetic precision
- Early exits
- Derivative reuse
- Instruction scheduling

**Approved** **All sixteen**, beginning with the most expensive geometry and resolve shaders.

### Q377 · Should we investigate multiple command-submission strategies?

[S13 · Metal residency and scheduling](Phase-6.7.3.1.md) · Codex

Test one, two, three, four, six and eight samples per batch, different pending-command limits and different resource-buffer counts.

**Approved** **Yes.** Compare these against our current two-sample batching and three-pending-submission configuration.

### Q378 · Should we investigate GPU-driven rendering?

[S13 · Metal residency and scheduling](Phase-6.7.3.1.md) · Codex

Include indirect command buffers, GPU-generated work lists, GPU visibility determination, material sorting, compacted ray queues, dynamic dispatch and asynchronous preparation.

**Approved** **Absolutely.** Evaluate CPU and GPU costs together.

### Q379 · Should we explore specialized use of the M1 Pro's different processing resources?

[S13 · Metal residency and scheduling](Phase-6.7.3.1.md) · Codex

| Resource | Proposed responsibility |
|---|---|
| GPU | Rendering, intersections, simulation and reconstruction |
| Performance CPU cores | Complex scene preparation and serial work |
| Efficiency CPU cores | Background-friendly preparation where appropriate |
| Neural Engine | Compatible inference experiments |
| Media engines | Supported video encoding |
| Unified memory | Shared working data |

**Approved** **Yes.** Measure resource competition and scheduling overhead before assigning production responsibilities.

### Q380 · Should we develop a virtualized geometry system?

[R02 · Metal intersections](Phase-6.7.4.md) · Codex

Allow highly detailed source assets to remain available while generating and loading the required visible representation.

**Approved** **Absolutely.** I consider this essential for our longer-term photogrammetry objectives.

### Q381 · Which geometry optimization approaches should we benchmark?

[R02 · Metal intersections](Phase-6.7.4.md) · Codex

1. Instancing
2. Hierarchical instancing
3. Mesh clustering
4. Meshlets
5. GPU frustum culling
6. Hierarchical depth culling
7. Occlusion culling
8. Backface-cone culling
9. Screen-space error metrics
10. Continuous level of detail
11. Adaptive subdivision
12. Displacement tessellation
13. Geometry compression
14. Quantized vertex attributes
15. Procedural geometry generation
16. Distant impostors
17. Hierarchical proxy meshes
18. Camera-path streaming
19. Ray-specific geometry
20. Shared acceleration structures

**Approved** **All twenty**, prioritizing approaches that preserve silhouettes and eliminate visible transitions.

### Q382 · Should we measure geometry by multiple independent counts?

[R02 · Metal intersections](Phase-6.7.4.md) · Codex

- Source triangles
- Resident triangles
- Submitted triangles
- Visible triangles
- Shaded triangles
- Ray-intersection primitives
- Generated procedural primitives
- Represented environmental detail

**Approved** **Yes.** This will help us understand whether a billion-triangle environment is actually efficient.

### Q383 · Should geometry detail depend on transport contribution?

[R02 · Metal intersections](Phase-6.7.4.md) · Codex

A distant tree may occupy very few directly visible pixels while creating an important shadow or reflection.

**Approved** **Absolutely.** Consider direct visibility, reflection, refraction, shadows, indirect illumination and upcoming camera positions.

### Q384 · Should we investigate whole-shot geometry preparation?

[R02 · Metal intersections](Phase-6.7.4.md) · Codex

Use the known camera path to predict:

- Upcoming visible regions
- Required texture detail
- Future geometry
- Reflection visibility
- Shadow contributors
- Disocclusion
- Simulation regions
- Acceleration-structure requirements
- Memory residency
- Streaming deadlines

**Approved** **All ten.** Keep arbitrary camera movement supported independently.

### Q385 · Should we benchmark different acceleration-structure strategies?

[R02 · Metal intersections](Phase-6.7.4.md) · Codex

Static versus dynamic structures, compaction, refitting, rebuilding, hierarchical instancing, spatial subdivision, material grouping, geometry proxies, selective updates and camera-region structures.

**Approved** **All ten.** Measure construction, update, traversal and memory costs.

### Q386 · Should we replace fixed per-shot sample counts with an adaptive sampling budget?

[S14 · Adaptive effort](Phase-6.7.3.1.md) · Codex · Integration 6.7.5

Current allocation:

```text
Valley       8
Canopy       8
Forest      10
Lupine      22
River       10
Waterfall   10
Flight      12
Sunset       9
```

Investigate individual budgets for pixels, tiles, materials, objects, lighting paths, frames and entire shots.

**Approved** **Yes.** Preserve these fixed counts as the control and establish quality floors before reducing work.

### Q387 · Which adaptive sampling inputs should we investigate?

[S14 · Adaptive effort](Phase-6.7.3.1.md) · Codex · Integration 6.7.5

1. Variance
2. Temporal error
3. Depth discontinuities
4. Normal discontinuities
5. Material roughness
6. Specular intensity
7. Reflection complexity
8. Refraction complexity
9. Transparency
10. Motion
11. Lens blur
12. Focus
13. Fine geometry
14. Wildlife importance
15. Facial and eye visibility
16. Volumetric density
17. Shadow complexity
18. Caustic intensity
19. Reconstruction confidence
20. Expected visual contribution

**Approved** **All twenty.**

### Q388 · Should we investigate a film-wide ray budget?

[S14 · Adaptive effort](Phase-6.7.3.1.md) · Codex · Integration 6.7.5

Instead of assuming every frame deserves the same amount of work, allocate additional rays to difficult scenes and reduce unnecessary work in simpler regions.

**Approved** **Absolutely.** Keep each frame above a minimum quality threshold and prevent visible changes in noise or detail.

### Q389 · Should we benchmark total ray throughput?

[R16 · Execution architecture](Phase-6.7.4.md) · Codex · Integration 6.7.5

Measure separate throughput for:

- Primary rays
- Shadow rays
- Diffuse rays
- Glossy rays
- Transmission rays
- Water rays
- Caustic rays
- Volume rays
- Hair and feather rays
- Lens rays

**Approved** **All ten.** Record throughput alongside actual scene complexity, convergence and image quality.

### Q390 · Should we aggressively investigate ray coherence?

[R16 · Execution architecture](Phase-6.7.4.md) · Codex · Integration 6.7.5

Compare sorting and compaction by:

- Direction
- Spatial origin
- Material
- Bounce depth
- Ray type
- Surface roughness
- Geometry region
- Expected traversal cost

**Approved** **Yes.** Require sorting benefits to exceed the cost of reorganizing the work.

### Q391 · Should we develop adaptive path termination?

[R16 · Execution architecture](Phase-6.7.4.md) · Codex · Integration 6.7.5

Investigate Russian roulette, contribution estimates, throughput thresholds, per-material depth allocation, visibility confidence and temporal confidence.

**Approved** **Yes.** Keep unbiased reference configurations separate from biased production approximations.

### Q392 · Should we explore a full-path-tracing performance challenge?

[R27 · Full-path feasibility](Phase-6.7.4.md) · Codex · Integration 6.7.5

Determine the highest-quality fully path-traced result your M1 Pro can produce within:

| Time | Experiment |
|---|---|
| 1 minute | Selected frame |
| 5 minutes | Reference frame or short sequence |
| 10 minutes | Optimized sequence |
| 15 minutes | Full-film feasibility |
| 30 minutes | Cinematic feasibility |
| 55 minutes | Extended production |
| Unlimited | Reference |

**Approved** **All seven.** Report the actual achieved resolution, samples, bounce count, reconstruction and convergence.

### Q393 · Should we investigate accelerated indirect illumination?

[R26 · Hybrid trials](Phase-6.7.4.md) · Codex · Integration 6.7.5

- Irradiance probes
- Adaptive probe placement
- Radiance caches
- Surface-space caches
- Directional light caches
- Screen-space reuse
- World-space reuse
- Temporal reservoirs
- Spatial reservoirs
- Path guiding
- Light trees
- Photon reuse
- Neural radiance approximations
- Hybrid baked and dynamic illumination

**Approved** **All fourteen**, with rigorous invalidation and dynamic wildlife, vegetation and water tests.

### Q394 · Should we investigate recovering performance through better reconstruction?

[R17 · Reconstruction](Phase-6.7.4.md) · Codex · Integration 6.7.5

Explore whether lower-cost secondary lighting or selected shading samples can achieve equivalent or better quality through reconstruction.

**Approved** **Absolutely.** Preserve native 4K production geometry and independently label reconstructed alternatives.

### Q395 · Which reconstruction technologies should we benchmark?

[R17 · Reconstruction](Phase-6.7.4.md) · Codex · Integration 6.7.5

1. Spatial filtering
2. Temporal antialiasing
3. Temporal supersampling
4. Motion-compensated accumulation
5. Variance-guided filtering
6. À-trous filtering
7. Bilateral filtering
8. Frequency-separated reconstruction
9. Material-aware reconstruction
10. Optical flow
11. Forward and backward temporal reconstruction
12. MetalFX where supported
13. Open Image Denoise
14. Core ML models
15. Custom Metal neural inference
16. Hybrid reconstruction

**Approved** **All sixteen**, evaluating complete sequences and difficult disocclusions.

### Q396 · Should we investigate training our own nature-specific denoiser?

[R17 · Reconstruction](Phase-6.7.4.md) · Codex · Integration 6.7.5

Potential training subjects:

- Forests
- Individual leaves
- Grass
- Moss
- Wet rock
- Water
- Waterfalls
- Foam
- Animal fur
- Feathers
- Fish scales
- Insects
- Volumetric clouds
- Atmospheric haze
- Underwater caustics
- Macro photography

**Approved** **Yes, as a longer-term research direction.** Begin with existing methods and generate matched noisy and converged reference data locally.

### Q397 · Should we pursue Neural Engine acceleration?

[R17 · Reconstruction](Phase-6.7.4.md) · Codex · Integration 6.7.5

Test compatible models for denoising, confidence prediction, reconstruction, deformation, sample allocation and optical approximation.

**Approved** **Yes.** Your M1 Pro's 16-core Neural Engine makes this worth investigating. Measure actual execution placement, conversion overhead, memory and end-to-end performance.

### Q398 · Should we establish a strict prohibition against invented image detail in production reconstruction?

[R17 · Reconstruction](Phase-6.7.4.md) · Codex · Integration 6.7.5

For example, a denoiser should preserve the actual feather, scale, flower and rock structure represented by the scene.

**Approved** **Absolutely.** Reject hallucinated structures, altered markings, disappearing geometry, unstable textures and artificial sharpening.

### Q399 · Should we investigate offline reconstruction using future frames?

[R17 · Reconstruction](Phase-6.7.4.md) · Codex · Integration 6.7.5

Because we're rendering an export, we can potentially use frames before and after the current frame to improve confidence and stability.

**Approved** **Yes.** Benchmark short rolling windows and larger shot-based reconstruction, including dependency, storage and resume costs.

### Q400 · Should we distinguish reusable world preparation from film-dependent simulation?

[R19 · Optimize and bound](Phase-6.7.4.md) · Codex

| Reusable preparation | Film-dependent work |
|---|---|
| Imported assets | Animated wildlife |
| Static terrain | Shot-specific fluids |
| Tree generation | Camera-dependent refinement |
| Material compilation | Dynamic lighting |
| Lens profiles | Moving shadows |
| Static spatial structures | Temporal reconstruction |

**Approved** **Yes.** Record both costs independently and include all required film-dependent work in official cold timing.

### Q401 · Should we investigate running different simulations concurrently?

[R19 · Optimize and bound](Phase-6.7.4.md) · Codex

For example, prepare upcoming fish motion while the GPU renders a forest shot, or calculate camera trajectories during simulation initialization.

**Approved** **Yes.** Benchmark actual contention carefully. Our previous prepare-ahead experiment failed to establish consistent performance improvements.

### Q402 · Should we develop simulation importance maps?

[R19 · Optimize and bound](Phase-6.7.4.md) · Codex

Allocate simulation accuracy according to camera proximity, reflection visibility, causal influence, upcoming interactions, motion, shadow contribution and required physical stability.

**Approved** **Absolutely.** Protect off-camera events that influence visible results.

### Q403 · Should we investigate reusable simulation compression?

[R19 · Optimize and bound](Phase-6.7.4.md) · Codex

- Quantized velocities
- Compressed positions
- Delta encoding
- Sparse state changes
- Hierarchical grids
- Variable-rate recording
- Keyframes
- Deterministic replay
- Procedural regeneration
- Surface-only caches
- Particle clustering
- Lossless compression

**Approved** **All twelve**, measuring physical error, visual error, decode cost and determinism.

### Q404 · Should simulation checkpoints support arbitrary recovery?

[R19 · Optimize and bound](Phase-6.7.4.md) · Codex

Allow interrupted production runs to resume from appropriate scene, simulation and temporal states while preserving deterministic results.

**Approved** **Yes.** Keep resumed performance separate from official fresh-export qualification.

### Q405 · Should we redesign our storage architecture before beginning another substantial implementation phase?

[S00 · Inventory and recovery](Phase-6.7.3.1.md) · Codex

```text
EBEngineLibrary
├── Originals
├── ImportedAssets
├── OptimizedAssets
├── SharedGeometry
├── SharedTextures
├── SimulationCaches
├── ReferenceData
├── Benchmarks
├── Masters
├── Comparisons
└── Temporary
```

**Approved** **Absolutely.** Preserve provenance and eliminate unnecessary duplication across phase directories.

### Q406 · Should we develop a content-addressed asset and cache library?

[S00 · Inventory and recovery](Phase-6.7.3.1.md) · Codex

Identical textures, flow caches, prepared geometry, models and reference data could share storage across renderer versions.

**Approved** **Yes.** Verify content identity, preserve dependencies and prevent modifications to shared immutable data.

### Q407 · Which storage management techniques should we investigate?

[S00 · Inventory and recovery](Phase-6.7.3.1.md) · Codex

1. Verified hard links
2. APFS clones
3. Content-addressed storage
4. Shared immutable assets
5. Lossless compression
6. Compressed simulation caches
7. Temporary-directory lifecycle management
8. Retention policies
9. Checkpoint consolidation
10. External library support
11. External archive support
12. Regeneration manifests
13. Storage forecasting
14. Automatic duplicate identification
15. Storage reports
16. Reference-data streaming

**Approved** **All sixteen**, with explicit review before deleting existing user files, masters or historical evidence.

### Q408 · Should we audit existing historical outputs before downloading additional assets?

[S00 · Inventory and recovery](Phase-6.7.3.1.md) · Codex

Review:

- Old shot checkpoints
- Superseded experimental renders
- Duplicate generated assets
- Obsolete intermediate files
- Duplicate simulations
- Redundant builds
- Failed or abandoned experiments
- Unnecessary preview files

**Approved** **Yes.** Produce a file-level inventory with proposed savings, recoverability and deletion consequences for your review.

This question authorizes the proposed audit. We'll discuss the actual cleanup candidates before removing them.

### Q409 · Should we support an external asset and archival drive?

[S00 · Inventory and recovery](Phase-6.7.3.1.md) · Codex

Keep active rendering resources on appropriate fast storage while allowing large scans, Blender resources, Disney volumes, historical masters and reference sequences to reside externally.

**Approved** **Yes.** Make external storage optional and benchmark its impact before relying on it for production.

### Q410 · What should our working storage targets become?

[S00 · Inventory and recovery](Phase-6.7.3.1.md) · Codex

| Category | Proposed target |
|---|---:|
| Active renderer and builds | 3 GB |
| Optimized active assets | 8 GB |
| Shared simulation data | 5 GB |
| Current benchmark evidence | 5 GB |
| Current production masters | 6 GB |
| Reference studies | 5 GB |
| Temporary working reserve | 8 GB |
| Additional contingency | 10 GB |
| **Total** | **50 GB** |

**Approved** **Retain the 50 GB working target**, investigate reducing active usage toward 40 GB and handle larger historical libraries separately after review.

### Q411 · Should we establish adaptive unified-memory budgets?

[S13 · Metal residency and scheduling](Phase-6.7.3.1.md) · Codex

| Profile | Target working set |
|---|---:|
| Interactive | 2–4 GB |
| Preview | 3–5 GB |
| Optimized | 4–6 GB |
| Production | 6–8 GB |
| Cinematic | 8–10 GB |
| Reference | Up to 12 GB when safe |

**Approved** **Yes.** Monitor total process footprint, Metal allocation, memory pressure, compression and swap without double-counting overlapping measurements.

### Q412 · Should we develop a central memory residency manager?

[S13 · Metal residency and scheduling](Phase-6.7.3.1.md) · Codex

Track textures, geometry, simulation regions, acceleration structures, temporal history, intermediate surfaces, denoiser buffers and output buffers.

**Approved** **Absolutely.** Allocate against a shared global budget instead of allowing each subsystem to independently consume its maximum.

### Q413 · Should we investigate memory pressure recovery?

[S13 · Metal residency and scheduling](Phase-6.7.3.1.md) · Codex

When memory pressure rises, prioritize releasing unused caches, reducing speculative preparation, lowering queue depth, streaming inactive resources and pausing oversized research workloads.

**Approved** **Yes.** Never silently lower approved production fidelity. Report any required quality compromise.

### Q414 · Should we investigate eliminating unnecessary GPU-to-CPU copies?

[S15 · Combine winners](Phase-6.7.3.1.md) · Codex

The current export pipeline passes raw BGRA frames through an FFmpeg pipe to VideoToolbox.

Investigate:

- Shared Metal textures
- CVPixelBuffer pools
- CVMetalTextureCache
- GPU-native YUV conversion
- Native VideoToolbox submission
- Asynchronous compression
- Reusable output buffers
- Direct sample-buffer writing

**Approved** **All eight**, measuring the complete delivery time. Existing measurements suggest encoding is a secondary opportunity.

### Q415 · Should we benchmark multiple export pipelines?

[S15 · Combine winners](Phase-6.7.3.1.md) · Codex

- Existing FFmpeg and VideoToolbox
- Native AVAssetWriter
- Native VideoToolbox
- Custom GPU color conversion
- H.264
- HEVC
- HEVC 10-bit
- ProRes
- Image sequences
- Multi-output workflows

**Approved** **All ten**, keeping codec, bitrate and color changes separately identified.

### Q416 · Should we investigate producing review materials without rendering again?

[S15 · Combine winners](Phase-6.7.3.1.md) · Codex

Generate thumbnails, comparisons, diagnostic overlays and selected frame crops from existing validated masters and intermediate captures.

**Approved** **Yes.** Reduce unnecessary rendering, disk writes and repeated processing.

### Q417 · Should we support incremental exports?

[S15 · Combine winners](Phase-6.7.3.1.md) · Codex

When changing a single shot, material, camera, light or simulation parameter, determine which parts of the film need recalculation.

**Approved** **Absolutely.** This could provide significant workflow improvements once the editor is developed.

### Q418 · Should we investigate partial-frame updates for previews?

[S15 · Combine winners](Phase-6.7.3.1.md) · Codex

Re-render affected regions, update selected subjects, refine focus areas and prioritize visible changes.

**Approved** **Yes.** Retain full-frame validation for official exports.

### Q419 · Should we develop dedicated sustained-load benchmarks?

[S17 · Qualify and hand off](Phase-6.7.3.1.md) · Independent review + Codex

Test:

- 1-minute diagnostic workloads
- 5-minute workloads
- 10-minute workloads
- 15-minute production exports
- 30-minute consecutive exports
- 55-minute extended rendering
- 60–90-minute sustained research sessions

**Approved** **Yes**, with thermal, memory and disk safeguards.

### Q420 · Should we measure energy efficiency alongside render time?

[S17 · Qualify and hand off](Phase-6.7.3.1.md) · Independent review + Codex

Track available power measurements, energy consumed per frame, performance per watt, sustained throughput and thermal changes.

**Approved** **Yes.** Use supported measurements and disclose unavailable hardware counters.

### Q421 · Should we support machine-aware performance profiles?

[S17 · Qualify and hand off](Phase-6.7.3.1.md) · Independent review + Codex

- Full-speed plugged-in rendering
- Balanced rendering
- Background rendering
- Low-memory rendering
- Battery-conscious preview
- Maximum-quality overnight research

**Approved** **All six**, with plugged-in production rendering as the qualification condition.

### Q422 · Should we implement an adaptive workload scheduler?

[S17 · Qualify and hand off](Phase-6.7.3.1.md) · Independent review + Codex

Monitor render progress and redistribute remaining work within approved limits while preserving predetermined quality floors.

**Approved** **Yes.** Maintain determinism for qualification runs and keep adaptive deadline-based variants separately labeled.

### Q423 · Should we use the following initial reinvestment model?

[R26 · Hybrid trials](Phase-6.7.4.md) · Codex

| Improvement | 10-minute foundation | 9-minute foundation | 8-minute foundation |
|---|---:|---:|---:|
| Lighting and path tracing | 60s | 75s | 90s |
| Water physics and optics | 55s | 65s | 80s |
| Wildlife and anatomy | 35s | 45s | 55s |
| Vegetation and geometry | 45s | 55s | 65s |
| Physical materials | 25s | 30s | 35s |
| Cinematography and atmosphere | 20s | 30s | 35s |
| **Total improvements** | **240s** | **300s** | **360s** |
| **Production target** | **14:00** | **14:00** | **14:00** |
| Reserve | 60s | 60s | 60s |

**Approved** **Yes.** Treat these as provisional allocations replacing our earlier piecemeal estimates. Include stabilization, reconstruction and shared infrastructure within the relevant measured costs. **Amendment** Use the approved six-way split only after the foundation qualifies. Q495 reserves 60 seconds.

### Q424 · Should we allocate recovered time according to visible improvement?

[R26 · Hybrid trials](Phase-6.7.4.md) · Codex

For each feature, measure:

- Additional seconds
- Additional memory
- Additional storage
- Full-frame improvement
- Close-up improvement
- Temporal improvement
- Physical accuracy
- Reusability
- Impact across multiple shots
- Remaining artifacts

**Approved** **Absolutely.** Let demonstrated visual value determine where additional time is spent.

### Q425 · Should we compare different realism combinations at identical export budgets?

[R26 · Hybrid trials](Phase-6.7.4.md) · Codex

For example:

| Candidate | Emphasis |
|---|---|
| A | Path tracing and indirect lighting |
| B | Geometry and photogrammetry |
| C | Water physics and underwater optics |
| D | Wildlife and anatomical realism |
| E | Vegetation and environmental density |
| F | Physical lenses and atmosphere |
| G | Balanced documentary realism |
| H | Adaptive allocation by shot |

**Approved** **All eight**, targeting G and H as the leading production candidates.

### Q426 · Should we develop a quality-versus-time frontier?

[R26 · Hybrid trials](Phase-6.7.4.md) · Codex

For each hero scene, identify the best demonstrated output at:

- 5 minutes
- 6 minutes
- 7 minutes
- 8 minutes
- 9 minutes
- 10 minutes
- 12 minutes
- 14 minutes
- 15 minutes
- 20 minutes
- 30 minutes
- 55 minutes
- Unlimited reference

**Approved** **All thirteen**, beginning with representative clips and qualifying selected configurations through complete film exports.

### Q427 · Should we prioritize improvements that remain noticeable at normal playback?

[R26 · Hybrid trials](Phase-6.7.4.md) · Codex

A feature that dramatically improves a cropped still may contribute very little to a moving landscape shot.

**Approved** **Yes.** Evaluate normal playback first, then slow motion, individual frames and extreme crops.

### Q428 · Should we preserve expensive experimental features even when they miss production qualification?

[R26 · Hybrid trials](Phase-6.7.4.md) · Codex

For example, a physically exceptional FLIP waterfall or spectral path tracer might require substantially more than 15 minutes.

**Approved** **Absolutely.** Preserve valuable implementations through cinematic, ultra and reference profiles with clear performance labels.

### Q429 · Should every optimization milestone follow a standardized process?

[R28 · Showcase](Phase-6.7.4.md) · Codex

1. Establish hypothesis
2. Capture current baseline
3. Identify expensive work
4. Implement isolated experiment
5. Run correctness tests
6. Compare numerical output
7. Compare visual output
8. Test motion
9. Measure GPU cost
10. Measure CPU cost
11. Measure memory
12. Measure complete wall time
13. Investigate regressions
14. Compare alternative approaches
15. Adopt, reject or retain experimentally
16. Record findings

**Approved** **All sixteen.**

### Q430 · Should we expand our performance dashboard?

[R28 · Showcase](Phase-6.7.4.md) · Codex

Include:

- Historical render times
- Performance trends
- Per-shot costs
- Per-frame timelines
- GPU workload breakdown
- Memory residency
- Thermal state
- Storage consumption
- Sample allocation
- Ray throughput
- Geometry counts
- Simulation costs
- Encoder performance
- Recovered time
- Reinvested time
- Remaining production budget
- Visual comparisons
- Rejected experiments
- Quality scores
- Reference-render differences

**Approved** **All twenty**, with selectable milestones and compatible side-by-side comparisons.

### Q431 · Should we require three consecutive full-export qualifications at each major performance target?

[S17 · Qualify and hand off](Phase-6.7.3.1.md) · Independent review + Codex

- Sub-10-minute qualification
- Sub-9-minute qualification
- Sub-8-minute stretch qualification
- Under-15-minute photorealistic production qualification
- Under-30-minute cinematic qualification
- Under-55-minute ultra qualification

**Approved** **Yes.** Use short experiments for screening and reserve complete repeated exports for finalists. Preserve failures in the record.

### Q432 · Should we independently verify every qualifying master?

[S17 · Qualify and hand off](Phase-6.7.3.1.md) · Independent review + Codex

Check:

- Exactly 1,440 frames
- Native 3840 × 2160
- 24 FPS
- Correct duration
- Correct timestamps
- No unintended duplicate frames
- No missing frames
- Correct shot order
- Color metadata
- Full decode
- No invalid floating-point output
- No unintended cached simulation
- Matching configuration
- Matching scene and asset identity
- Visual regression review
- Actual elapsed wall time

**Approved** **All sixteen.**

### Q433 · Should we establish explicit optimization stopping conditions?

[S17 · Qualify and hand off](Phase-6.7.3.1.md) · Independent review + Codex

Continue while we have credible, measurable opportunities.

When an optimization repeatedly fails to improve performance or introduces unacceptable regressions, record the results, preserve the evidence and move to the next candidate.

**Approved** **Yes.** If eight minutes proves impractical, establish the fastest verified visual-equivalent result and continue improving the 15-minute production renderer.

### Q434 · Should we conduct an independent renderer review before promoting the optimized architecture?

[S17 · Qualify and hand off](Phase-6.7.3.1.md) · Independent review + Codex

Review algorithmic correctness, physical validity, image quality, temporal behavior, performance methodology, memory safety, reproducibility and implementation maintainability.

**Approved** **Absolutely.** This would also provide a useful independent assignment for Claude once responsibilities are coordinated.

## Round 10

### Q435 · Should we formally introduce Phase 6.7.3.1?

[R29 · Qualification and handoff](Phase-6.7.4.md) · Independent review + Codex

Give it the title:

**Phase 6.7.3.1 — Physical Correctness, Temporal Stability and Performance Recovery**

Its responsibilities would include stabilizing Claude's work, correcting measurement issues, improving physical consistency and pursuing the 8–10-minute renderer foundation.

**Approved** **I recommend yes.**

### Q436 · Should Phase 6.7.4 receive an expanded title?

[R29 · Qualification and handoff](Phase-6.7.4.md) · Independent review + Codex

**Phase 6.7.4 — Native Metal Path Tracing and Photorealism Laboratory**

Include the reference path tracer, advanced physical transport, five hero studies, reconstruction research and experimental production integration.

**Approved** **Yes.** Preserve 6.7.5 as the milestone responsible for fully integrating qualified hybrid lighting into production.

### Q437 · Should every major technology have three implementation levels?

[R29 · Qualification and handoff](Phase-6.7.4.md) · Independent review + Codex

| Level | Purpose |
|---|---|
| Research | Establish physical or visual feasibility |
| Demonstration | Produce visible results in a representative hero environment |
| Production | Integrate, optimize, validate and qualify within budget |

**Approved** **Absolutely.** This allows us to explore deeply without requiring every future ecosystem feature to be production-ready before completing 6.7.4.

### Q438 · Should we maintain independent development environments?

[R29 · Qualification and handoff](Phase-6.7.4.md) · Independent review + Codex

```text
native/
├── Phase673/             Preserved Claude baseline
├── Phase6731/            Stabilization and optimization
├── Phase6731A/           Independent validation
├── Phase674/             Reference rendering
├── Shared/               Qualified reusable components
├── Studies/              Hero and scientific studies
└── Evidence/             Shared benchmark records
```

**Approved** **Yes.** Establish clear ownership and prevent experiments from silently changing previously accepted results.

### Q439 · Should we formalize all 434 previously approved decisions?

[R29 · Qualification and handoff](Phase-6.7.4.md) · Independent review + Codex

Create a decision register linking each question to:

- Implementation phase
- Responsible subsystem
- Dependencies
- Experiment
- Acceptance criteria
- Visual evidence
- Performance evidence
- Current disposition
- Remaining limitations

**Approved** **Absolutely.** This should become the primary mechanism for ensuring earlier decisions remain accounted for.

### Q440 · Should we preserve the existing Phase 6.7.5–22 roadmap?

[R29 · Qualification and handoff](Phase-6.7.4.md) · Independent review + Codex



**Approved** **Yes.** Introduce selected prototypes earlier while retaining later milestones for complete integration and qualification.

### Q441 · Should we adopt all eighteen milestones?

[S17 · Qualify and hand off](Phase-6.7.3.1.md) · Independent review + Codex



**Approved** **Yes.** Run independent work in parallel where appropriate, while keeping performance experiments controlled.

### Q442 · Should we establish three separate controls immediately?

[S01 · Reproduce B](Phase-6.7.3.1.md) · Codex

- **Control A** — Original Phase 6.6 visual reference.
- **Control B** — Claude's accepted Phase 6.7.3 implementation.
- **Control C** — Corrected and stabilized Phase 6.7.3.1 implementation.

**Approved** **Yes.** This lets us distinguish improvements over the original film from performance recovery against the latest implementation.

### Q443 · Should we require a clean reconstruction of the current renderer?

[S01 · Reproduce B](Phase-6.7.3.1.md) · Codex

My inspection found that the current build depends on prepared inputs belonging to earlier phases.

Document and verify:

1. Source dependencies
2. Imported assets
3. Shader dependencies
4. Build configuration
5. Simulation inputs
6. Material definitions
7. Asset hashes
8. Blender dependencies
9. Toolchain versions
10. Encoder settings
11. Environment variables
12. Recovery instructions

**Approved** **All twelve.** We need to know that the renderer can be restored independently.

### Q444 · Should the first workspace milestone include a full cleanup proposal?

[S00 · Inventory and recovery](Phase-6.7.3.1.md) · Codex

Our working directories currently exceed the 50 GB target.

Produce a review showing:

- Exact file and folder sizes
- Duplicate content
- Recoverable checkpoints
- Superseded builds
- Shared asset opportunities
- Historical masters
- Regeneration costs
- Proposed savings
- Risks associated with each removal

**Approved** **Yes.** Present the inventory for your review before deleting existing files or expanding the working target. **Amendment** Inventory only. Obtain separate approval for removals or expansion.

### Q445 · Should we correct the temporal measurement system before evaluating visual changes?

[S02 · Repair measurements](Phase-6.7.3.1.md) · Independent review + Codex

The current [shimmer measurement](../../native/Phase673/Tools/shimmer.py) filters numerical results in a way that can lose the original frame correspondence.

**Approved** **Absolutely.** Preserve frame indices, explicitly handle infinite values and verify the measurement against synthetic sequences with known defects.

### Q446 · Should temporal stability receive its own comprehensive validation environment?

[S02 · Repair measurements](Phase-6.7.3.1.md) · Independent review + Codex

Test:

1. Static camera
2. Slow horizontal movement
3. Rapid camera movement
4. Fine grass
5. Thin branches
6. Wet highlights
7. Moving reflections
8. Refracted vegetation
9. Water droplets
10. Submerged fish
11. Moving shadows
12. Occlusion changes
13. Disocclusion
14. Camera cuts
15. Depth-of-field transitions
16. Wildlife motion
17. Waterline crossing
18. Surface sparkle
19. Repeated seeking
20. Interrupted rendering

**Approved** **All twenty.**

### Q447 · Should we establish stricter material correctness tests?

[S04 · Material energy](Phase-6.7.3.1.md) · Independent review + Codex

Our current documentation reports some dielectric and thin-sheet energy measurements reaching 1.039.

Investigate:

- Energy conservation
- Reciprocity where applicable
- Grazing-angle response
- Fresnel behavior
- Multiple scattering
- Thin-sheet transmission
- Wet material layering
- Roughness extremes
- Spectral consistency
- Numerical stability
- Production preset behavior
- Reference agreement

**Approved** **All twelve.** Target less than 1% unexplained energy creation in production tests and tighter reference agreement where measurable.

### Q448 · Should we restore previously reduced quality settings experimentally?

[S08 · Restore sampling selectively](Phase-6.7.3.1.md) · Codex

| Feature | Current | Study range |
|---|---:|---|
| Ambient occlusion | 4 taps | 4–32 |
| Volumetric integration | 5 steps | 5–64 |
| Spray integration | 6 steps | 6–32 |
| Reflection quality | Current | Multiple resolutions and sampling rates |
| Indirect lighting | Current | Adaptive reference comparisons |

**Approved** **Yes.** Determine which quality losses are actually visible and recover those first.

### Q449 · Should 6.7.3.1 include the initial photographic color corrections?

[S09 · Audit scene-linear output](Phase-6.7.3.1.md) · Codex

- Remove unintended duplicate vignetting.
- Investigate pre-accumulation highlight clipping.
- Separate weather illumination from artistic grading.
- Validate AgX against the selected reference.
- Preserve floating-point diagnostic output.
- Establish calibrated exposure controls.
- Verify Rec.709 export behavior.

**Approved** **Yes.** Keep extensive lens and atmospheric development assigned to subsequent work.

### Q450 · Should we attempt the complete 8–10-minute optimization program during 6.7.3.1?

[S15 · Combine winners](Phase-6.7.3.1.md) · Codex



**Approved** **Absolutely.** Preserve separate results for unchanged Claude quality and the corrected higher-quality implementation.

### Q451 · What happens if eight minutes proves impractical?

[S15 · Combine winners](Phase-6.7.3.1.md) · Codex

My proposed advancement criteria:

| Result | Decision |
|---|---|
| Under 8 minutes | Stretch objective achieved |
| 8–9 minutes | Excellent optimization result |
| 9–10 minutes | Primary optimization qualification |
| 10–11 minutes | Document remaining bottlenecks and continue targeted research |
| 11–15 minutes | Preserve production qualification, report optimization gap |
| Over 15 minutes | Production advancement blocked |

**Approved** **Approve these criteria.** Require documented investigation of credible optimization opportunities before accepting a missed performance target.

### Q452 · Should 6.7.3.1 produce two independent final renderer configurations?

[S17 · Qualify and hand off](Phase-6.7.3.1.md) · Independent review + Codex

- **Performance foundation** — Fastest verified renderer preserving approved image quality.
- **Stabilized production** — Corrected physical rendering, restored quality and selected reinvestment.

**Approved** **Yes.** Both should remain reproducible and visually comparable.

### Q453 · Should Claude own independent physical and temporal validation?

[S02 · Repair measurements](Phase-6.7.3.1.md) · Independent review + Codex

Proposed responsibilities:

| Claude | Codex |
|---|---|
| Temporal measurement correctness | Native renderer architecture |
| Ghosting detection | Metal optimization |
| Material validation tests | Physical shader implementation |
| Conservation diagnostics | Path tracer |
| Independent motion analysis | Sampling and reconstruction |
| Regression testing | Geometry and scene compilation |
| Performance evidence review | Hero environments |
| Independent visual review | Integration and qualification |

**Approved** **Yes.** Maintain separate working directories and explicit handoff points. **Amendment** Proposed ownership. No external assignment has been sent.

### Q454 · Should Claude independently challenge our optimization results?

[S02 · Repair measurements](Phase-6.7.3.1.md) · Independent review + Codex

Ask Claude to investigate whether a claimed performance improvement comes from:

- Missing geometry
- Reduced samples
- Changed shader settings
- Incorrect visibility
- Lost temporal information
- Reused simulation
- Different encoding
- Incomplete rendering
- Unreported memory growth
- Measurement errors

**Approved** **Absolutely.** This would give us an independent correctness review for every major performance promotion.

### Q455 · Should we establish shared machine-resource rules?

[S02 · Repair measurements](Phase-6.7.3.1.md) · Independent review + Codex

- Avoid simultaneous official GPU benchmarks.
- Avoid competing Blender reference renders during qualification.
- Coordinate large asset downloads.
- Use independent output directories.
- Preserve existing masters.
- Record build revisions.
- Share machine-readable results.

**Approved** **Yes.** Multiple agents can develop concurrently while GPU qualification runs remain isolated.

### Q456 · Should we establish a written collaboration contract?

[S02 · Repair measurements](Phase-6.7.3.1.md) · Independent review + Codex

Proposed files:

```text
docs/
├── Agent-Ownership.md
├── Renderer-Interfaces.md
├── Benchmark-Protocol.md
├── Asset-Provenance.md
├── Experiment-Register.md
└── Integration-Checklist.md
```

**Approved** **Yes.** Include a ready-to-send Claude assignment with the eventual implementation plan.

### Q457 · Should the plan allow implementation to continue if Claude is unavailable?

[S02 · Repair measurements](Phase-6.7.3.1.md) · Independent review + Codex



**Approved** **Yes.** Preserve independent validation responsibilities and identify an alternative reviewer without making Claude's availability a technical dependency.

### Q458 · Should we adopt all thirty milestones?

[R29 · Qualification and handoff](Phase-6.7.4.md) · Independent review + Codex



**Approved** **Yes.** Allow hero studies to begin alongside foundational development as soon as their specific dependencies are ready.

### Q459 · Should the reference path tracer become a standalone rendering backend?

[R00 · Reference specification](Phase-6.7.4.md) · Codex

It should support independent stills, animations, command-line rendering, progressive rendering, resume, diagnostics and future editor integration.

**Approved** **Absolutely.** Make it a permanent part of EB Engine.

### Q460 · Should we maintain two path-tracing modes?

[R00 · Reference specification](Phase-6.7.4.md) · Codex

| Strict reference | Optimized experimental |
|---|---|
| Independent samples | Adaptive sampling |
| Unclamped transport | Configurable firefly controls |
| No temporal history | Validated reuse |
| No denoising | Optional denoising |
| Floating-point output | Production-compatible output |
| Convergence measurements | Performance measurements |
| Explicit physical assumptions | Documented approximations |

**Approved** **Yes.** Maintain separate evidence and configuration identities for both.

### Q461 · Should we establish a canonical renderer interchange format?

[R01 · Scene ingestion](Phase-6.7.4.md) · Codex

Include:

1. World coordinates
2. Physical units
3. Geometry
4. Mesh instances
5. Object identities
6. Material identities
7. Textures
8. Surface properties
9. Medium boundaries
10. Animation
11. Camera
12. Shutter
13. Lighting
14. Atmosphere
15. Random seeds
16. Asset versions
17. Color space
18. Simulation state
19. Environmental conditions
20. Renderer capabilities

**Approved** **All twenty.** Validate that each renderer consumes equivalent inputs and reports unsupported features.

### Q462 · Should we develop production and reference materials from shared physical definitions?

[R10 · Material parity](Phase-6.7.4.md) · Codex

Maintain common material parameters and texture data while allowing different evaluation costs, integration strategies and approximations.

**Approved** **Yes.** Require matched material test scenes for every approximation.

### Q463 · Should every major light-transport feature have an isolated scientific test?

[R20 · Cycles validation](Phase-6.7.4.md) · Codex

Before judging its appearance in River Valley, test it against analytical behavior, controlled scenes, numerical expectations and independent renderers.

**Approved** **Absolutely.**

### Q464 · Should reference rendering progressively refine indefinitely?

[R05 · Progressive integration](Phase-6.7.4.md) · Codex

Provide:

- Samples per pixel
- Elapsed time
- Estimated uncertainty
- Convergence curves
- Per-pixel variance
- Incremental checkpoints
- Resume
- Independent sample sequences
- Crop rendering
- Error visualization
- Automatic stopping criteria
- Manual continuation

**Approved** **All twelve.**

### Q465 · Should we evaluate multiple Metal path-tracing architectures before selecting a winner?

[R16 · Execution architecture](Phase-6.7.4.md) · Codex

1. Conventional megakernel
2. Specialized megakernel
3. Wavefront queues
4. Compacted wavefront queues
5. Material-sorted queues
6. Direction-sorted queues
7. Persistent workers
8. Tiled paths
9. Hybrid raster primary visibility
10. Adaptive per-shot architecture

**Approved** **All ten.** A single architecture may perform differently across foliage, water, macro materials and volumes.

### Q466 · Should we establish separate transport-performance benchmarks?

[R16 · Execution architecture](Phase-6.7.4.md) · Codex

Measure:

- Rays generated
- Rays completed
- Rays per second
- Path length
- Samples per second
- Convergence per second
- Intersection cost
- Material evaluation cost
- Queue overhead
- Memory consumption
- Error per unit of rendering time
- Visual quality at fixed time

**Approved** **All twelve.** Prioritize converged image quality per second over raw ray throughput.

### Q467 · Should we build a permanent reference-scene library?

[R20 · Cycles validation](Phase-6.7.4.md) · Codex

| Test | Purpose |
|---|---|
| Cornell box | Indirect lighting |
| White furnace | Energy conservation |
| Diffuse sphere | Diffuse response |
| Chrome sphere | Reflection |
| Glass sphere | Refraction |
| Nested glass | Medium boundaries |
| Rough dielectric | Microfacet transmission |
| Rough metal | Metallic response |
| Thin leaf | Botanical transmission |
| Wet rock | Layered reflection |
| Cloth and fuzz | Fiber scattering |
| Feather | Anisotropic transport |
| Hair | Strand lighting |
| Skin-like tissue | Subsurface transport |
| Clear water | Fresnel and absorption |
| Underwater tank | Immersion |
| Caustic pool | Difficult light paths |
| Homogeneous fog | Volume integration |
| Heterogeneous cloud | Volume scattering |
| Sunlit landscape | Atmospheric transport |
| Moving geometry | Temporal transport |
| Physical lens | Optical behavior |
| Spectral chart | Color behavior |
| HDR scene | Highlight preservation |

**Approved** **All 24.**

### Q468 · Should we systematically study Blender's implementation?

[R20 · Cycles validation](Phase-6.7.4.md) · Codex

Investigate relevant sections of the local Blender source:

- Cycles Metal backend
- Kernel scheduling
- Path integration
- Acceleration structures
- Sampling
- Light selection
- Material evaluation
- Microfacet models
- Subsurface scattering
- Volume integration
- Hair rendering
- Motion blur
- Denoising
- Adaptive sampling
- EEVEE lighting
- EEVEE shadowing
- EEVEE volumetrics
- Color management
- Scene synchronization
- Memory management

**Approved** **All twenty.** Record findings, test applicable concepts and maintain the agreed native engine and licensing boundaries.

### Q469 · Should we automate EB Engine versus Blender Cycles comparisons?

[R20 · Cycles validation](Phase-6.7.4.md) · Codex

Use matched assets, cameras, lights, scales, color transforms and equivalent supported material properties.

Generate:

- Side-by-side images
- Linear-light difference maps
- Convergence plots
- Noise comparisons
- Timing comparisons
- Memory measurements
- Material discrepancies
- Unsupported-feature reports

**Approved** **Absolutely.** Cycles should become an independent reference throughout development.

### Q470 · Should we compare against additional reference renderers and datasets?

[R20 · Cycles validation](Phase-6.7.4.md) · Codex

- Blender Cycles
- Blender EEVEE
- Mitsuba
- Disney Hyperion reference imagery
- Disney Cloud Data Set
- Published academic reference scenes
- Real photography
- High-speed wildlife footage
- Real underwater photography
- Real macro photography

**Approved** **All ten where accessible and appropriately licensed.** Document any differences in scene configuration or unavailable implementation details.

### Q471 · Should we develop dedicated Disney cloud import and rendering studies?

[R13 · Sky and cloud](Phase-6.7.4.md) · Codex

| Experiment | Cloud resolution |
|---|---|
| D1 | 1/16 |
| D2 | 1/8 |
| D3 | 1/4 |
| D4 | 1/2 |
| D5 | Full |
| D6 | Adaptive representation |
| D7 | Procedural EB cloud comparison |

**Approved** **Yes.** Begin with reduced-resolution studies after storage preparation, then progress according to memory and performance evidence.

### Q472 · Should we create a permanent research library?

[S00 · Inventory and recovery](Phase-6.7.3.1.md) · Codex

Include the Blender checkout, Ocean references, Disney cloud resources, applicable papers, scientific datasets, asset licenses and renderer comparisons.

**Approved** **Yes.** Organize these independently from production builds and avoid duplicating large external sources.

### Q473 · Should wet granite be our first reference-rendering showcase?

[R21 · Wet granite](Phase-6.7.4.md) · Codex

Proposed progression:

1. Existing river rock
2. High-resolution scanned rock
3. Correct physical scale
4. Detailed displacement
5. Dry physical material
6. Wet material
7. Individual mineral response
8. Surface water film
9. Droplets
10. Lichen and moss
11. Surrounding gravel
12. Reflected vegetation
13. Sunlight and indirect lighting
14. Physical macro camera
15. Path-traced reference
16. Optimized production comparison

**Approved** **All sixteen.**

This study should establish how far physical materials and lighting can carry our realism before the complexity of wildlife and full landscapes enters the equation.

### Q474 · Should we rebuild one botanically accurate hero lupine from the ground up?

[R22 · Lupine](Phase-6.7.4.md) · Codex

Study:

- Individual florets
- Petal thickness
- Vein structures
- Pigmentation
- Subsurface transmission
- Petal imperfections
- Bud development
- Stem hairs
- Pollen
- Dew
- Droplet refraction
- Wind response
- Background bokeh
- Macro lens characteristics
- Butterfly contact
- Bumblebee contact

**Approved** **All sixteen.** Initial insect interaction may use clearly labeled experimental assets until the wildlife system matures.

### Q475 · Should we create an approximately 2 × 2 meter extreme-detail forest-floor environment?

[R23 · Forest floor](Phase-6.7.4.md) · Codex

Include scanned roots, bark, stones, soil, individual moss shoots, fungi, leaf litter, needles, twigs, spiderwebs, insects, water droplets, microscopic vegetation, moving sunlight, atmospheric particles and natural decay.

**Approved** **Absolutely.** Expand the environment progressively toward a complete forest once we understand the cost of close-range realism.

### Q476 · Should we develop one exceptionally detailed rainbow trout before expanding the school?

[R24 · Underwater trout](Phase-6.7.4.md) · Codex

Proposed progression:

1. Anatomical reference
2. Original or acquired high-quality model
3. Correct proportions
4. Detailed skin
5. Individual scale structure
6. Reflective eyes
7. Translucent fins
8. Gill movement
9. Skeleton
10. Swimming
11. Physically illuminated water
12. Submerged habitat
13. Surface refraction
14. Caustics
15. Localized fluid interaction
16. Underwater macro cinematography

**Approved** **All sixteen.** Build a reusable hero specimen and clearly distinguish completed anatomy from research proxies.

### Q477 · Should the waterfall become our most demanding integrated environment?

[R25 · Waterfall](Phase-6.7.4.md) · Codex

Combine:

- Reconstructed geology
- Scanned rock
- Physical displacement
- Upstream flow
- Connected water sheets
- Localized FLIP/APIC experiments
- Sheet fragmentation
- Whitewater
- Spray
- Mist
- Plunge-pool interaction
- Entrained bubbles
- Wet vegetation
- Path-traced transmission
- Underwater lighting
- Camera immersion

**Approved** **All sixteen.** Revisit the Ocean implementation throughout development and retain the dedicated production milestones for the complete fluid system.

### Q478 · Should each hero environment have its own quality ceiling experiment?

[R28 · Showcase](Phase-6.7.4.md) · Codex

Allow each study to pursue:

- Maximum source resolution
- Maximum useful geometry
- Maximum useful texture density
- Maximum material detail
- Maximum practical light transport
- Maximum useful physical simulation
- Maximum-quality photographic rendering
- Optimized 15-minute-equivalent representation

**Approved** **Yes.** Document where increasing complexity stops producing visible improvement.

### Q479 · Should we require both standalone hero scenes and connected River Valley versions?

[R28 · Showcase](Phase-6.7.4.md) · Codex



**Approved** **Absolutely.** Every hero asset and technology should contribute to the long-term engine rather than becoming a disconnected demonstration.

### Q480 · Should each hero scene have a camera-distance progression?

[R28 · Showcase](Phase-6.7.4.md) · Codex

| View | Objective |
|---|---|
| Landscape | Environmental integration |
| Wide | Composition |
| Medium | Subject recognition |
| Close | Material fidelity |
| Macro | Fine structure |
| Extreme macro | Physical limits |
| Continuous approach | Level-of-detail stability |

**Approved** **All seven.** This would expose transitions and artificial geometric shortcuts that isolated stills can conceal.

### Q481 · Should we build a transport ladder for every hero scene?

[R18 · Adaptive sampling](Phase-6.7.4.md) · Codex

| Level | Rendering approach |
|---|---|
| T0 | Existing rasterized renderer |
| T1 | Corrected physical rasterization |
| T2 | Ray-traced shadows |
| T3 | Ray-traced reflections |
| T4 | Ray-traced transmission |
| T5 | Diffuse indirect illumination |
| T6 | Multi-bounce hybrid illumination |
| T7 | Advanced volume transport |
| T8 | Hybrid caustics |
| T9 | Fully path-traced RGB |
| T10 | Spectral reference |
| T11 | Optimized production combination |

**Approved** **All twelve**, enabling isolated comparisons wherever the feature applies.

### Q482 · Should we determine the value of every additional bounce?

[R18 · Adaptive sampling](Phase-6.7.4.md) · Codex

Test individual bounce limits and compare:

- Direct illumination
- First diffuse bounce
- Multiple diffuse bounces
- Glossy paths
- Transmission paths
- Multiple water interfaces
- Volumetric scattering
- Subsurface scattering

**Approved** **Yes.** Allocate depth according to measured visual contribution.

### Q483 · Should we benchmark a complete resolution and sample matrix?

[R18 · Adaptive sampling](Phase-6.7.4.md) · Codex

| Resolution | Purpose |
|---|---|
| 320 × 180 | Algorithm diagnostics |
| 640 × 360 | Rapid convergence testing |
| 960 × 540 | Early reconstruction |
| 1280 × 720 | Quality screening |
| 1920 × 1080 | Detailed comparison |
| 2560 × 1440 | High-quality reconstruction |
| 3200 × 1800 | Near-native studies |
| 3840 × 2160 | Native qualification |
| 7680 × 4320 | Selected supersampled references |

Test sample counts from 1 through 4,096+, using crops and staged elimination of impractical combinations.

**Approved** **Yes.** Avoid brute-forcing every combination when convergence and cost evidence already answer the question.

### Q484 · Should we attempt a fully path-traced 60-second River Valley film?

[R27 · Full-path feasibility](Phase-6.7.4.md) · Codex



**Approved** **Absolutely.** Begin with one diagnostic frame, then one second, five seconds, a complete shot and finally the whole film when measured resource requirements make that practical.

Classify it independently from our guaranteed hybrid production workflow and report any feasibility gap.

### Q485 · Should we allow different transport strategies for individual shots?

[R26 · Hybrid trials](Phase-6.7.4.md) · Codex

For example:

| Shot | Leading experimental strategy |
|---|---|
| Valley | Cached indirect illumination and atmospheric scattering |
| Forest | Ray-traced contact, transmission and indirect lighting |
| Lupine | Physical lens sampling and petal transmission |
| River | Reflection and refraction |
| Waterfall | Hybrid volume and water transport |
| Trout | Underwater transport and caustics |
| Eagle | Dynamic shadows and biological shading |
| Sunset | Atmospheric multiple scattering |

**Approved** **Yes.** Maintain consistent physical definitions, exposure and visual continuity between shots.

### Q486 · Should we attempt to close the visual gap between reference and production quantitatively?

[R26 · Hybrid trials](Phase-6.7.4.md) · Codex

Measure the original renderer's error against the chosen reference, then measure how much that error decreases with each production improvement.

**Approved** **Yes.** Track physical error, perceptual quality and temporal stability separately. Avoid treating a single numerical score as proof of realism.

### Q487 · Should we build a dedicated local EB Engine Research Dashboard?

[R28 · Showcase](Phase-6.7.4.md) · Codex

Include:

```text
Overview
├── Current milestone
├── Visual progress
├── Performance history
├── M1 Pro utilization
├── Hero environments
├── Path tracing
├── Materials
├── Water
├── Wildlife
├── Vegetation
├── Camera and atmosphere
├── Reference comparisons
├── Failed experiments
└── Decision register
```

**Approved** **Absolutely.** This would become a persistent local companion to the engineering work.

### Q488 · Which comparison tools should we include?

[R28 · Showcase](Phase-6.7.4.md) · Codex

1. Side-by-side stills
2. Interactive wipe
3. Synchronized video
4. Frame-by-frame stepping
5. Pixel magnification
6. Matched crops
7. Blink comparison
8. Absolute difference
9. Amplified difference
10. Linear-light difference
11. False-color exposure
12. Motion-vector overlay
13. Depth overlay
14. Material identification
15. Normal visualization
16. Sample allocation
17. Ray-count heatmap
18. Temporal error
19. Reference comparison
20. Performance overlay
21. Memory overlay
22. Quality-versus-time chart
23. Milestone history
24. Full-screen inspection

**Approved** **All 24.**

### Q489 · Should we generate a visual report for every meaningful milestone?

[R28 · Showcase](Phase-6.7.4.md) · Codex

Each report should contain:

- Previous accepted version
- Current candidate
- Reference target
- What changed
- Where to look
- Matched close-ups
- Motion results
- Performance change
- Memory change
- Remaining issues
- Recommendation
- Next experiment

**Approved** **Yes.** Provide actual images and video whenever rendered output changes, with appropriate technical evidence for internal-only milestones.

### Q490 · Should we maintain a permanent five-environment visual progression?

[R28 · Showcase](Phase-6.7.4.md) · Codex

Each hero environment would have an evolving timeline.

```text
Original 6.6
     ↓
6.7.3 Claude materials
     ↓
6.7.3.1 Stabilized
     ↓
Reference geometry
     ↓
Physical materials
     ↓
Path-traced illumination
     ↓
Physical environment
     ↓
Photographic camera
     ↓
Optimized production
```

**Approved** **Absolutely.**

### Q491 · Should we institute a visible-improvement requirement?

[R28 · Showcase](Phase-6.7.4.md) · Codex

Before promoting a realism feature into production, require evidence of at least one of the following:

- Meaningful improvement at normal viewing distance
- Meaningful improvement during motion
- Reduced obvious artifacts
- Better physical agreement
- Substantial performance recovery
- A necessary reusable capability

**Approved** **Yes.** Preserve marginal visual improvements as optional research when their cost outweighs their benefit.

### Q492 · Should the dashboard show unsuccessful experiments?

[R28 · Showcase](Phase-6.7.4.md) · Codex

Include slower renderers, unstable approaches, artifacts, memory failures, visually insignificant changes and the reasons each approach was rejected.

**Approved** **Absolutely.** This protects us from repeating failed research and makes the engineering process transparent.

### Q493 · Should we create a final visual evolution film?

[R28 · Showcase](Phase-6.7.4.md) · Codex

Show the progression from Phase 6.6 through Claude's materials, stabilization, reference transport and optimized hybrid rendering.

**Approved** **Yes.** Include synchronized full-motion comparisons and selected technical breakdowns.

### Q494 · Should we lock the following production requirements?

[S17 · Qualify and hand off](Phase-6.7.3.1.md) · Independent review + Codex

| Requirement | Qualification |
|---|---|
| Hardware | Your M1 Pro |
| Resolution | Native 3840 × 2160 |
| Frame rate | 24 FPS |
| Duration | 60 seconds |
| Frames | 1,440 unique frames |
| Official time ceiling | Under 900 seconds |
| Internal target | 840 seconds |
| Repeated qualification | Three consecutive cold exports |
| Simulation | Required preparation included |
| Encoding | Included |
| Finalization | Included |
| Verification | Independently performed |
| Memory | Within dynamically safe limits |
| Visual quality | No unapproved regression |

**Approved** **Yes.**

### Q495 · Should we retain a minimum one-minute production contingency?

[S17 · Qualify and hand off](Phase-6.7.3.1.md) · Independent review + Codex

At different verified foundation times:

| Foundation | Realism investment | Internal total |
|---|---:|---:|
| 8:00 | 6:00 | 14:00 |
| 8:30 | 5:30 | 14:00 |
| 9:00 | 5:00 | 14:00 |
| 9:30 | 4:30 | 14:00 |
| 10:00 | 4:00 | 14:00 |
| 11:00 | 3:00 | 14:00 |

**Approved** **Yes.** Base our planning on the slowest qualifying equivalent export.

### Q496 · Should we measure both complete export time and incremental cost?

[S17 · Qualify and hand off](Phase-6.7.3.1.md) · Independent review + Codex

For every substantial renderer improvement, report:

- Cost of the isolated feature
- Cost when integrated
- Total wall time
- GPU span
- Peak memory
- Storage consumed
- Remaining production budget
- Visual outcome

**Approved** **Absolutely.** Avoid assuming isolated timings add together perfectly.

### Q497 · Should we establish a benchmark escalation ladder?

[S17 · Qualify and hand off](Phase-6.7.3.1.md) · Independent review + Codex

| Stage | Scope |
|---|---|
| 1 | Unit and correctness tests |
| 2 | Selected diagnostic pixels |
| 3 | Cropped reference renders |
| 4 | Native 4K still |
| 5 | 24-frame motion clip |
| 6 | 48-frame clip |
| 7 | Five-second sequence |
| 8 | Complete shot |
| 9 | Full 60-second film |
| 10 | Three consecutive cold masters |

**Approved** **All ten where applicable.** Escalate expensive experiments only after earlier stages establish their value.

### Q498 · Should we prohibit hidden production compromises?

[S17 · Qualify and hand off](Phase-6.7.3.1.md) · Independent review + Codex

Examples include:

- Reduced native resolution
- Reused simulation in cold benchmarks
- Missing geometry
- Removed animation
- Changed camera paths
- Disabled shadows
- Lowered material complexity
- Reduced samples without evaluation
- Undisclosed temporal reconstruction
- Different exposure concealing noise
- Changed output codec
- Incomplete frames

**Approved** **Absolutely.** Any intentional alternative should be separately named, measured and reviewed.

### Q499 · Should every qualification retain a reproducible manifest?

[S17 · Qualify and hand off](Phase-6.7.3.1.md) · Independent review + Codex

Include source revision, assets, file hashes, renderer settings, hardware, operating system, shader configuration, environment, seeds, timing method, thermal conditions, memory data, output hashes and verification results.

**Approved** **Yes.**

### Q500 · Should we operate using a continuous implementation loop?

[R29 · Qualification and handoff](Phase-6.7.4.md) · Independent review + Codex

```text
Select highest-value ready milestone
                ↓
Inspect dependencies
                ↓
Implement isolated change
                ↓
Build and test
                ↓
Render comparisons
                ↓
Benchmark
                ↓
Evaluate visual and physical quality
                ↓
Optimize or correct deficiencies
                ↓
Record acceptance or rejection
                ↓
Proceed to next milestone
```

**Approved** **Absolutely.** Continue through the approved implementation scope until complete, with explicit reporting of genuine blockers and unmet targets.

### Q501 · Should we automate benchmark and validation execution?

[R29 · Qualification and handoff](Phase-6.7.4.md) · Independent review + Codex

Develop commands for:

- Building
- Testing
- Rendering
- Profiling
- Comparing
- Verifying
- Generating reports
- Recovering interrupted work
- Reproducing accepted results
- Updating the dashboard

**Approved** **Yes.** Make each command independently repeatable and maintainable.

### Q502 · Should we develop persistent implementation state?

[R29 · Qualification and handoff](Phase-6.7.4.md) · Independent review + Codex

A local record should identify:

- Current phase
- Current milestone
- Completed work
- Running experiments
- Last accepted configuration
- Remaining tasks
- Outstanding failures
- Artifact locations
- Current performance
- Next action

**Approved** **Absolutely.** This would improve continuity whenever you ask me to resume.

### Q503 · Should we preserve regular local Git checkpoints?

[R29 · Qualification and handoff](Phase-6.7.4.md) · Independent review + Codex

Create reviewed local commits at stable implementation milestones, using explicit file selection and excluding generated masters, large assets, caches and unrelated workspace files.

**Approved** **Yes.** Preserve the current branch and avoid external publication unless separately requested.

### Q504 · Should we divide implementation into manageable execution waves?

[R29 · Qualification and handoff](Phase-6.7.4.md) · Independent review + Codex

| Wave | Primary responsibility |
|---|---|
| 1 | Inventory, diagnostics and baseline |
| 2 | Physical and temporal stabilization |
| 3 | Performance recovery |
| 4 | Reference renderer foundations |
| 5 | Advanced light transport |
| 6 | Five hero environments |
| 7 | Reconstruction and optimization |
| 8 | Hybrid feasibility and showcase |
| 9 | Qualification and independent review |

**Approved** **Yes.** Each wave should produce an independently reviewable result.

### Q505 · Should we distinguish routine engineering decisions from decisions requiring your input?

[R29 · Qualification and handoff](Phase-6.7.4.md) · Independent review + Codex

Continue independently with reversible engineering experiments, profiling, tests, local rendering and approved implementation work.

Return to you for:

- Destructive cleanup
- Expansion beyond agreed storage limits
- Paid assets or services
- Unresolved licensing requirements
- Significant scope changes
- Permanent visual compromises
- External publication
- Decisions between materially different artistic directions

**Approved** **Yes.** Minimize unnecessary interruptions while preserving your control over consequential decisions.

### Q506 · Should we retain experimental improvements that miss their target?

[R29 · Qualification and handoff](Phase-6.7.4.md) · Independent review + Codex

Document the result, limitation, measured cost, relevant code and conditions under which it should be reconsidered.

**Approved** **Absolutely.** Maintain clear separation between research findings and qualified production features.

### Q507 · Should Phase 6.7.3.1 require the following completion evidence?

[S17 · Qualify and hand off](Phase-6.7.3.1.md) · Independent review + Codex

- [ ] Claude's baseline reproduced or any discrepancy explained
- [ ] Temporal metrics corrected
- [ ] Material correctness validated
- [ ] Major motion regressions addressed
- [ ] Water and atmospheric regressions investigated
- [ ] Color pipeline audited
- [ ] Native Metal bottlenecks measured
- [ ] Major performance alternatives benchmarked
- [ ] 8–10-minute optimization results established
- [ ] Performance and stabilized configurations preserved
- [ ] Three qualifying production exports
- [ ] Visual comparison dashboard
- [ ] Storage and recovery documentation
- [ ] Independent review
- [ ] Remaining limitations explicitly recorded

**Approved** **Yes.** Keep an unmet sub-10-minute target visibly open if it cannot be achieved after the agreed investigation.

### Q508 · Should Phase 6.7.4 require the following completion evidence?

[R29 · Qualification and handoff](Phase-6.7.4.md) · Independent review + Codex

- [ ] Standalone native Metal reference path tracer
- [ ] Shared scene and materials
- [ ] Progressive rendering and resume
- [ ] Physical light transport
- [ ] Correct dielectric boundaries
- [ ] Direct lighting and importance sampling
- [ ] Multiple-bounce transport
- [ ] Volume rendering
- [ ] Water and caustic studies
- [ ] Motion and camera support
- [ ] Scientific validation scenes
- [ ] Blender Cycles comparisons
- [ ] Disney cloud study subject to storage availability
- [ ] Reconstruction experiments
- [ ] Adaptive sampling experiments
- [ ] Five reference hero environments
- [ ] Five production-relevant hero demonstrations
- [ ] Full-path-tracing feasibility results
- [ ] Experimental hybrid comparisons
- [ ] Measured M1 Pro performance
- [ ] Complete visual dashboard
- [ ] 15-minute production baseline preserved
- [ ] Independent review
- [ ] Documented handoff into 6.7.5

**Approved** **Yes.** Advanced research techniques should have documented outcomes and remaining work. Production qualification stays tied to the features actually promoted.

### Q509 · Should we deliver multiple final films?

[R28 · Showcase](Phase-6.7.4.md) · Codex

| Film | Purpose |
|---|---|
| A — Original River Valley | Historical control |
| B — Claude's 6.7.3 | Physical materials control |
| C — Optimized foundation | Performance demonstration |
| D — Stabilized production | Corrected visual baseline |
| E — Path-tracing studies | Reference quality |
| F — Five hero showcase | Maximum visible progress |
| G — Experimental hybrid | Production feasibility |
| H — Evolution film | Complete visual progression |

**Approved** **All eight**, reusing verified existing masters for A and B. Clearly identify duration, coverage, reference costs and qualification status for each new output.

### Q510 · Should our ultimate acceptance question be whether the improvement is immediately recognizable?

[R28 · Showcase](Phase-6.7.4.md) · Codex

When we compare the completed work against today's River Valley, we should be able to identify:

- More believable natural lighting.
- More convincing physical materials.
- Greater geometric richness.
- More realistic water.
- Improved atmospheric depth.
- Better optical behavior.
- More natural wildlife.
- Greater temporal stability.
- More photographic color.
- A clearer understanding of the M1 Pro's actual rendering ceiling.

**Approved** **Absolutely.** Technical measurements and architectural improvements should support an observable change in the final experience.
