# Technique survey for EB Engine 3.0 realism (Realism agent, 2026-12-30)

Scope: the documented River Valley problems (waterfall strands and central ridge, dark bubble
centres, lupine cost, atmosphere) and the architecture questions in CLOUD_AGENT_PROMPT.md
section 8, judged for one M1 Pro (10-core CPU, 16-core GPU, unified memory, Metal, hardware
ray-query support but no dedicated RT cores) and an offline 4K film at ~0.5 s per frame.

Verdicts: **pursue** (worth an implementation step now), **park** (sound, but not now, or blocked
on something), **reject** (does not pay off on this hardware or product). Every performance
statement about the M1 Pro is projected unless it cites a historical measurement.

## Sources actually read for this survey

| Ref | Source | What was taken from it |
|---|---|---|
| [H20] | Hillaire, *A Scalable and Production Ready Sky and Atmosphere Rendering Technique*, EGSR 2020 / CGF 39(4). [PDF](https://diglib7.eg.org/bitstream/handle/10.1111/cgf14050/v39i4pp013-022.pdf) | LUT sizes (256x64, 32x32, 200x100, 32^3 over 32 km), isotropic 2nd order + `1/(1-f_ms)`, RMSE vs path tracing, 0.31 ms on a GTX 1080 at 720p, 64 directions |
| [L13] | Laine, Karras, Aila, *Megakernels Considered Harmful: Wavefront Path Tracing on GPUs*, HPG 2013. [PDF](https://research.nvidia.com/sites/default/files/publications/laine2013hpg_paper.pdf) | Wavefront design (1M-path pool, logic/material/ray kernels, SoA queues); 36% to 221% speedups on K20, growing with material cost; thread utilisation 23% vs 53% |
| [M21] | Müller et al., *Real-time Neural Radiance Caching for Path Tracing*, SIGGRAPH 2021. [arXiv](https://arxiv.org/abs/2106.12372) | Online-trained cache, self-training, ~2.6 ms/frame at 1080p overhead |
| [K21] | Karis, *Nanite*, SIGGRAPH 2021 Advances course. [course page](https://advances.realtimerendering.com/s2021/index.html) | Scope only (build, stream, decompress, cull, rasterise, shade; "trillion-triangle scenes"); slide details not read |
| [OIDN] | Intel Open Image Denoise. [GitHub](https://github.com/RenderKit/oidn) | Apache-2.0; Apple silicon GPU (M1+) via Metal, macOS 13+; beauty + albedo + normal inputs |
| [MFX] | Apple, WWDC25 session 211 (MetalFX). [video page](https://developer.apple.com/videos/play/wwdc2025/211?time=133) | Temporal denoised upscaler inputs (world normals, diffuse/specular albedo, roughness, motion, depth; optional hit distance), frame interpolation |
| [PBRT4] | Pharr, Jakob, Humphreys, *PBRT 4th ed.*, ch. 14.2. [online](https://pbr-book.org/4ed/Light_Transport_II_Volume_Rendering/Volume_Scattering_Integrators) | Null-scattering delta tracking, hero-wavelength distance sampling with spectral MIS, ratio tracking for shadows (ebref follows the same estimators) |
| [KHLN17] | Kutz, Habel, Li, Novák, *Spectral and Decomposition Tracking*, SIGGRAPH 2017. [abstract](https://disneyanimation.com/publications/spectral-and-decomposition-tracking-for-rendering-heterogeneous-volumes) | Unbiased chromatic tracking (variance) and decomposition tracking (cost) |
| [WBC16] | Wang, Bertola, Chanson, *Bubble entrainment in vertical plunging jets*, AFMC 2016. [PDF](https://core.ac.uk/download/83975982.pdf) | Pre-aerated free-falling jets thicker than clear-water theory, a growing air-water mixing layer (C = 0.1 to 0.9 edges), turbulence intensity ~0.1 in the jet. No nappe void fraction value adopted |
| [CY] | Blender Cycles source in `blenderSourceCode[Cycles&Eevee]/cycles` (Apache-2.0, `cycles/LICENSE`) | `src/kernel/integrator/shade_volume.h`: octree volume majorants inflated 1.5x "in case the estimation is not accurate" (ebref independently needed 1.1x); wavefront integrator state (`state_template.h`, `megakernel.h`); `mnee.h` manifold next-event estimation for caustics through refractive interfaces; `third_party/sky/source/sky_multiple_scattering.cpp` (MIT, F. García Liñán): spectral 4-wavelength sky with a fitted multiple-scattering approximation |
| [ReSTIR] | Bitterli et al., *Spatiotemporal reservoir resampling*, SIGGRAPH 2020 | Only the search listing could be reached (the Dartmouth page redirected to an outage page); the method is described below from general knowledge and is marked as such |

Hydraulics used in Simulation/waterfall (brink depth y_b = 0.715 y_c, Rouse 1936; critical flow
y_c = (q^2/g)^(1/3)) are textbook relations, not re-read for this survey.

## Problem-specific techniques

| Problem (evidence) | Technique | Verdict | Notes / licence |
|---|---|---|---|
| Waterfall central ridge ([ridge-001](../Evidence/realism-waterfall-ridge-001/result.json)) | Decoupled, mass-conserving discharge with bank contraction; q^(2/3) brink; b = q/|v| | **pursue** | Own derivation; patches in Simulation/waterfall/patches and Shaders/Look |
| Waterfall strands ([sheet-001](../Evidence/realism-waterfall-sheet-001/result.json)) | Optical-depth opacity + Lagrangian breakup in a cutout shader | **pursue** (as interim) | Removes strands, closer to the volume reference; too smooth, no spray glow |
| | Volumetric falls/spray pass (froxel or ray-marched density from sheet_model.h, single scattering + MS approximation, shadowed by the cliff) | **pursue next** | The reference shows that the remaining gap (halo, forward-scattered glow, translucent crest) is volumetric. Reuse the atmosphere's froxel approach [H20] at waterfall scale |
| | Particle/SPH or FLIP simulation of the falls | **park** | Physically richer, but the film's look problem is shading and optical depth, not dynamics; cost and determinism risk for a 1,440-frame film |
| Dark bubble centres ([bubble-001](../Evidence/realism-bubble-001/result.json)) | Carry the exit-to-background water path in the screen-space lens; mirror surface/bed in the TIR ring | **pursue** | Shaders/Look/bubble-lens.patch |
| | Ray-traced bubbles (Metal ray queries against sphere primitives, nested media) | **park** | Exact optics; worthwhile once the underwater shot moves to the path-traced mode (EB Path) |
| Lupine macro ([lupine-001](../Evidence/realism-lupine-001/result.json)) | Analytic prefiltering of periodic and noise terms (Fourier box filter, variance-matched noise LOD) | **pursue** | Removes the ~10% LOD colour shift on distant petals; does not reduce the hero-shot samples |
| | LEAN/Toksvig-style normal-variance roughening | **park** | Normal perturbation of the petal is weak (variance ~0.0024); no measurable gain here |
| | Adaptive sampling / variance-driven allocation for the lupine | **pursue (Perf agent)** | The measured texture variance at the macro footprint is 0.27% at 44 spp; the budget is driven by DOF, geometry and indirect light |
| Atmosphere ([atmosphere-001](../Evidence/realism-atmosphere-001/result.json)) | Hillaire 2020 LUT sky + aerial perspective [H20] | **pursue** | Validated on CPU; Metal candidate Lighting/atmosphere/atmosphere.metal. Needs a scene-to-world distance scale for the ~200 m set |
| | Bruneton & Neyret precomputed scattering (4D LUTs) | **reject** | [H20] reports ~250 ms LUT updates against 0.31 ms; no benefit for a fixed film |
| | Blender's Nishita/García Liñán sky (MIT) [CY] | **park** | Spectral, Earth-fitted; usable as a second reference for sky colour (licence compatible with attribution) |
| Water caustics | Manifold NEE (Cycles `mnee.h`, Apache-2.0) | **park** | For EB Path caustics through the river surface; the raster film uses light maps |

## Architecture questions (section 8)

| Idea | Verdict | Reasoning for M1 Pro and this product |
|---|---|---|
| Wavefront path tracing [L13] | **pursue for EB Path, park for the film** | Gains in [L13] grow with material cost and divergence (2.2x with three expensive materials). River Valley's Valley.metal is one large branchy material function: the same pathology (register pressure from noise-heavy branches). Apple GPUs have 32-wide SIMD groups and benefit from the same coherence; projected gain is unknown until the Perf agent measures register use. Cycles (Apache-2.0) is a working open-source reference of the queue design |
| ReSTIR (DI, then GI) [ReSTIR, from general knowledge] | **park** | Valuable for many lights; River Valley is lit by one sun and a sky, where shadow maps/LUTs already solve direct light. Revisit for night or lantern scenes and EB Path |
| Radiance caching / neural radiance cache [M21] | **park** | ~2.6 ms/frame on desktop RTX hardware for a learned cache; the indirect term is ~45% of lupine cost (historical profile.json shares), so a cache is attractive, but an online MLP on M1 Pro needs MPSGraph/Metal performance work and adds bias that a film must validate frame by frame. A classical irradiance cache/probe volume (the engine's 3D probes) is the safer first step |
| Neural denoising (OIDN, MetalFX denoised upscaler) [OIDN, MFX] | **pursue as an experiment** | OIDN is Apache-2.0 and runs on Apple silicon GPUs; MetalFX's denoised upscaler needs exactly the AOVs the engine can produce (normals, albedos, roughness, motion, depth). Must be judged against a converged reference with temporal tests (the motion score rewards smearing, ADVISOR-1). Could cut lupine samples: an adaptive/denoised quality mode, labelled as such |
| Virtualized geometry (Nanite-style clusters, software raster of micro-triangles) [K21] | **park** | Scene is ~9.6 M static triangles (historical); geometry was ~40% of lupine cost. Cluster culling already exists in the engine (visibility lists). A full virtualized pipeline is a large build/streaming system for little gain at this scene size |
| Compute rasterisation | **park** | Only pays for pixel-sized triangles (petals, spray); measure sub-pixel triangle share first (Perf agent's geometry stats) |
| Sparse voxels / SDFs for distant terrain | **park** | Useful for soft shadows/AO at distance; not tied to a documented defect |
| Radiance fields (NeRF/3DGS) | **reject** | Captured content, not procedural film; licensing of training data and temporal stability issues |
| Spectral rendering | **park** | Hero-wavelength sampling [PBRT4] is cheap in a path tracer; needed for dispersion and the sky, not for current defects. ebref already uses three-channel spectral MIS |
| Delta/ratio tracking with majorant grids [PBRT4, KHLN17, CY] | **pursue (in place)** | Implemented in Reference/ebref.h; required for the volumetric falls/spray pass. Use a majorant slack: chromatic absorption with tight majorants made weighted tracking unstable (found and fixed here; Cycles inflates 1.5x) |

## Licensing notes

- Cycles: Apache-2.0 (keep NOTICE/attribution if code is ever ported; nothing was copied here).
  Its bundled sky model is MIT (García Liñán) and Hosek-Wilkie is BSD-3-Clause. Avoid the GPL Blender
  Python scripts.
- OIDN: Apache-2.0. MetalFX: Apple SDK terms (platform API, no redistribution question).
- Hillaire 2020: a paper; the implementation here is original. Epic's/UE's sample code was not used.
- PBRT-v4 code is Apache-2.0; the book text was read, no code copied.
- ebref, the fixtures and all patches in this directory are original work for EB Engine.

## Round two additions (2026-12-30)

Read or applied from general knowledge (no new downloads); all ideas are standard, implementations are original.

| Source | Used for | Verdict |
|---|---|---|
| Wrenninge, Kulla, Lundqvist, "Oz: The Great and Volumetric", SIGGRAPH 2013 talk (multiple-scattering octaves a, b, c) | falls volume variant `octave` | **Reject for thick, conservative sheets**: measured loss of 80-99% of the light (realism-falls-volume-001); fine for thin spray and clouds lit from outside |
| Two-stream / diffusion theory for conservative slabs (extrapolation distance 2/3 transport mean free path; e.g. Ishimaru, *Wave Propagation and Scattering in Random Media*) | normalised diffusion weights of the falls volume pass | **Pursue**: passes the furnace test, halves the raster RMSE without fitting |
| Henyey-Greenstein similarity (transport extinction (1 - g) sigma_t) | the diffusion weights' optical depth | used |
| Braun & Willett, "A very efficient O(n), implicit and parallel method to solve the stream power equation", Geomorphology 2013 | terrain erosion reference | used (n = 1) |
| Barnes, Lehman, Mulla, "Priority-flood", Computers & Geosciences 2014 | depression filling, closed-basin statistic | used |
| Whipple & Tucker 1999 (stream-power concavity .35-.6) | context for m/n = .5 | literature range only |
| Leaf optics (PROSPECT, Jacquemoud & Baret 1990; LOPEX'93, ANGERS datasets) | lamina reference targets | **Hypothesized** RGB targets integrated by hand from typical published spectra; a measured spectrum set would replace them |
| Thin-lens optics (blur ~ A f |z - s| / (z (s - f))) | DOF audit | used |
