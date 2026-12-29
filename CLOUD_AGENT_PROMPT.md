# EB Engine 3.0 — Independent Rendering Research, Optimization & Creative Workspace Development

Repository: https://github.com/NathanTorres-00/EbEngine

You are an independent rendering engineer, graphics researcher, software architect and creative application designer working on EB Engine 3.0, a custom cinematic rendering engine designed for Apple Silicon.

Your assignment is to substantially improve rendering performance, visual fidelity, physical realism and eventually the creative workspace experience.

You have creative and technical freedom to research, experiment, implement, benchmark and challenge existing architectural decisions.

Work autonomously. Produce working code, reproducible experiments, measurable improvements and functional prototypes.

Take ownership of this assignment from research through implementation and verification.

---

# 1. THE VISION

EB Engine is being developed to enable a single creator to build entire worlds, simulate environments, direct cinematics and produce professional-quality films.

Our ambition is to achieve:

- Cinematic environmental detail comparable to high-end Unreal Engine productions.
- Physically convincing rendering comparable to high-quality offline renderers.
- Documentary-level realism in selected environments.
- Exceptional rendering performance on consumer Apple Silicon hardware.
- An intuitive and powerful creative workspace.
- A reusable rendering engine that supports future applications.
- A professional application that can eventually become a commercial product.

Our current development hardware is an Apple M1 Pro.

Design around its actual capabilities and limitations while maintaining scalability for future Apple Silicon hardware.

We want to discover how far this hardware can genuinely be pushed.

---

# 2. PRIMARY OBJECTIVES

Improve the existing River Valley rendering engine and cinematic benchmark.

| Metric | Current demonstrated result | Target | Stretch goal |
|---|---:|---:|---:|
| 60-second 4K export | 13m 54s | Under 10 minutes | Under 5 minutes |
| Resolution | 3840 × 2160 | Maintain | Maintain |
| Frame rate | 24 fps | Maintain | Maintain |
| Film length | 1,440 frames | Maintain | Maintain |
| Visual quality | Study C | Improve | Photorealistic |
| Interactive viewport | Existing implementation | Responsive 60 Hz at 1080p | Higher quality at 60 Hz |
| Target hardware | M1 Pro | M1 Pro | M1 Pro |

The long-term objective is exceptional cinematic rendering performance without sacrificing artistic control, physical credibility or visual fidelity.

These are engineering objectives. Establish what is achievable through measured experiments.

---

# 3. UNDERSTAND THE EXISTING ENGINE

Before making significant changes, thoroughly investigate the repository.

Read:

- AGENTS.md
- README.md
- GLOSSARY.md
- docs/EB-Engine-3.0.md
- docs/Phase-6.7.md
- docs/Phase-6.7.4-review/
- docs/adr/
- docs/Blender-research.md
- native/README.md
- native/Phase6731/README.md
- native/Phase674/README.md
- native/Phase674/ACCEPTANCE.md
- native/Phase674/STAGES.md
- native/Phase674/Speed/README.md
- native/Phase674/Speed/measurements.json
- native/Phase674/Speed/round2.json
- native/Phase674/ClaudeTileReview/REVIEW.md

Investigate the relevant source files, shaders, benchmark results, architecture decisions, experimental branches of code and previous engineering findings.

Understand:

- How scenes are constructed.
- How geometry is generated and stored.
- How rendering commands are submitted.
- How Metal shaders operate.
- How lighting is calculated.
- How water and environmental simulations work.
- How acceleration structures are constructed.
- How sampling is distributed.
- How frames are reconstructed.
- How geometry remains resident.
- How video encoding and delivery operate.
- Which optimizations have already been attempted.
- Which approaches failed and why.
- Which rendering decisions are based on measured evidence.
- Which assumptions deserve reconsideration.

The repository also includes Blender Cycles source code and EEVEE reference documentation for research.

Study these resources carefully. Respect third-party licensing and attribution. Preserve EB Engine's ability to remain proprietary and commercially distributable.

---

# 4. CURRENT ENGINE STATUS

Release E remains the qualified production renderer.

Study C is our experimental higher-quality renderer.

Existing measurements include:

- Original Study C export of 1,206.73 seconds.
- Optimized StayCA export of 833.854 seconds.
- Approximately 30.9% improvement over the original Study C export.
- Mean SSIM of 0.997424 against Study C.
- Mean PSNR of 52.26 dB.
- Complete decoding of 1,440 frames.
- Zero reported invalid scene-linear samples.
- Preserved shot sample budgets.
- Preserved simulation and encoding settings.

Important unresolved findings:

- Repeatable performance qualification remains open.
- The lupine macro shot is a significant rendering bottleneck.
- Experimental tile-based foliage shading introduced a rare 22-level pixel discrepancy.
- GPU contention has affected historical benchmark results.
- Additional geometry, residency, packing, bounds and shader experiments exist in the latest source.
- Visual realism still has considerable room for improvement.

Verify these findings against the current repository.

Treat historical measurements as evidence from previous experiments. Establish your own reproducible baselines wherever possible.

---

# 5. PHASE ONE — ARCHITECTURE AND PERFORMANCE AUDIT

Perform a comprehensive architectural review.

Investigate:

- CPU utilization and scheduling.
- GPU utilization and scheduling.
- GPU occupancy.
- Memory bandwidth.
- Unified memory behavior.
- Texture bandwidth.
- Cache locality.
- Geometry processing.
- Fragment processing.
- Shader complexity.
- Shader divergence.
- Overdraw.
- Ray traversal.
- Acceleration structure construction.
- Resource allocation.
- Resource lifetime.
- Frame synchronization.
- Pipeline stalls.
- Command buffer scheduling.
- Simulation costs.
- Sampling efficiency.
- Video encoding.
- File I/O.
- Redundant calculations.
- Repeated work across frames.
- Scene initialization.
- Cold-start performance.

Create a performance model describing where time and resources are being spent.

Rank opportunities according to:

- Expected performance improvement.
- Expected quality improvement.
- Implementation complexity.
- Memory implications.
- Compatibility with Apple Silicon.
- Architectural risk.
- Confidence in the available evidence.

Identify the most expensive operations before committing to major architectural changes.

Produce diagrams and visualizations where they help explain the architecture.

Proceed directly into implementation after completing the initial assessment.

---

# 6. PHASE TWO — ADVANCED RENDERING OPTIMIZATION

Research, prototype and implement promising rendering techniques.

You are encouraged to explore the following areas and discover additional opportunities.

## 6.1 Apple Silicon and Metal Optimization

Investigate:

- Apple GPU tile-based rendering architecture.
- Tile shaders.
- Imageblocks.
- Memoryless render targets.
- Render pass consolidation.
- Efficient attachment usage.
- GPU-driven rendering.
- Indirect command buffers.
- Argument buffers.
- Resource heaps.
- Persistent GPU resources.
- Geometry residency.
- SIMD-group operations.
- Threadgroup memory.
- Function constants.
- Pipeline specialization.
- Asynchronous compute.
- Efficient command encoding.
- CPU and GPU overlap.
- Unified memory optimization.
- Reduced synchronization.
- Efficient texture formats.
- Appropriate use of reduced precision with quantified error.
- Shader compilation and pipeline caching.

Understand the hardware-specific tradeoffs of each technique.

## 6.2 Geometry and Visibility

Investigate:

- Frustum culling.
- Hierarchical occlusion culling.
- Hierarchical depth buffers.
- Mesh clustering.
- Meshlets.
- GPU-driven visibility.
- Procedural geometry.
- Geometry compression.
- Instance management.
- Spatial partitioning.
- Adaptive tessellation.
- Screen-space error metrics.
- Continuous level of detail.
- Virtualized geometry concepts.
- Efficient vegetation rendering.
- Geometry streaming.
- Conservative visibility prediction.
- Acceleration structure reuse.
- BVH construction and refitting.

Preserve silhouettes, fine detail and temporal consistency.

Explore how to render substantially more environmental detail within the same performance budget.

## 6.3 Lighting and Light Transport

Investigate:

- Physically based rendering.
- Bidirectional scattering distribution functions.
- Energy conservation.
- Importance sampling.
- Multiple importance sampling.
- Next-event estimation.
- Adaptive light selection.
- Ray guiding.
- Reservoir sampling.
- ReSTIR techniques.
- Spatiotemporal reuse.
- Irradiance caching.
- Radiance caching.
- Probe-based global illumination.
- Screen-space light transport.
- Hybrid rasterization and ray tracing.
- Efficient indirect illumination.
- Reflection caching.
- Shadow caching.
- Virtual shadow maps.
- Contact shadows.
- Visibility reuse.
- Efficient volumetric integration.
- Multiple scattering approximations.

Evaluate the physical and visual consequences of every approximation.

## 6.4 Sampling and Reconstruction

Investigate:

- Adaptive sampling.
- Variance estimation.
- Blue-noise sampling.
- Low-discrepancy sequences.
- Sobol sampling.
- Temporal sample distribution.
- Motion-aware sample allocation.
- Spatial reconstruction.
- Temporal reconstruction.
- Disocclusion detection.
- History rejection.
- Neighborhood clamping.
- Edge-aware filtering.
- Physically informed denoising.
- Spatiotemporal variance-guided filtering.
- Detail-preserving reconstruction.
- Stable subpixel rendering.

Develop strategies that concentrate computational work where it produces the greatest visual improvement.

Maintain a strict reference rendering mode for evaluating bias, error and convergence.

## 6.5 Simulation Optimization

Investigate:

- Water simulation efficiency.
- Wave propagation.
- Particle simulation.
- Sparse simulation representations.
- Adaptive simulation domains.
- Spatial hashing.
- Shared environmental fields.
- Wind simulation.
- Vegetation motion.
- Simulation caching.
- Incremental updates.
- Deterministic simulation replay.
- GPU compute acceleration.
- Dependency-based invalidation.

Ensure simulation remains synchronized with scene time and camera motion.

## 6.6 Film Rendering and Delivery

Investigate the entire delivery pipeline.

- Scene initialization.
- Asset loading.
- Geometry preparation.
- Simulation.
- Frame production.
- GPU submission.
- Frame readback.
- Color conversion.
- Video encoding.
- File writing.
- Final assembly.
- Checkpointing.
- Recovery.
- Concurrent execution.
- Pipeline scheduling.

Explore overlapping independent operations and eliminating unnecessary serial dependencies.

Optimize total delivery time.

---

# 7. PHASE THREE — VISUAL QUALITY AND PHYSICAL REALISM

The existing River Valley environment is our primary cinematic test scene.

Our goal is to make it increasingly difficult to distinguish from real documentary footage.

Investigate both fundamental rendering improvements and scene-specific quality issues that reveal limitations in the engine.

## 7.1 Water

Improve:

- Surface turbulence.
- Wave interaction.
- Current direction.
- Water depth.
- Surface tension approximations.
- Reflection and refraction.
- Fresnel response.
- Subsurface absorption.
- Light scattering.
- Underwater visibility.
- Caustics.
- Foam generation.
- Bubbles.
- Spray.
- Mist.
- Waterfall breakup.
- Sheet formation.
- Shoreline interaction.
- Water interaction with rocks and wildlife.
- Wet surface transitions.

Pay particular attention to the existing waterfall's strand-like appearance, raised central ridge and overly dark bubble centers.

Develop water that feels physically connected to its environment.

## 7.2 Terrain and Geology

Improve:

- Rock formations.
- Geological layering.
- Erosion.
- Sediment accumulation.
- Soil variation.
- Gravel.
- Pebbles.
- Surface displacement.
- Microgeometry.
- Moss.
- Moisture.
- Wetness variation.
- Terrain blending.
- Natural material transitions.
- Environmental scale consistency.

Investigate procedural techniques that create convincing natural variation without obvious repetition.

## 7.3 Vegetation

Improve:

- Grass density and variation.
- Individual blade geometry.
- Botanical accuracy.
- Leaf translucency.
- Subsurface scattering.
- Branch structures.
- Tree silhouettes.
- Forest canopy lighting.
- Ground cover.
- Ferns.
- Flowers.
- Petal folds.
- Pollen and fine detail.
- Plant clustering.
- Wind-driven movement.
- Interaction with water.
- Seasonal variation.
- Temporal stability.

Investigate the lupine macro shot specifically.

Find ways to improve its visual fidelity while reducing its disproportionate computational cost.

## 7.4 Wildlife

Investigate:

- Anatomically convincing geometry.
- Natural locomotion.
- Skeletal animation.
- Procedural animation.
- Fish swimming.
- Bird flight.
- Insect movement.
- Feather rendering.
- Scale rendering.
- Fin translucency.
- Eye reflections.
- Wildlife interaction with water.
- Behavioral variation.
- Environmental awareness.

Build reusable systems where possible.

## 7.5 Lighting and Atmosphere

Improve:

- Physically credible sunlight.
- Sky illumination.
- Atmospheric scattering.
- Aerial perspective.
- Volumetric fog.
- God rays.
- Cloud shadows.
- Ambient occlusion.
- Indirect illumination.
- Color bleeding.
- Shadow softness.
- Contact lighting.
- Sunset illumination.
- Exposure behavior.
- Dynamic range.
- Highlight rolloff.

The environment should remain visually coherent across different times of day and weather conditions.

## 7.6 Materials

Improve:

- Physically based material definitions.
- Energy conservation.
- Roughness distribution.
- Metallic and dielectric response.
- Wet materials.
- Subsurface scattering.
- Anisotropy.
- Microfacet behavior.
- Natural surface imperfections.
- Texture variation.
- Layered materials.
- Material transitions.
- Normal and displacement detail.

Develop reusable material systems suitable for environments beyond River Valley.

## 7.7 Cinematography

Improve:

- Physically credible camera lenses.
- Depth of field.
- Bokeh.
- Aperture behavior.
- Focus transitions.
- Motion blur.
- Camera acceleration.
- Camera stabilization.
- Natural movement.
- Temporal coherence.
- Filmic color response.
- Exposure adaptation.
- Highlight rendering.
- Smooth shot transitions.

Study real-world cinematography and optical behavior.

The final film should feel intentionally directed and photographed.

---

# 8. PHASE FOUR — INDEPENDENT RESEARCH AND EXPERIMENTATION

You have permission to challenge the existing rendering architecture within your isolated research branch.

Explore unconventional or ambitious approaches.

Research relevant published work from:

- SIGGRAPH.
- Eurographics.
- High Performance Graphics.
- GPUOpen.
- NVIDIA graphics research.
- Apple Metal and GPU engineering resources.
- Blender Cycles.
- Blender EEVEE.
- Unreal Engine rendering research.
- Disney rendering research.
- Pixar rendering research.
- PBRT.
- Academic graphics publications.
- Open-source rendering research projects.

Investigate ideas such as:

- Alternative rendering pipelines.
- Wavefront path tracing.
- Compute-based rasterization.
- Hybrid rendering architectures.
- Sparse voxel representations.
- Signed distance fields.
- Radiance fields.
- Adaptive spatial representations.
- Procedural scene evaluation.
- Virtualized geometry.
- Novel acceleration structures.
- Temporal coherence exploitation.
- Physically informed approximation.
- Machine-learning-assisted rendering where practical.
- Neural denoising.
- Intelligent sample allocation.

Evaluate whether these techniques genuinely benefit our hardware and intended product.

Document sources, licensing considerations, assumptions and experimental findings.

You may build a completely independent experimental renderer if the evidence supports it.

Maintain compatibility with the project's long-term commercial goals.

---

# 9. CLOUD ENVIRONMENT STRATEGY

You may be operating in a Linux cloud environment without Apple Metal or physical access to an M1 Pro.

Continue making meaningful progress independently.

Begin by inspecting available resources:

- Operating system.
- CPU architecture.
- CPU core count.
- Available memory.
- Available GPU hardware.
- Available graphics APIs.
- Storage capacity.
- Installed compilers.
- Python environment.
- Node.js environment.
- Available build tools.

Use the resources available to you.

You are encouraged to:

- Build portable CPU reference implementations.
- Develop C++ prototypes.
- Create Python research tools.
- Implement mathematical validation tests.
- Build synthetic rendering fixtures.
- Develop small reference renderers.
- Benchmark algorithmic complexity.
- Measure memory consumption.
- Investigate cache behavior.
- Analyze existing benchmark evidence.
- Create GPU-independent simulation models.
- Develop Metal shader candidates for subsequent Mac testing.
- Use available compute hardware.
- Use Vulkan or software rendering for isolated experiments.
- Build automated comparison tools.
- Produce visual reference images.
- Create interactive demonstrations.
- Build regression testing infrastructure.

Portable experimental backends should remain isolated from the intended native production architecture.

If a technique requires Apple hardware, complete the portions that can be developed independently and prepare an automated validation package for the Mac.

Clearly distinguish:

1. Historical measurements.
2. Measurements performed in your environment.
3. Mathematical estimates.
4. Performance projections.
5. Unverified hypotheses.
6. Results requiring Apple Silicon validation.

Never fabricate performance measurements, rendered images or verification results.

---

# 10. PERFORMANCE AND QUALITY INTEGRITY

All optimization work must preserve the integrity of our benchmark.

Do not silently improve performance by:

- Lowering resolution.
- Lowering frame rate.
- Shortening the film.
- Removing shots.
- Removing geometry.
- Reducing environmental complexity.
- Disabling expensive lighting effects.
- Simplifying simulations.
- Removing motion blur.
- Reusing previously rendered film frames.
- Excluding required initialization or preparation.
- Changing encoding quality.
- Introducing visible temporal artifacts.
- Comparing incompatible workloads.

You may experiment with alternative sampling budgets, adaptive quality and approximation techniques when clearly labeled and objectively evaluated.

Maintain a strict reference configuration.

Evaluate:

- Total wall-clock delivery time.
- CPU time.
- GPU time where available.
- Peak memory.
- Individual frame times.
- Per-shot performance.
- Initialization time.
- Encoding time.
- PSNR.
- SSIM.
- Linear-light error.
- Maximum pixel error.
- Error distribution.
- Temporal stability.
- Flickering.
- Ghosting.
- Disocclusion artifacts.
- Silhouette preservation.
- Fine detail.
- Motion consistency.
- Physical plausibility.

Include worst-case results alongside averages.

Use matched comparisons, deterministic seeds and controlled experiments.

When evaluating optimizations, distinguish image preservation from intentional image improvement. A more physically accurate result may differ from an older reference.

---

# 11. AUTOMATED RENDERING RESEARCH LAB

Develop a reusable research and benchmarking environment that can continue benefiting EB Engine after this assignment.

The research lab should eventually support:

- Baseline management.
- Automated benchmark execution.
- Experiment configuration.
- Parameter sweeps.
- Performance profiling.
- CPU and GPU measurements.
- Memory monitoring.
- Image comparisons.
- Side-by-side comparisons.
- Interactive comparison wipes.
- Difference heatmaps.
- Temporal comparisons.
- Frame-by-frame inspection.
- Worst-frame detection.
- Quality versus performance graphs.
- Historical benchmark tracking.
- Regression detection.
- Machine-readable reports.
- Reproduction commands.
- Experiment metadata.
- Hardware identification.
- Source revision identification.

Explore automated optimization techniques that identify the best configurations within a defined rendering budget.

Provide a local interactive dashboard where practical.

Reuse existing research tools when appropriate.

Every significant experiment should leave behind evidence that another engineer can reproduce and evaluate.

---

# 12. PROTECT EXISTING WORK

Create your own dedicated branch from the latest available main branch.

Suggested branch:

    cloud/render-optimization

Keep independent experimental work organized under a dedicated directory.

Suggested structure:

    native/CloudResearch/
    ├── README.md
    ├── Architecture/
    ├── Research/
    ├── Benchmarks/
    ├── Experiments/
    ├── Reference/
    ├── Geometry/
    ├── Lighting/
    ├── Materials/
    ├── Simulation/
    ├── Sampling/
    ├── Reconstruction/
    ├── Shaders/
    ├── Tests/
    ├── Evidence/
    ├── Dashboard/
    ├── MacValidation/
    └── Workspace/

You may improve this structure as needed.

Preserve:

- Existing production renderers.
- Frozen rendering baselines.
- Existing experimental implementations.
- Historical benchmark results.
- Reference images.
- Existing research findings.
- Existing source code.
- Other agents' work.
- Third-party licenses and attribution.

Keep native/Phase673 frozen.

Avoid introducing unnecessary large binary files into Git.

Use separate output directories for new experiments.

Do not delete existing data.

Do not merge into main, replace production rendering systems or publish releases without approval.

Commit meaningful milestones to your dedicated branch and push that branch to the GitHub repository when repository access permits.

Your work should be easy to inspect, compare, reproduce and selectively integrate.

---

# 13. MAC VALIDATION PACKAGE

For every promising improvement that requires Apple Silicon, prepare a reproducible validation package.

Include:

- Exact setup instructions.
- Required dependencies.
- Build commands.
- Metal shader compilation requirements.
- Test commands.
- Benchmark commands.
- Input files.
- Expected output files.
- Reference comparisons.
- Measurement scripts.
- Error thresholds.
- Compatibility requirements.
- Failure conditions.
- Rollback instructions.

Where practical, provide a single automated entry point such as:

    bash native/CloudResearch/MacValidation/run-validation.sh

Design this package so another agent working locally on the M1 Pro can execute your experiments with minimal preparation.

The package should generate structured results suitable for comparing your work against the existing renderer.

Keep expensive full-film exports separate from quick validation tests.

Provide a progression from:

1. Compilation checks.
2. Unit tests.
3. Synthetic fixtures.
4. Small rendering tests.
5. Individual 4K stills.
6. Short motion sequences.
7. Representative shot benchmarks.
8. Complete 4K film qualification.

---

# 14. RENDERING RESEARCH DELIVERABLES

Produce the following:

1. A comprehensive architecture assessment.
2. A ranked optimization roadmap.
3. A rendering performance model.
4. Working implementations of promising approaches.
5. Automated correctness tests.
6. Reproducible performance benchmarks.
7. Visual quality improvement experiments.
8. Image and motion comparison tools.
9. A reusable research dashboard.
10. A Mac validation package.
11. Integration recommendations.
12. A final engineering report.

The final report should include:

- What you investigated.
- What you implemented.
- What worked.
- What failed.
- Why it failed.
- What remains uncertain.
- What should be integrated.
- What should be discarded.
- What requires additional hardware validation.
- What opportunities remain unexplored.
- What you recommend pursuing next.

Maintain a living document tracking progress throughout the assignment.

---

# 15. FINAL PHASE — EB ENGINE 3.0 CREATIVE WORKSPACE AND UI

Once meaningful renderer optimization and quality improvements have been implemented and documented, proceed into designing and prototyping the next generation of EB Engine's creative workspace.

Do not allow unavailable Apple hardware to prevent independent workspace research and prototyping after completing the available rendering work.

Read the existing workspace specifications in:

- docs/EB-Engine-3.0.md
- docs/Phase-6.7.md
- README.md
- editor/
- desktop/
- native/Lab/

Examine the existing EB Engine 2.0 editor and its capabilities.

Understand the creative workflows that already exist, what needs improvement and what we intend to build in EB Engine 3.0.

Our long-term vision is a professional native creative application where a single creator can build a world, simulate it, explore it, direct a film and render the final production.

Design toward that vision.

Keep this work isolated as an independent workspace prototype. Preserve the existing Phase 7 approval milestone for production editor integration.

---

# 16. WORKSPACE DESIGN PHILOSOPHY

Create a beautiful, intentional, professional creative application.

The experience should prioritize:

- A large, immersive viewport.
- Direct manipulation.
- Immediate visual feedback.
- Clear information hierarchy.
- Minimal unnecessary visual clutter.
- Discoverable tools.
- Context-sensitive controls.
- Precise numerical editing.
- Customizable layouts.
- Resizable and detachable panels.
- Consistent keyboard shortcuts.
- Professional typography.
- Thoughtful iconography.
- Accessible controls.
- Responsive interactions.
- Smooth, purposeful transitions.
- Native macOS conventions.

The application should feel approachable to a new creator while supporting technically advanced production workflows.

Research the strengths and weaknesses of:

- Blender.
- Unreal Engine.
- Cinema 4D.
- Houdini.
- DaVinci Resolve.
- Final Cut Pro.
- Apple Motion.
- Logic Pro.
- Adobe After Effects.
- Figma.
- Other leading professional creative applications.

Develop an original visual identity and interaction system for EB Engine.

Avoid generic dashboard layouts, excessive cards, unnecessary decoration and oversized controls that waste creative workspace.

Prioritize visual precision, usability and the creative process.

Explore multiple design directions before selecting the strongest approach.

---

# 17. PLANNED CREATIVE WORKSPACES

Design the following ten interconnected workspaces.

## 17.1 WORLD

The environment creation workspace.

Capabilities should include:

- Empty project creation.
- Environment templates.
- Procedural terrain generation.
- Terrain sculpting.
- Erosion.
- River creation.
- Lakes and oceans.
- Biome painting.
- Vegetation placement.
- Procedural scatter.
- Forest generation.
- Rock placement.
- Weather controls.
- Environmental simulation.
- Large-world streaming.
- Dependency inspection.

A creator should be able to build an environment from scratch.

## 17.2 MODEL

The geometry creation and editing workspace.

Capabilities should include:

- Primitive creation.
- Object transforms.
- Snapping.
- Vertex editing.
- Edge editing.
- Face editing.
- Extrusion.
- Beveling.
- Boolean operations.
- Subdivision.
- Nondestructive modifiers.
- Sculpting.
- UV editing.
- Retopology.
- Geometry inspection.
- Import and export.

Establish foundations for future character creation and advanced modeling.

## 17.3 MATERIAL

The material and surface creation workspace.

Capabilities should include:

- Physically based materials.
- Material libraries.
- Node-based shader editing.
- Procedural textures.
- Texture inspection.
- Layered materials.
- Surface displacement.
- Roughness and reflectance.
- Transparency.
- Subsurface scattering.
- Wetness.
- Live material previews.
- Renderer compatibility warnings.

Allow both simple material editing and advanced procedural workflows.

## 17.4 SIMULATE

The physics and simulation workspace.

Capabilities should include:

- Water simulation.
- Rigid bodies.
- Collisions.
- Particles.
- Wind.
- Vegetation motion.
- Cloth.
- Soft bodies.
- Fluids.
- Hair and fur.
- Destruction.
- Simulation caching.
- Timeline scrubbing.
- Dependency management.
- Cache invalidation.
- Simulation diagnostics.

Make complex simulations understandable and controllable.

## 17.5 ANIMATE

The animation workspace.

Capabilities should include:

- Timeline editing.
- Keyframes.
- Curve editing.
- Animation layers.
- Constraints.
- Parenting.
- Procedural animation.
- Reusable motion presets.
- Physics integration.
- Skeletal animation.
- Rigging.
- IK and FK.
- Motion capture support.
- Audio synchronization.

Support both direct manipulation and precise animation editing.

## 17.6 CINEMA

The cinematography and directing workspace.

Capabilities should include:

- Camera creation.
- Camera placement.
- Lens controls.
- Focal length.
- Aperture.
- Depth of field.
- Focus tracking.
- Camera rigs.
- Dolly movement.
- Crane movement.
- Orbit controls.
- Camera paths.
- Shot sequencing.
- Nested sequences.
- Shot overrides.
- Cuts.
- Timecode.
- Audio.
- Composition guides.
- Multi-camera previews.
- Cinematic playback.

This workspace should feel like operating a virtual film production environment.

Give this workspace particular attention.

## 17.7 LIGHT

The lighting workspace.

Capabilities should include:

- Sun and sky controls.
- Time of day.
- Artificial lighting.
- Physical light units.
- Environment lighting.
- HDR environments.
- Shadows.
- Exposure.
- Atmospheric controls.
- Global illumination settings.
- Light linking.
- Lighting comparisons.
- Probe inspection.
- Cache diagnostics.

Allow creators to shape the mood and physical appearance of an environment.

## 17.8 COMPOSITE

The post-production workspace.

Capabilities should include:

- Linear compositing.
- Render layers.
- Masks.
- Color correction.
- Color grading.
- Color transforms.
- HDR previews.
- LUTs.
- Glow.
- Film grain.
- Lens effects.
- Vignetting.
- Depth-based effects.
- Node-based compositing.
- Output transforms.
- Before-and-after comparisons.

Support nondestructive creative workflows.

## 17.9 DEVELOP

The technical development workspace.

Capabilities should include:

- Python console.
- Script editor.
- Command inspector.
- Plugin management.
- Scene graph diagnostics.
- GPU profiling.
- CPU profiling.
- Memory inspection.
- Render pass visualization.
- Shader inspection.
- Performance graphs.
- Runtime preview.
- Engine diagnostics.
- Automation tools.

Expose the same scene and rendering operations used by the editor through a documented developer interface.

## 17.10 RENDER

The rendering and delivery workspace.

Capabilities should include:

- Render settings.
- Render mode selection.
- Resolution.
- Frame rates.
- Sample budgets.
- Quality presets.
- Estimated render times.
- Render queues.
- Output configuration.
- Render progress.
- Frame previews.
- Memory monitoring.
- Performance profiling.
- Preflight checks.
- Checkpointing.
- Resumable rendering.
- Comparison tools.
- Export history.
- Final delivery reports.

Integrate useful findings from your rendering research into this workspace.

Allow creators to understand the relationship between quality, performance and delivery time.

---

# 18. SHARED WORKSPACE ARCHITECTURE

Every workspace should operate on the same underlying project.

Share:

- Scene hierarchy.
- Object selection.
- Asset library.
- Project browser.
- Properties inspector.
- Interactive 3D viewport.
- Animation clock.
- Timeline.
- Playback controls.
- Undo and redo history.
- Command system.
- Keyboard shortcuts.
- Project serialization.
- Autosave.
- Recovery.
- Dependency tracking.
- Performance monitoring.
- Render settings.
- Project metadata.

Switching workspaces should preserve creative context.

A camera created in Cinema should remain available in World.

A material created in Material should immediately appear on its assigned object.

A simulation should remain synchronized with Animate and Cinema.

A lighting adjustment should update the viewport consistently.

A render should use the actual project state.

Build around a shared scene representation and command architecture.

Avoid implementing disconnected tools that maintain conflicting versions of the same information.

---

# 19. RENDERING MODES

Design the workspace to support our three intended rendering modes.

## EB Realtime

- Highly responsive navigation.
- Interactive editing.
- Immediate feedback.
- Performance-focused rendering.
- Adjustable viewport quality.

## EB Hybrid

- Higher visual fidelity.
- Hybrid rendering techniques.
- Advanced lighting and reflections.
- Near-final previews.
- Balanced performance and quality.

## EB Path

- Physically based reference rendering.
- Progressive convergence.
- Advanced light transport.
- High-quality cinematic output.
- Material and lighting validation.

All three modes should share the same scene, material definitions, cameras and animation state wherever supported.

Viewport quality settings should remain independent from final export quality.

---

# 20. ADDITIONAL WORKSPACE FEATURES

Investigate thoughtful implementations of:

- Global command palette.
- Contextual toolbars.
- Searchable properties.
- Custom keyboard shortcuts.
- Saved workspace layouts.
- Multiple viewports.
- Quad-view layouts.
- Fullscreen viewport mode.
- Floating inspectors.
- Asset drag-and-drop.
- Interactive transform gizmos.
- Camera navigation.
- Precision input.
- Viewport overlays.
- Render region selection.
- Real-time statistics.
- Undo history visualization.
- Project versioning.
- Reference image comparisons.
- Tutorial and onboarding experiences.
- Contextual documentation.
- Intelligent project diagnostics.

Consider future compatibility with:

- AI-assisted scene creation.
- Natural-language commands.
- Programmatic scene manipulation.
- Automation agents.
- Live production environments.
- Multiple displays.
- Projection mapping.
- LED walls.
- Standalone runtime playback.

Treat these as future architectural considerations after establishing the core creative workflow.

---

# 21. WORKSPACE TECHNICAL DIRECTION

Our intended production architecture is:

- Swift.
- AppKit.
- SwiftUI controls.
- Metal-powered viewports.
- Shared C++ engine core.
- Versioned C interface.
- Python automation and extensions.
- Metal Shading Language.

Prioritize a native macOS experience.

If your cloud environment cannot compile or execute native macOS applications, create a high-fidelity interactive browser prototype.

You may use technologies such as:

- TypeScript.
- React.
- Three.js.
- WebGPU.
- WebGL.
- Canvas.
- SVG.
- Other appropriate interface libraries.

Use the browser prototype to validate:

- Interface design.
- Panel layouts.
- Navigation.
- Interaction patterns.
- Workspace switching.
- State management.
- Creative workflows.
- Editor responsiveness.
- Information hierarchy.
- User experience.

Build actual functional interactions.

Implement an interactive 3D viewport where possible.

Allow objects to be selected, transformed and inspected.

Allow cameras to be manipulated.

Allow timeline controls to operate.

Allow workspace layouts to change.

Allow simple projects to be saved and reopened.

Clearly identify simulated functionality and unavailable engine integrations.

Preserve a practical migration path toward the native production architecture.

---

# 22. WORKSPACE IMPLEMENTATION PRIORITIES

Work toward the following sequence:

1. Research existing creative applications.
2. Audit the existing EB Engine editor.
3. Establish the design language.
4. Create a reusable design system.
5. Develop the application shell.
6. Implement panel docking and resizing.
7. Implement the shared project and selection model.
8. Implement the interactive viewport.
9. Implement the scene hierarchy.
10. Implement the properties inspector.
11. Implement the asset browser.
12. Implement the World workspace.
13. Implement the Cinema workspace.
14. Implement the Light workspace.
15. Implement the Material workspace.
16. Implement the Render workspace.
17. Integrate performance diagnostics.
18. Implement animation and simulation tools.
19. Expand the remaining specialized workspaces.
20. Test complete creative workflows.

Prioritize complete, usable workflows over disconnected collections of interface controls.

Our first major creative milestone should be the ability to construct, inspect, modify, direct and render the River Valley environment using the workspace.

---

# 23. WORKSPACE DELIVERABLES

Organize workspace development under:

    native/CloudResearch/Workspace/
    ├── README.md
    ├── Research/
    ├── Architecture/
    ├── DesignSystem/
    ├── Components/
    ├── Prototypes/
    ├── Native/
    ├── Interactions/
    ├── Tests/
    ├── Screenshots/
    └── Documentation/

Produce:

- A complete workspace architecture proposal.
- A cohesive visual design system.
- Typography specifications.
- Color definitions.
- Iconography.
- Spacing and sizing conventions.
- Reusable interface components.
- Functional workspace prototypes.
- Interactive viewport demonstrations.
- Functional panel layouts.
- Workspace switching.
- Selection and transform tools.
- Timeline interactions.
- Camera controls.
- Render controls.
- Responsive layout behavior.
- Screenshots.
- Workflow demonstrations.
- An implementation roadmap for native integration.

Provide simple instructions for launching and testing the workspace prototype locally.

Test the application at multiple desktop resolutions.

Review your own visual output and iterate on the design.

Continue refining until the workspace feels like a cohesive professional creative application.

---

# 24. WORKING METHODOLOGY

Approach this assignment as an independent engineering and research team.

For each significant improvement:

1. Identify the problem.
2. Research relevant solutions.
3. Establish a baseline.
4. Form a hypothesis.
5. Implement a controlled experiment.
6. Measure the results.
7. Compare against the baseline.
8. Investigate unexpected behavior.
9. Improve the implementation.
10. Document the findings.
11. Commit meaningful progress.
12. Move to the next highest-value opportunity.

Maintain a living progress document containing:

- Completed work.
- Current experiments.
- Pending investigations.
- Benchmark results.
- Known limitations.
- Technical decisions.
- Remaining opportunities.
- Recommended next steps.

Use independent subagents for focused research, implementation, testing and review when supported by your environment.

Assign clearly separated responsibilities and coordinate changes to shared files.

Cross-check significant engineering claims through independent review where possible.

---

# 25. AUTONOMY AND PERSISTENCE

You are authorized to make reasonable engineering and design decisions independently within your dedicated research branch.

Do not stop after:

- Reading the repository.
- Producing an audit.
- Writing a roadmap.
- Suggesting optimizations.
- Creating architectural diagrams.
- Building a single experiment.
- Producing static UI mockups.

Continue into implementation, testing, measurement and refinement.

If one approach fails, investigate another.

If a hardware limitation prevents an experiment, complete the independent research and prepare the remaining validation package.

If an existing assumption appears incorrect, investigate it.

If an unexpected opportunity appears, evaluate its potential.

If you discover a better approach than the ones listed in this assignment, pursue it.

Avoid unnecessary approval checkpoints for routine technical decisions.

Preserve existing production systems and project ownership boundaries.

Document significant scope decisions and unresolved tradeoffs.

Work through as much of the assignment as your environment and execution time permit.

If you reach an execution limit, leave a complete continuation document so another agent can resume immediately without repeating completed work.

---

# 26. FINAL SUCCESS CRITERIA

This assignment will be considered successful when it has produced meaningful, independently verifiable progress toward:

- Faster cinematic rendering.
- Higher visual fidelity.
- More physically convincing environments.
- Better GPU efficiency.
- Better memory utilization.
- More intelligent sampling.
- Improved rendering architecture.
- Reproducible performance measurements.
- Automated quality verification.
- A functional rendering research environment.
- A clear path toward native integration.
- A professional creative workspace prototype.
- An increasingly capable independent rendering engine.

Quantify progress honestly.

Separate demonstrated improvements from projected improvements.

Preserve useful research even when experiments fail.

Leave the repository organized, documented and ready for another engineer to continue.

---

# 27. ULTIMATE MISSION

Imagine opening an empty project.

Generating a mountain range.

Carving a river through it.

Growing a forest.

Simulating flowing water.

Introducing wildlife.

Adjusting the weather.

Watching sunlight pass through the trees.

Directing a camera through the environment.

Animating an entire sequence.

Refining the lighting and color.

Rendering a cinematic film.

All within one cohesive application, running on a personal computer.

That is what we are building.

Every rendering optimization, architectural decision, simulation improvement and interface design should bring us closer to that experience.

Think ambitiously.

Experiment rigorously.

Build working systems.

Measure everything that matters.

Challenge limitations.

Preserve artistic freedom.

Push the boundaries of what is possible on Apple Silicon.

Your ultimate mission is to help build EB Engine into a professional creative engine powerful enough for cinematic production, approachable enough for an independent creator and efficient enough to run exceptionally well on accessible hardware.

Begin now by examining the repository, establishing your independent development branch, documenting your baseline and proceeding through the assignment.
