# Phase 6.7 · River Valley implementation plan

**Ready for review · 144 decisions across nine rounds · Implementation pending**

## Executive summary

First reproduce Phase 6.6 and try to export the same film in under ten minutes. Put measured savings toward a more convincing river, wildlife and vegetation. Keep the production ceiling at 15 minutes for a complete 60-second, 3840 × 2160, 24 fps cold export on the 16-core GPU, 16 GB M1 Pro. A ten-minute miss is a research result. A production miss keeps the release open.

Judge the change in motion. Look for a butterfly bending the lupine, a trout adjusting to the current, and an eagle disturbing water whose reflection follows the same event. Compare identical camera paths first. Give the cinematic cut its own review so better framing cannot conceal a regression.

| Decision | Evidence required |
| --- | --- |
| Can we recover 156.42 seconds? | Three qualifying exports of unchanged content under 600 seconds each, or a measured limit and best equivalent result |
| Does the new film earn the time? | Matched 6.6 and 6.7 playback plus the recut, with separate cold timings and named improvements |
| What does an extra 40 minutes buy? | An extended film within 3,300 seconds, synchronized to the production cut with visible gains and isolated costs |
| When do we start the editor? | After stabilization, Cycles and EEVEE comparisons, and a joint decision on further realism work |

**Review path** · [Execution](#execution-roadmap) · [Timing](#benchmark-contract) · [Evidence](#visual-review-and-iteration) · [Delivery](#films-and-editorial-plan) · [Risks](#risks-and-recovery) · [Acceptance](#completion-checklist) · [Decision index](#decision-index)

The first half defines delivery. The discipline sections below the decision index specify the techniques, assets and experiments for each milestone. All milestones and checks are pending. The only measured results on this page come from earlier phases.

## Execution roadmap

Use a separate native/Phase67 development tree on a local codex/phase-6-7 branch once implementation begins. First inventory untracked native sources and documents, record file hashes, preserve source and reproducible configurations in a reviewed baseline commit, and verify a clean rebuild. Keep originals, large outputs, Blender checkout and caches outside ordinary Git history. Record their paths, hashes and recovery locations. No push or external publication.

Each row identifies the implementation work and the evidence needed to advance. Dependencies refer to the numbered milestones below. Start independent research and asset preparation early. Integrate production features after the optimization control is frozen. Recheck cost against the last accepted build after every merge.

| Phase | Work and dependencies | Evidence to advance |
| --- | --- | --- |
| 6.7.0 · Performance foundation | Start from the archived film. Execute A–L below. | Reproducible equivalent-quality result, strict and adaptive timings, missed targets disclosed |
| 6.7.1 · Renderer architecture | After 0, migrate passes individually to a render graph. Add memory tracking and bounded submission. | Match the control through all eight cuts. Test resource lifetimes and interruption recovery |
| 6.7.2 · Asset pipeline | After 1, automate offline Blender conversion, provenance checks and native asset loading. | Reimport a rig, scanned rock and tree. Verify dimensions, pose, materials, rights and memory offline |
| 6.7.3 · Physical materials | After 2, implement shared surface and volume definitions. Add material and geometry detail tests. | Matched spheres, wet stone, petals and scales under fixed light with channel views |
| 6.7.4 · Reference path tracer | After 1 and 3, build Metal ray queries, camera rays, light sampling and progressive paths. | Convergence plots for the Cornell box and a natural subject, Cycles comparison and peak memory |
| 6.7.5 · Hybrid lighting | After 4, allocate rays and probes by shot. Integrate dynamic shadows, reflections and filtering. | Isolated on/off sequence, cost, motion stability and error against reference |
| 6.7.6 · Terrain and geology | After 2 and 3, rebuild ledges, banks, riverbed and material displacement. | Low-angle and wide comparisons, watertight collision boundaries and matching silhouettes |
| 6.7.7 · Water simulation | After 1 and 6, connect river flow to local 3D regions. Track volume, momentum and foam. | Flow and displacement tests, leakage and residual plots, throughput and cache costs |
| 6.7.8 · Waterfall and whitewater | After 5 and 7, connect sheets, breakup, impact, underwater air and mist. | Waterfall laboratory at normal and slow speed, no repeating impact or domain seam |
| 6.7.9 · Underwater rendering | After 8, integrate absorption, caustics, two-sided surface views and housing effects. | Crossing sequence above and below water, stable waterline and illuminated riverbed |
| 6.7.10 · Wildlife architecture | After 1 and 2, evaluate rigs, clips, behavior, skinning, subframes and collision proxies. | Deterministic replay and deformation at fractional frames with synchronized motion vectors |
| 6.7.11 · Eagle | After 5, 7 and 10, construct flight anatomy, groom, aerodynamic response and talon contact. | Flight portrait, bank and strike studies with shadow, reflection and splash alignment |
| 6.7.12 · Trout | After 9 and 10, implement scales, eyes, articulated swimming, fin response and wakes. | Portrait, holding position and evasion in measured currents, visible wake and recovery |
| 6.7.13 · Supporting wildlife | After 10–12, prioritize butterflies, dragonflies and schooling fish. Track remaining species individually. | Mixed-species study with distinct motion and behavior, collision checks and distance transitions |
| 6.7.14 · Forest architecture | After 2, 5 and 6, grow varied trees from habitat, age and light. Stream clustered geometry. | Canopy flythrough, sunlight and treeline studies without repeated silhouettes or popping |
| 6.7.15 · Botanical detail | After 14, rebuild lupine, leaf, meadow, moss and forest floor. | Extreme macro and ground-level studies with attachment, transmission and surface detail |
| 6.7.16 · Environmental physics | After 7, 10 and 15, connect wind, shelter, persistent moisture and weather. | One gust spans canopy, feathers, mist and grass. Verify wetting, drainage and recovery |
| 6.7.17 · Ecosystem integration | After 8–16, couple wildlife, water, vegetation and shared event timing. | Butterfly landing, fish evasion, eagle contact and downstream effects in replayable clips |
| 6.7.18 · Atmosphere and camera | After 5, 9 and 17, tune atmosphere, lens, motion blur and color. | Exposure and chart checks, fog and underwater transitions, clean highlights and cuts |
| 6.7.19 · Production optimization | After 18, search configurations with quality floors. Rebalance cost by measured gains. | Final candidates pass visual screening and repeated cold timing with pressure logs |
| 6.7.20 · River Valley films | After 19, lock the matched film and the cinematic edit. Deliver separate native masters. | Both films decode completely. Check all cuts, timings, side-by-side motion and individual budgets |
| 6.7.21 · Extended and reference | After 20, spend time on proven high-value differences. Render unrestricted selected studies separately. | Extended film meets ceiling and demonstrates visible gains. Reference clips carry explicit costs |
| 6.7.22 · Final validation | After 20 and 21, rerun regression, restoration and benchmark checks. Reconcile decisions. | Evidence bundle, status ledger, remaining limitations and joint review against all 27 checks |

**Early showcase** · After 0, prototype one evergreen, lupine, scanned rock, eagle, trout, waterfall and transparent pool in a short camera move. Start with a small area and one light. Add shared materials at 3 and indirect light at 5. Replace proxies as systems mature. Identify proxy assets and experimental timing visibly. Use this scene to expose scale, interaction and memory problems early.

**Interfaces to freeze at 1** · Define world units, coordinate axes, stable object and material IDs, scene time and shutter samples, seed, camera, color space and immutable asset versions. Make wind, moisture and water queries available through deterministic test fixtures before 16. Replace fixtures with the shared fields at integration. Validate CPU simulation and GPU drawing against the same positions and times.

## Optimization sequence

Keep the original [Phase 6.6 renderer](../native/Phase66/Lab/Renderer.swift) and [film writer](../native/Phase66/Lab/Film.swift) intact. Work in isolated candidate copies. Change one variable per trial before combining winners.

| Step | Experiment | Test |
| --- | --- | --- |
| A | Freeze camera, seed, settings, source, asset and movie hashes. Reproduce the control in a fresh results root. | Compare to the archived 756.42 seconds and explain drift |
| B | Add per-pass GPU intervals, CPU spans, waits, residency, shot and encoder logs. | Reconcile with end-to-end time. Measure instrumentation overhead |
| C | Allocate upscaling resources only when used. Pool compatible transient buffers and remove repeated setup. | Compare peak footprint, allocations and frame hashes |
| D | Batch commands and overlap preparation with bounded GPU work. Fence mutable water and geometry buffers. | Stress cuts and fast motion. Inspect queue gaps and frame order |
| E | Compare existing pipe with pooled Metal-backed hardware encoding. | Confirm timestamps, color, decode and quality at matched encoder settings |
| F | Cull invisible clusters and reuse static geometry. Validate shadow and reflection visibility separately. | Inspect disocclusion, forest edges and off-screen reflectors |
| G | Profile repeated geometry, water shading and resolve work in lupine, river and falls. Hoist sample-independent work. | Report time saved per pass and check silhouettes and specular detail |
| H | Test reuse with depth, normals, motion and object IDs. Reset at cuts or invalid history. | Detect ghosting and sparkle at water and leaf edges |
| I | Explore adaptive samples, rays and detail separately from fixed-work trials. | Compare against native control and reference crops |
| J | Search combinations on short clips, keep candidates with the best cost at each quality level. | Test held-out frames and complete shots for overfitting |
| K | Run repeated alternating full-film controls and finalists. | Verify cold status, motion, image quality, frame sequence and timing |
| L | Archive fastest strict and visually equivalent results. Record compromises separately. | Freeze the winning control and recompute available seconds |

## Benchmark contract

Use the [recorded timings](../native/Phase66/Results/metrics.json), [sample configuration](../native/Phase66/Tools/budgets.json) and [verification logic](../native/Phase66/Tools/verify.py) as the starting evidence. Recheck all trials against both [summary](../native/Phase66/Tools/summary.py) and [settings checks](../native/Phase66/Tools/check.py). Reject an official cold result if any flow, shot, checkpoint or film-dependent cache was reused.

| Shot | Frames inclusive | Samples | Cold seconds | Mean GPU ms |
| --- | --- | --- | --- | --- |
| Clouds | 0–191 | 8 | 95.09 | 438.2 |
| Canopy | 192–383 | 8 | 92.45 | 425.7 |
| Branches | 384–575 | 10 | 83.78 | 379.6 |
| Lupine | 576–767 | 22 | 131.80 | 627.9 |
| River | 768–959 | 10 | 106.56 | 497.5 |
| Waterfall | 960–1151 | 10 | 117.82 | 555.4 |
| Flight | 1152–1319 | 12 | 67.41 | 340.7 |
| Sunset | 1320–1439 | 9 | 52.66 | 374.6 |

**Where time goes** · Lupine, river and waterfall consumed 356.18 seconds. Average frame wall time was 512.93 ms, including GPU work averaging 460.87 ms. CPU waits overlap GPU work. Hiding all 26.93 ms of readback and pipe time would recover at most about 39 seconds. With the remaining overhead fixed, frame wall time must average below 404.31 ms to break ten minutes. Prioritize reducing GPU work.

### Qualification protocol

1. Record M1 Pro core count, memory, OS, toolchain, build ID, power source, thermal state, available storage, pressure and swap. Pin scene, assets, seed, camera motion, shutter, output, color and encoder. Use a different empty run directory for every cold trial.
2. Time from submitting a saved project with imported assets through finalized playable output. Include loading, simulation, probes, all rendering, encoding, joining and final metadata. Report prior asset import, build, verification and review separately. Disclose OS and driver caches. Distinguish cold project state from machine temperature.
3. Screen matched native stills, then short clips spanning motion, cuts and disocclusion. Alternate the control and finalist for three complete pairs on the same machine. Log every run, median, range, slowest result, frame p50/p95/p99, pressure, peak footprint, Metal allocation, thermal state and swap change. Avoid double counting shared memory and concurrent work.
4. Verify all 1,440 frames, 3840 × 2160, exact 24 fps, 60 seconds, ordered timestamps, no dropped or unintended duplicate frames, color metadata, sample settings, source and output hashes. Decode the full movie. Inspect pre-encode stills and synchronized motion across all shots. Hash equality alone cannot qualify a changed renderer.
5. Strict trials preserve sample counts, passes, paths, geometry quality and native visibility. Equivalent trials may use adaptive techniques if side-by-side inspection shows no discernible degradation. Label visible compromises and reduced primary resolution separately. Neither qualifies for the ten-minute claim.
6. Require three consecutive qualifying candidate times below 600 seconds for repeatability. Apply the three-run check to each final production cut at or below 900 seconds and the extended film at or below 3,300 seconds. Report failures alongside successes. Warm, incremental and resumed runs have separate tables.
7. If the target remains out of reach after independent scheduling, GPU-work and adaptive approaches, repeat promising tests. When gains fall within observed run variability or cause visual loss, freeze the fastest equivalent result, document the gap and revisit at 19. Escalate a necessary visible compromise to the production film.

### Reinvestment model

Use the slowest qualifying equivalent run for planning. Reallocate the difference from 900 seconds according to visible improvement per second. At 600 seconds, the initial split below leaves 15 seconds unassigned. If the control exceeds 900 seconds, recover the deficit before adding production cost.

| Area | Share | At 600 seconds |
| --- | --- | --- |
| Water | 25% | 75 s |
| Wildlife | 20% | 60 s |
| Vegetation | 20% | 60 s |
| Lighting and path tracing | 20% | 60 s |
| Materials and microgeometry | 10% | 30 s |
| Reserve | 5% | 15 s |

Charge each shared pass once. Re-measure the combined film because costs overlap. The dashboard model is illustrative until the control qualifies. Use 5-, 8- and 30-minute experiments to study trade-offs separately.

## Visual review and iteration

**Development loop** · Research with source notes and real references. Prototype behind an independent switch. Render, benchmark and inspect. Identify the largest visible defect, change one factor and rerun. Compare with the last accepted result. Promote, optimize, reject or defer with evidence. Repeat automatically through ordinary failures. Preserve a local commit at each verified milestone, with commands, configuration, hashes and a resume point.

**Experiment ledger** · Give each technique an ID, decision range, milestone, hypothesis, reference, build, configuration, input hashes, dependencies, timings, memory, evidence paths, limitations, next action and disposition. Track proposed, researched, prototyped, benchmarked, production, extended, reference, rejected or deferred. Require evidence for progress, a reason and revisit condition for deferral, and a preserved example for rejection. A deferred production requirement remains open.

**Review dashboard** · Update the local timeline after each experiment and submilestone. Highlight major changes in conversation. Filter by wildlife, water, vegetation, lighting or film. Compare any two compatible milestones by camera, frame and time. Mark editorial changes and incompatible controls. Include performance history, memory, quality versus cost, failures and remaining limitations. Missing evidence must show a reason. Use estimates only in explicitly labeled planning views.

| Evidence | Required fields |
| --- | --- |
| Visual comparisons (15) | Phase 6.6, previous accepted, candidate, 15-minute production, extended, native reference, Cycles, real-world reference, interactive wipe, side by side, magnified crops, synchronized playback, slow motion, differences, native downloads |
| Measurements (12) | Complete cold time, frame time, GPU, CPU, memory, simulation, encoding, added cost, remaining budget, thermal behavior, percentage change, measured versus projected |
| Interpretation | Name the frame and subject, what to look for, the remaining defect and the retain, optimize or remove decision |

For small trials report unavailable full-film metrics explicitly. The 6.6 [difference script](../native/Phase66/Tools/difference.mjs) stores whole-version and isolated path changes separately. Use the correct comparison and label the threshold. A changed-pixel percentage measures magnitude alone. Inspect edges, shadows, fine detail, noise and motion at full speed and slow motion.

**Scorecard** · Score geometry, materials, lighting, motion, physics, integration, scale, temporal stability, reference fidelity and performance independently. Visual anchors run from 1 obvious prototype, 2 visibly synthetic, 3 convincing cinematic, 4 strong documentary, to 5 hard to distinguish from the reference under tested conditions. For performance, record seconds, memory and benefit alongside the rating. Explain every rating with a frame or clip. No average overrides a visible regression, missed budget or the user's artistic judgment.

## Films and editorial plan

| Output | Intended use |
| --- | --- |
| A · Original 6.6 | Preserve the existing master and timing record |
| B · Optimized 6.6 | Qualify speed at equal visible quality. Label actual time even when over target |
| C · Matched 6.7 | Keep all eight cameras, times and framing fixed for the main regression comparison |
| D · Cinematic 6.7 | Present the strongest 60-second edit after previewing alternatives |
| E · Extended | Match D for direct comparison. Retain matched benchmark studies against C |
| F · Realism showcase | Selected high-quality studies, clearly separated from timed production |
| G · Evolution | Synchronized milestone history and changes over time |
| H · Technical breakdown | Geometry, materials, light, physics, motion and cost overlays |

Produce native masters for production films and smaller review copies as useful. Freeze the chosen edit before extended comparisons. The time ranges below use inclusive starts and exclusive ends.

| Seconds | Storyboard | Visual test |
| --- | --- | --- |
| 0–7 | Clouds reveal alpine peaks | Atmospheric depth and skyline |
| 7–14 | Descend into evergreens | Detail changes and forest density |
| 14–20 | Sunlight through moving branches | Leaf transmission and synchronized shadows |
| 20–26 | Butterfly lands on a wet lupine | Stem bend, petal detail and dew |
| 26–32 | Follow the rocky river | Terrain-driven flow and wet margins |
| 32–38 | Approach the falls | Breakup, spray and plunging current |
| 38–44 | Cross the surface | Meniscus, bubbles and exposure |
| 44–50 | Follow trout beneath moving light | Scale response, gills and caustics |
| 50–56 | Eagle approaches and disturbs the river | Film both escape and catch options. Check contact and reflected motion |
| 56–60 | Pull back to sunset | Valley scale and highlight rolloff |

## Research map

| Source | First task | Evidence |
| --- | --- | --- |
| [Blender checkout and revisions](Blender-research.md) | Match installed 5.2.3 for references. Keep development comparisons separate. Inspect Cycles Metal BVH and queues, EEVEE tiles, temporal filtering and volume bounds. | Record revision, applicable notices, implementation choices and matched asset renders |
| [Ocean solver](../../Ocean/src/lab/solver.js) and [fluid kernels](../../Ocean/src/lab/fluid.wgsl) | Trace particle transfer, pressure projection and boundary handling. Replace ocean-relative inflow assumptions with river terrain and discharge. | Isolated Metal grid and particle comparisons, convergence, mass balance and timing |
| [Ocean coupling](../../Ocean/src/lab/coupling.wgsl) and [refinement](../../Ocean/src/open/refine.wgsl) | Track exchanged volume, foam and momentum, then test localized refinement near impact and wildlife. | Domain seam, boundary leakage, wake and whitewater studies |
| [Existing river](../native/Phase66/Tools/water.cpp) and [transport](../native/Phase66/Metal/Transport.metal) | Retain original one-way falls and static tracing as controls. Add dynamic objects and displaced water in isolation. | Compare against [saved river diagnostics](../native/Phase66/Results/15/solver.json) and isolated on/off clips |

## Risks and recovery

| Trigger | Response |
| --- | --- |
| Ten minutes missed or timing drifts | Repeat alternating trials, isolate overhead, disclose best equivalent result and revisit at 19 |
| Production exceeds 900 seconds | Rebalance low-value work, preserve a maximum-quality candidate, show the gap and escalate visible compromises |
| Memory pressure, swap growth or thermal slowdown | Reduce queues, residency and simulation extent, pause stress tests and rerun after recovery |
| Disk demand approaches 50 GB or free reserve is threatened | Inventory originals, masters and regenerable caches. Stop growth and obtain approval before exceeding the agreed limit |
| Missing rig or uncertain rights | Try another free source, rebuild locally or present alternatives. Escalate login, contract, purchase, distribution change or upload |
| Simulation leaks, unstable feedback or repeated forcing | Reproduce in controlled cases, refine the step and boundary, isolate one-way fallback and disclose any unmet interaction |
| Ghosting, missing reflections or blur | Invalidate history at cuts, refine visibility and resample affected regions. Compare to a no-reuse control |
| Different reference transforms or asset versions | Compare linear inputs first, record mismatches and rerun with pinned assets and camera |
| Interrupted or corrupt job | Resume only verified dependency-matched checkpoints. Start a new cold run for qualification |
| Scope, visual direction or blocking dependency changes | Preserve the last accepted build, continue independent work and present the specific decision to Nathan |

## Completion checklist

**Performance**

- [ ] 01 · Complete Phase 6.6 optimization research.
- [ ] 02 · Publish sub-ten evidence or the measured limitation.
- [ ] 03 · Verify production cold exports within 15 minutes.
- [ ] 04 · Verify the extended film within 55 minutes with meaningful gains.
- [ ] 05 · Demonstrate repeated stable exports.
- [ ] 06 · Show no sustained excessive memory pressure.

**Visual quality**

- [ ] 07 · Demonstrate better wildlife anatomy and motion.
- [ ] 08 · Demonstrate convincing water physics.
- [ ] 09 · Improve waterfall and underwater scenes.
- [ ] 10 · Demonstrate botanical and ecological fidelity.
- [ ] 11 · Verify material response to light.
- [ ] 12 · Synchronize dynamic reflections and shadows.
- [ ] 13 · Inspect and resolve temporal artifacts to the agreed standard.
- [ ] 14 · Supply complete reference comparisons.

**Engineering**

- [ ] 15 · Document the native Metal architecture.
- [ ] 16 · Rebuild assets through the offline pipeline.
- [ ] 17 · Record asset provenance and permissions.
- [ ] 18 · Complete the agreed path-tracing research.
- [ ] 19 · Automate validation of supported techniques.
- [ ] 20 · Account for experiments and deferred work.
- [ ] 21 · Verify recovery and reproducibility.

**Delivery**

- [ ] 22 · Export and verify all final films.
- [ ] 23 · Complete the comparison dashboard.
- [ ] 24 · Publish the local benchmark history.
- [ ] 25 · Document remaining limitations.
- [ ] 26 · Reconcile the plan with measured outcomes.
- [ ] 27 · Complete joint visual review with Nathan.

After stabilization and a final comparison to Cycles and EEVEE, decide together whether to pursue another realism phase or start the editor. No automatic transition to Phase 7.

## Decision index

| Decisions | Coverage |
| --- | --- |
| 1–10 | Direction, cold budget, reusable systems and eight test scenes |
| 11–21 | Regional setting, realism, distance, interaction, offline workflow and review standards |
| 22–35 | Wildlife roadmap, anatomy, behavior, reactions, fur and cameras |
| 36–52 | Water, optics, validation, preparation and profiles |
| 53–68 | Botanical subjects, ecological generation, wind and shared conditions |
| 69–86 | Renderers, transport, materials, camera, reconstruction and laboratory |
| 87–104 | Asset sourcing, preparation, animation, storage and gallery |
| 105–123 | M1 Pro architecture, scheduling, memory, optimization and qualification |
| 124–128 | Optimization sequence, parity classes, fallback, repeatability and savings |
| 129–131 | Dependencies, early showcase and experiment dispositions |
| 132–137 | Evidence, dashboard history, autonomous iteration, escalation and retained failures |
| 138–141 | Films, edit, scorecards and local recovery history |
| 142–144 | Completion, joint decision on next phase and two review documents |

## Direction

Aim for cinematic quality across the film, documentary realism in selected shots and photorealistic VFX as the stretch target. Use real-world footage to assess each major subject in motion.

Prioritize water physics, wildlife anatomy and motion, and vegetation. Develop materials, lighting and environmental interactions alongside them. Build [reusable engine systems](adr/0001-reusable-river-valley-systems.md). Replacing existing subsystems is allowed.

## Realism standard

Create an original ecosystem drawing primarily from the Canadian Rockies and the Pacific Northwest. Use alpine peaks, evergreen forests, glacial rivers and mossy banks as the setting. Choose references that agree on season, habitat and scale.

Judge each scene on geometry and silhouette, materials, lighting and exposure, movement and inertia, interaction, physical scale, natural variation and temporal stability. Reject convincing stills if the subject moves unnaturally or flickers in motion.

| Viewing distance | What must hold up |
| --- | --- |
| Hero | Extreme close-ups of surface structure and deformation |
| Near | Foreground forms, contact and shadows |
| Mid | Recognizable species, movement and surrounding detail |
| Far | Distant geometry, grouped motion and depth |
| Horizon | Landscape silhouettes and atmospheric perspective |

Budget geometry, textures, simulation and lighting by viewing distance. Check transitions in moving shots. Calibrate dimensions, water depth, velocity and discharge, gravity, mass and acceleration, wind speed and direction, light intensity, exposure, focal length, aperture and shutter.

Build the river interaction test in stages. Follow an eagle's approach through air disturbance, talon contact, spray, spreading ripples, fish and plant response. Check that reflections and shadows follow the same event.

## Performance

Preserve the [Phase 6.6 film](../native/Phase66/Results/15/River-Valley.mp4) and [measurements](../native/Phase66/Results/metrics.json). Its cold export took 756.42 seconds, leaving 143.58 seconds under the 15-minute target.

First optimize a separate copy of Phase 6.6. Aim for a cold export below 600 seconds at the same visible quality. This requires cutting more than 156.42 seconds (20.7%) from the recorded time. Reinvest measured savings in realism. A run under 600 seconds would leave over 300 seconds for improvements within the 900-second production limit. Explore 5- and 8-minute speed experiments separately. Retain the 30-minute comparison point and 55-minute extended ceiling.

Keep the 15-minute profile as the baseline on the M1 Pro for 1,440 native 4K frames at 24 fps. Allow up to 55 minutes when a substantial visible improvement justifies the extra cost. Phase 6.5's [sampling comparisons](../native/Phase65/Results/Compare.html) motivate checking the actual picture before spending more time.

Allow expensive simulation preparation when the result can be reused. Report preparation time, full cold export including preparation, and warm export with validated reuse separately. Keep the 15-minute limit on the cold run.

Allocate the extended profile's additional 40 minutes by shot. Compare water simulation, wildlife and vegetation detail, path-traced lighting and reflections, shadows, transmission, volumetrics, motion accuracy and depth of field. Retain only changes that earn their cost on screen.

## Eight agreed test scenes

| Scene | Subject to assess |
| --- | --- |
| Trout portrait | Anatomy, scales, eyes, fins and swimming |
| Eagle flight | Feather layering, wing deformation and flight dynamics |
| Waterfall laboratory | Fluid breakup, spray and turbulence |
| Underwater pool | Refraction, caustics and suspended matter |
| Forest floor | Moss, soil, roots, fallen leaves and debris |
| Botanical macro | Petals, veins, pollen and dew |
| Wind corridor | Coordinated motion across vegetation |
| River interaction | Wildlife disturbing water and vegetation |

## Wildlife and cinematography

Keep three outputs. Preserve the eight original camera paths for matched benchmarks. Make a second 60-second 4K, 24 fps cut with freedom to reframe and retime the action. Use dedicated studies for wide landscapes, whole animals, faces, extreme close-ups and macro surface detail. Label recut footage separately from matched comparisons.

Aim for AAA cinematic quality across wildlife, documentary realism in production shots and film-quality close-ups as the stretch goal. Prioritize bald eagle, rainbow trout, butterflies, dragonflies and schooling fish. The ecosystem roadmap also includes great blue heron, Canada geese, deer or elk, river otter, bees, black bear and smaller forest birds. Use hero, supporting and background detail according to screen presence.

### Anatomy and movement

- Eagle — joint-constrained skeleton, articulated shoulders, elbows and wrists, muscle deformation, individual primary and secondary flight feathers, contour feathers and down, bending, twisting and separation, gripping talons, beak, tongue, eyelids and gaze, breathing, head stabilization, wetting and shedding, self-shadowing, transmission and wind response. Combine authored clips, procedural corrections, lift, drag, gravity and flight planning around terrain, wind and other animals.
- Trout — accurate proportions, scale patterns and microstructure, directional iridescence, translucent fin rays, articulated spine, independent fins, gill and mouth motion, reflective corneas, muscle and skin deformation, current response, wakes and displacement, caustics and absorption, grouping and avoidance, and sediment disturbance.
- Fur and feathers — develop a reusable Metal system with procedural strand growth, grooming, clumps, variation, layers, anisotropic highlights, scattering, self-shadowing, wind, wetness and body collision. Test strands up close, clusters at mid-distance and surface detail far away.

### Behavior and interaction

Combine repeatable autonomous behavior with directorial overrides. Cover perception, predation, avoidance, feeding, resting, territory, groups, curiosity, habitat, energy, fatigue, weather and obstacles. Support flyover, escape and catch sequences, with either simulated or directed outcomes.

Target two-way animal and water response in the 15-minute profile. Investigate localized multiphysics with reusable preparation. Test approach, evasion, trajectory adjustment, talon entry, displacement, spray, acceleration, downstream waves, shedding, nearby fish response and corresponding light changes.

### Review

Review free assets before integration. Improve them in Blender or build replacements before proposing paid options. Check anatomy against references, silhouettes from multiple angles, normal and slow motion, joint deformation and intersections, environmental contact, lighting and reflections, temporal stability of fur, feathers and scales, reproducibility, M1 Pro cost, three-way comparisons and remaining limitations. Iterate on failed checks.

## Water physics and underwater realism

Target documentary realism, film-quality fluid studies and an independently reusable native Metal water engine. Prioritize rivers, cascades, underwater environments, wildlife and object interaction, spray and mist. The shared design also covers lakes, oceans, rain and puddles, changing water levels and floods, droplets and dew.

### Simulation and terrain

Investigate shallow water equations, FLIP, APIC, SPH, spectral waves, adaptive refinement, narrow-band simulation and hybrid particle and volume rendering. Start with a global river and local 3D regions at falls, rapids and wildlife contacts. Test exchanges of volume, momentum and foam between regions. Compare against the [Phase 6.6 solver diagnostics](../native/Phase66/Results/15/solver.json).

Use channel width, bed slope, depth, friction, sediment, obstacles, vegetation and discharge to drive currents, eddies, rapids and standing waves. Rebuild the falls with fractured strata, undercuts, split channels, trickles, moss, overhangs, erosion, a deeper plunge pool, submerged boulders, driftwood and wet margins. Prioritize procedural erosion during preparation and moving sediment. Investigate localized erosion and deposition plus reusable long-term terrain evolution.

Trace water from upstream terrain through acceleration at the lip, thickness changes, strand and droplet breakup, rock collisions and secondary cascades. Model trapped air, turbulent impact, plunging currents, recirculation, impact-driven spray and wind-driven mist. Vary discharge, retain wetness, transmit light through falling sheets and check for visible repetition.

Distinguish surface foam, entrained bubbles, rising bubbles, spray, mist, sheets, droplets and microbubbles. Test transitions, accumulation, aging, clustering, merging, breakup and dissipation. Share persistent moisture across rock, soil, moss, leaves, feathers, fur, wood and the camera. Account for rainfall, splash exposure, drainage, evaporation and drying.

### Optics and immersion

Derive appearance from depth and suspended material. Feature clear streams, turquoise glacial water, emerald pools and whitewater. Support reflective lakes and sediment after rain.

Study Fresnel reflection, displaced refraction, multiple internal reflections, wavelength-dependent absorption, volume scattering, turbulence-driven roughness, moving wildlife and vegetation reflections, underwater shadows, refracted sunlight, moving caustics, total internal reflection, Snell's window, droplet reflections, foam and bubble scattering and selective path tracing. Compare surface-derived projected caustics and forward-traced sunlight for production. Investigate photon mapping and path-traced references by shot.

Build submerged rocks, gravel, sand, sediment deposits, aquatic plants, algae and biofilm, roots, branches, organic particles, bubbles and wildlife. Vary visibility, shafts of light, refraction from below and illumination with surface motion. Disturb sediment and bend plants in currents.

Test physical camera crossings, simultaneous above- and below-water views, the waterline, housing meniscus, lens accumulation, sliding drops, distortion, exposure adaptation, trailing bubbles, depth-dependent color and contrast, focus transitions and shedding on exit. Give the director separate lens controls.

### Cost and validation

Support preview, draft, production, extended and reference profiles. Optimize existing passes and allocate time by visible improvement. Test preparation budgets of 15, 30, 60 and 120 seconds, plus 5–15 minutes for extended experiments. These are targets for preparation alone. Include all preparation in cold export timing.

| Group | Controlled tests |
| --- | --- |
| Flow | Dam break, inflow into still water, ledge spill, boulder collision |
| Interaction | Intersecting currents, obstacle wakes, submerged displacement, fish in still water |
| Surface and air | Talon entry, crown splash, foam lifecycle, underwater bubble transport |
| Integration | Changing caustics, waterline crossing, waterfall and plunge pool, complex river terrain |

For all sixteen tests, pair visual evidence with applicable measurements of volume balance, stability, leakage, speed, memory, temporal consistency and agreement with real footage.

## Vegetation and ecosystems

Target cinematic forests, documentary realism in production and photorealistic botanical macro studies. Build reusable landscape generation around [shared environmental conditions](adr/0003-shared-environment.md). Verify species and habitats against regional references.

### Botanical library and growth

Prioritize evergreens, ferns, wildflowers, grasses and sedges, moss and dead vegetation. Include deciduous and riverbank trees, shrubs, lichen, fungi, aquatic plants, ground cover and alpine plants. Combine procedural generation, scans, licensed models, custom Blender work, asset variations and species-specific growth.

Prepare reusable forest histories with seed dispersal, germination, soil suitability, competition for light, water and space, aging, canopy formation, mortality, fallen trees, decomposition, regeneration, storm damage, succession, erosion and wildlife influence. Preserve control over density, composition and sightlines.

Model trunk proportions, taper and curvature, hierarchical branching with species-specific angles, branch thickness and taper, twigs, leaves and needle clusters, exposed roots, displaced bark, knots, scars, broken and dead limbs, sparse foliage, moss, lichen, age, wind exposure, light seeking, competition, cones and seeds.

### Close-up subjects

- Leaves and needles — individual geometry, silhouettes, folds, primary and secondary veins, fine surface structure, variable thickness, serration, tears, insect damage, aging, wax, subsurface scattering, transmission, dew, rain, independent motion, attached stems and individual macro needles.
- Lupine — reconstruct the first hero flower from references. Match arrangement, anatomy, overlap, thickness, veins, translucency, microtexture, pigments, reproductive structures, pollen, buds, wilting, stem hairs, leaves, dew, insect contact, wind and variation between plants.
- Moss — distribute by moisture, exposure, orientation and crevices. Test shoots, carpets and strands, scattering, water storage, droplets, species variation, drying and discoloration. Assess reuse of fur rendering.
- Forest floor — layer soil, stones, roots, leaf litter, needles, fallen branches, moss, fungi, seedlings, moisture, fine relief and insects. Review from centimeters above ground.

### Motion and seasons

Use a shared wind field for terrain deflection, valley acceleration, shelter, traveling gusts, turbulence, vertical flow, canopy and water response, flight, mist, pollen and atmosphere. Compare shader motion, hierarchical bending, springs, position-based dynamics, elastic rods and aerodynamic forces by distance and subject importance. Synchronize shadows and reflections.

Test butterfly landings, bee contact and pollen, dragonflies on reeds, wing-driven grass motion, deer brushing shrubs, footsteps, branches interrupting flow, submerged plants in currents, sliding drops, droplet ripples, spray on moss, drifting leaves, rain loading and recovery after contact.

Start in late spring and early summer with rain, dew and spray. Cover spring growth, summer foliage, autumn color, winter dormancy, snow, frost and ice, rain, drought, storm damage and seasonal flowering and seeds on the roadmap.

### Performance and review

Benchmark GPU instancing, hierarchical detail, visibility and occlusion culling, mesh clusters, compression, texture streaming, procedural geometry, distant impostors and volumetric canopies, adaptive subdivision, camera-aware preparation, precomputed distant lighting and stable temporal reuse individually and in combination.

| Focus | Studies |
| --- | --- |
| Forest | Ancient conifer, flythrough, backlit canopy, forest floor |
| Close-up | Lupine, dew-covered leaf, butterfly landing, extreme botanical macro |
| Interaction | Waterfall moss, traveling gust, underwater plants, rainfall |
| Habitat | Riverbank, alpine treeline, fallen tree, wide valley |

## Materials, lighting and path tracing

Prioritize a [hybrid production renderer and native Metal reference path tracer](adr/0004-shared-renderers.md). Target high-end offline cinematics and documentary realism. Test whether selected shots can pass for real footage and whether controlled studies can compete with dedicated offline references. The following experiments define research scope. Record what qualifies for each profile.

### Path tracing and benchmarks

Investigate physical ray generation and camera simulation, multiple bounces, direct light sampling, multiple importance sampling, adaptive sampling and Russian roulette termination. Cover diffuse indirect light, glossy reflections, refraction, transmission, participating media, subsurface and fiber scattering, caustics, spectral experiments, dynamic acceleration structures and motion-aware tracing.

| Frame size | Samples per pixel to explore |
| --- | --- |
| 960 × 540 and 1920 × 1080 | 1–64 |
| 2560 × 1440 | 1–32 |
| 3840 × 2160 | 1–16, then 32–128 |
| Selected native crops | 128–1024 and higher when useful |

Progressively test 1, 2, 4, 8 and 12 bounces, static and moving subjects, material complexity and acceleration structures. Isolate denoising and temporal reuse. Record convergence, memory, thermal state and cost. Document early stops when further testing is unproductive.

### Materials and geometry

Share base color, roughness, metallic and specular response, index of refraction, transmission, subsurface scattering, anisotropy, clearcoat, sheen, thin films, emission, normals, displacement, ambient occlusion, thickness, volume absorption and scattering, layers and dynamic properties. Investigate OpenPBR and Principled BSDF compatibility.

Specialize water, foam, fish scales and skin, eyes, feathers, fur, leaves, petals, bark, moss, rock, soil, snow, ice and insect wings. Prioritize current habitats before snow and ice. Compare normal and height maps, parallax occlusion, true displacement, adaptive subdivision, camera-dependent micropolygons, procedural microgeometry, scanned reconstruction and multi-scale relief. Check silhouettes, shadows and reflections against displaced geometry.

### Lighting and atmosphere

- Indirect light — choose by shot among baked probes, dynamic diffuse illumination, screen-space and ray-traced light, multi-bounce paths, radiance caches, temporal and spatial reuse, reservoir sampling, adaptive resolution and offline baking.
- Shadows — test solar angular size, distance-dependent penumbra, contact, ray tracing, cascades, adaptive resolution, moving vegetation, wildlife self-shadowing, fibers, translucent leaves, colored transmission, volumes, clouds, underwater occlusion, rock and root contact and temporal stability.
- Reflections — include wildlife, moving plants, displaced water, falls, spray, mist, clouds and off-screen objects. Test roughness, multiple bounces, reflected shadows, atmosphere and motion blur. Use an eagle approaching moving water as a validation shot.
- Atmosphere — test Rayleigh, Mie and multiple scattering, aerial perspective, physical sky light, volumetric clouds and self-shadowing, terrain shadows, fog, spray, humidity, forest beams, underwater light, altitude, weather transitions and sunrise and sunset. Check detail loss through haze.

### Camera and color

Cover sensor size, focal length, aperture, shutter angle, ISO, focus distance, blade shape, distortion, chromatic aberration, vignetting, flare, sensor response, focus breathing, exposure adaptation, underwater housing, lens moisture, rolling shutter and imperfections. Disable optional artifacts for physical validation.

Test linear light, HDR buffers, calibrated exposure, highlight rolloff, AgX, ACES, OpenColorIO, wide gamut, Display P3, Rec.709, HDR video, EXR sequences, grading, white balance and color charts. Compare transforms on identical linear input before choosing a default.

### Reconstruction and adaptive work

Test bilateral, normal/depth-guided and albedo-guided filters, accumulation, motion reprojection, disocclusion detection, variance-guided filtering, à-trous wavelets, Open Image Denoise, Metal machine learning, Core ML and Neural Engine where supported, and separate diffuse, specular and volumetric filtering. Prioritize Metal. Reject ghosting and loss of fine detail.

Explore previous and future frames, bidirectional reconstruction, validated motion, object identity, depth, normals, material rejection, resampling changed regions, reuse of indirect light, static reflections and atmospheric illumination, lookahead, offline supersampling, multi-frame denoising and cut detection.

Allocate work by distance, subject importance, screen coverage, focus, motion, lighting and material complexity, reflection importance, variance, visibility, temporal instability and remaining budget. Keep a quality floor and prevent visible jumps between frames.

### Twenty controlled studies

| Focus | Studies |
| --- | --- |
| Calibration | Cornell box, material spheres, glass and water, color chart |
| Natural surfaces | Wet rock, bark, backlit leaf, lupine petal |
| Wildlife | Eagle feather, eye, trout scales, fur |
| Environments | Sunlit forest, moving forest, water caustics, waterfall |
| Integration | Underwater pool, sunset, moving eagle, full River Valley |

Compare Phase 6.6 where applicable, improved rasterization, hybrid and extended hybrid, native reference paths, Cycles where available and real references where applicable.

For every meaningful costly change, hold scene and camera fixed. Provide full-resolution pairs, crops, a slider, synchronized playback, slow motion and difference views. Report frame cost, total export cost, memory and temporal stability. Separate measurements from projections and whole-version comparisons from isolated on/off trials. Compare against a higher-quality reference, describe gains and remaining flaws and decide whether to retain, optimize or remove the change.

## Asset pipeline and reference library

Preserve originals, inspect and clean geometry, prepare materials, rigs and animation, then generate [rebuildable native assets](adr/0005-rebuildable-assets.md) for preview, production and reference. Automate acquisition, inspection, optimization and local testing of suitable free assets with clear permissions. Present candidates requiring login, payment, contractual acceptance or license clarification for review. No external uploads without authorization.

### Acquisition and provenance

Search Poly Haven, ambientCG, BlenderKit, Sketchfab, Fab, CGTrader, TurboSquid, Quaternius, Smithsonian Open Access, university and research collections, open Blender projects, OpenTopography, NASA and other public science datasets, botanical libraries and independent artists. Check each asset individually. Prefer original and CC0 assets for distribution.

Separate development, film production and distributable libraries. Record creator, URL, acquisition date, license evidence, commercial use, modification, redistribution, attribution, derivatives and replacement plan. Review Blender components individually against [Blender licensing guidance](https://www.blender.org/about/license/) and the exact source revision. Study EEVEE and Cycles, document any reused code, dependencies, modifications and required notices.

Start with a 50 GB working target when space permits. Preserve a substantial free reserve, report disk use and seek approval before expanding. Separate originals, optimized assets, regenerable caches, reference renders, final films and retained experiments.

### Preparation and interchange

Automate Blender import, mesh inspection, cleanup, topology analysis, UVs, material conversion, texture, normal and displacement baking, rigs, skin weights, clip conversion and retargeting, detail levels, vegetation, Geometry Nodes, selected fluids, grooms, cameras, lights, Cycles references and visual validation. Inspect results. Compare Cycles, EEVEE, EB raster, hybrid and native paths against photography. Match scene, camera, materials, lighting and transforms and document mismatches.

Prioritize GLB/glTF, USD, Alembic, OpenVDB, OpenEXR, HDR, PNG/JPEG/TIFF, Blender conversion and native assets. Track USDZ, FBX, OBJ, NanoVDB, KTX2, MaterialX and PLY on the roadmap. Publish conversion fidelity and losses by format. Preserve the highest useful source resolution, typically 4K–8K for hero assets. Test higher resolutions for macro views and manage runtime residency independently.

Native assets support mesh clusters, compression, detail levels, materials, mipmaps, skeletons, weights, clips, morphs, grooms, vegetation, collisions, bounds, streaming, provenance, versions, dependencies, prepared lighting and simulation references.

### Wildlife and generation

Combine rigged and static models, anatomy scans, custom Blender work and procedural reconstruction. Keep eagle and trout meshes replaceable. Develop skeletons, linear and dual-quaternion skinning, inverse and forward kinematics, joint limits, blending, state machines, additive and procedural layers, morphs, corrective shapes, muscles, secondary motion, retargeting, root motion, contact placement, GPU skinning, motion vectors and subframe evaluation.

Build blendable clips with speed and procedural controls. Cover eagle perching, looking, takeoff, flapping, gliding, banking, diving, talon extension, water contact, recovery, prey carrying, landing, shaking and rest. Cover trout station holding, swimming, acceleration, turns, avoidance, feeding, escape, schooling, breathing, surfacing, jumping and reentry.

Build seeded generators for trees, branches, leaves, needles, grass, flowers, moss, lichen, fungi, rocks, cliffs, riverbeds, erosion, fallen timber, driftwood, feathers, fur, scales, clouds and ecosystems.

Investigate optional AI assistance for scripts, Blender operations, materials, layouts, optimization, geometry diagnosis, texture concepts, mood boards, behavior, render comparison, experiment iteration and library search. Keep outputs editable and reproducible and the production workflow independent of AI services.

### Review gallery

Collect permitted references or source links for eagle anatomy, high-speed flight, trout, waterfalls, slow-motion water, underwater optics, forest distribution, botanical macro, wind, geology, lighting, wildlife contact, wet surfaces, regional landscapes and photometry.

Show local turntables, varied lighting, original and optimized geometry, wireframes, material channels, close-ups, rigs, animation, detail transitions, costs, attribution, license status, issues and readiness. Measure geometry complexity, silhouette and surface preservation, resolution, texture, geometry and animation memory, rendering, shadows, tracing, acceleration structures, load and conversion times, disk, compression, temporal stability and quality at multiple distances.

## M1 Pro architecture and optimization

Preserve the original control while testing targeted fixes, subsystem replacements and a modular renderer informed by Cycles, EEVEE and Metal. Use a render graph for dependencies, lifetimes, reuse, validation, deterministic scheduling, parallel preparation, pass elimination, quality selection, selective recomputation, memory limits, profiling and visualization.

### Memory and hardware

Start with an 8 GB engine working-set target on the 16 GB M1 Pro. Explore 4, 6 and 10 GB budgets and controlled 12 GB trials only under favorable conditions. Adapt to pressure and swap growth. Reduce distant texture residency first. Keep process footprint and Metal allocations separate because they can overlap.

Investigate heaps, aliasing, transient targets, shared and private storage, persistent pools, rings, texture residency, streaming, compression, mapped files, eviction, lifetime allocation, pressure response and allocation tracking. Check hardware support for tile rendering and memory, imageblocks, memoryless attachments, argument buffers, indirect commands, GPU-driven draws, SIMD groups, threadgroup memory, half and mixed precision, specialization, pipeline caches, binary archives, asynchronous compute, synchronization, counters, occupancy, bandwidth and ray queries. Maintain fallbacks.

### Geometry, textures and tracing

Test mesh clusters, hierarchical bounds, frustum, occlusion and backface rejection, screen-space error, continuous detail selection, streaming, quantized vertices, packed normals, procedural expansion, indirect draws, instance clusters, adaptive subdivision, geometry budgets, shadow and ray proxies, visibility reuse and stable transitions.

Compare mip streaming, page management, GPU feedback, path prediction, atlases, ASTC, per-material budgets, eviction and prefetch. Keep source resolution, visualize the cache and prevent missing pages.

Prioritize two-level acceleration structures, static builds, dynamic refits, selective rebuilds, instancing, simplified indirect geometry, reflection and shadow accuracy and wavefront tracing. Also evaluate procedural intersections, sorted and coherent rays, megakernels, custom traversal, structure compression and CPU versus GPU traversal.

### Export scheduler and media

Use future visibility and camera bounds to schedule assets, simulation, animation, geometry, acceleration structures, incremental caches and lighting reuse. Handle cuts, quality allocation, shot balancing, remaining time, checkpoints and recovery. Overlap CPU preparation, GPU rendering and encoding with bounded queues. Test double and triple buffering, command batches, reduced waits and dynamic concurrency. Guard mutable buffers until completion.

Test Metal pixel buffers, IOSurface, CVPixelBuffer pools, AVFoundation, VideoToolbox, GPU color conversion, asynchronous delivery, H.264, HEVC, ProRes and HDR paths. Measure copies and queue depth. Validate timestamps, color metadata and final playback.

Preserve native 4K primary visibility, hero shading and output. Compare full-resolution passes against adaptive secondary passes and separately labeled reconstructed output. Examine MetalFX spatial and temporal scaling where supported, temporal supersampling, checkerboard, stochastic sampling, adaptive shading, edge-aware and motion-aware reconstruction, offline multi-frame and machine learning approaches.

### Caching, testing and acceptance

Track asset, geometry, animation, fluid, vegetation, lighting, atmosphere, acceleration, visibility, temporal and export caches by dependency and version. Validate, bound and regenerate them. Report import, cold, warm and incremental exports separately.

Measure cold and warm hardware, consecutive exports, CPU and GPU utilization, pressure and swap, thermal state, GPU time, accessible power data, sustained degradation, background activity, power source when practical and interruption recovery. Respect normal system safeguards.

Build a local performance laboratory with progress, predictions, pass timelines, concurrency, residency, streaming, geometry and ray counts, acceleration costs, simulation, encoding, thermals, history, regressions, comparisons, differences, cost plots, build metadata and reproduction commands. Search configurations against a controlled reference. Vary samples, ray depths, geometry, shadows, textures, simulation, filtering, temporal reuse, reflections, volumes, scheduling and memory. Screen for motion defects and verify finalists across the full film before joint visual review.

Require a repeatable 60-second native 4K film at 24 fps within the production cold budget. Demonstrate visible gains over Phase 6.6 in wildlife, water, vegetation, materials and lighting. Require stable motion, acceptable memory pressure, reproducible preparation, meaningful extended gains, comparison evidence and documented hardware limits. Preserve over-budget experiments and classify their use separately.

## Sources and review

Prefer free assets with suitable licenses. Combine local assets, procedural generation, external scans and models. Present paid options for approval before any purchase. Record provenance, permitted uses and attribution.

Investigate the local [Cycles integrator](../blenderSourceCode[Cycles&Eevee]/cycles/src/kernel/integrator/), [EEVEE manual](../blenderSourceCode[Cycles&Eevee]/eevee/index.rst), [full Blender source checkout](Blender-research.md) and [Ocean solver](../../Ocean/src/lab/solver.js). Use the matching Blender release for comparisons and label development-branch experiments separately. Document licensing boundaries and validate adaptations on the M1 Pro.

Use [Blender for offline preparation](adr/0002-offline-blender.md). Support high-resolution PBR materials, scanned geometry, rigged animals, animation libraries, botanical scans and species data, HDR and measured lighting, precomputed volumes and fluids, and custom Blender assets. Track optimization and memory use alongside provenance.

Give each major system time for research, prototypes, comparison and optimization. At each major milestone show real-world reference, Phase 6.6 control, Phase 6.7 baseline and extended renders, magnified details, full-speed playback, slow motion and a measured cost breakdown. Flag changes too subtle to justify their cost. Retain unsuccessful experiments. Completion requires implementation, visible gains in each subsystem, an improved full film within the agreed budget, documented limitations and joint visual review.

See the [engine plan](EB-Engine-3.0.md) and [glossary](../GLOSSARY.md).
