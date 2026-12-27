# River Valley • 6.7.4 staged review

[Study C evidence and pending gates](ACCEPTANCE.md) · [Separate Claude review](CLAUDE-REVIEW.md)

The owner restored R00–R29 in stages, with a 900-second limit on production. That supersedes the 14-item scope in the [December amendment](../../docs/Phase-6.7.4-review/Amendment-2026-12-23.md). The original [acceptance tests](../../docs/Phase-6.7.4-review/Phase-6.7.4.md) still apply. This working tree contains experiments at every milestone. A working demonstration alone does not close a milestone.

[Local review](Results/Review.html) · [Motion](Results/Habitat.mp4) · [Inserts](Results/Inserts.mp4) · [Production](../Phase6731/Results/filmE3/Results/15/River-Valley.mp4)

## Production and independent review of Claude's changes

Release E remains production. The three SHA-checked masters have 1,440 frames at 3840 × 2160, 24 fps. Cold deliveries took [837.37, 835.03 and 843.73 seconds](Evidence/production.json). These are the existing films. Rechecking them did not produce another export. The worst run leaves 56.27 seconds under 900. The 600-second target is open.

- **Lupine**. Keep 44 samples for E. The same 24 frames improved from 39.584 to 40.566 dB in the [motion test](../Phase6731/Evidence/Film3-Lupine44.json). This measures interpolation stability, not absolute detail. The flower shot alone consumed 209.24 seconds in E3. The new lower-budget study saved 9.09 seconds over 24 flower frames but lost 0.568 dB. Reject it for promotion.
- **Riverbank**. Accept the single-loop triplanar projection for E. The fifth-power normal weights suppress small side projections. The nominal 25° transition varies with azimuth, with a small discontinuity when a share of 0.001 or less is skipped. The [C/E comparison](../Phase6731/Evidence/ReleaseC-ReleaseE.json) gives 56.786 dB on the river and 55.690 dB underwater. Those are whole-frame scores. Verify oblique close-ups before tightening the cutoff.
- **Rollback**. Use pinned E shaders and the existing Release executable. WaterStudy is a separate app built with EB_CREST. Keep the app and its shader bit 131072 together. The other additions use EB_SCAN, EB_INSERT, 262144 for botanical and fish materials and 524288 for bubble transmission. No experiment was integrated into production.

## Milestone evidence and remaining gates

| ID | Measured or implemented | Remaining evidence |
|---|---|---|
| R00 | [Strict controls](test_strict.py), seed and input hashes | Extend stale-state rejection to the natural scene adapter |
| R01 | [Matched camera, tick, flow and scan on/off](Evidence/stage.json) | Full transform and material round-trip |
| R02 | [9,216 primary IDs](Evidence/oracle.json), CPU distance and barycentric checks | Instance and deforming geometry checks in the valley |
| R03 | Center, corners and thin-lens focus probes on five cameras | Measured optical bokeh and parallax targets |
| R04 | Identical RGB across depth queues and restart on controlled tests | Sorted and cropped tile replay |
| R05 | 64 to 256 spp restart and invalid-checkpoint tests | Independent partial tile recovery |
| R06 | [Raw convergence to 4096 spp](Evidence/convergence.json) and independent seed | Full energy separation by light path |
| R07 | Mirror, copper and [unit-furnace integration targets](Evidence/boundaries.json) | Match the GPU angular sweep to CPU targets |
| R08 | Area-light MIS and BSDF-only convergence | Equal-time sky, window and sun comparisons |
| R09 | Glass, absorption, total internal reflection and CPU interface reversal | General nested medium stack and GPU slab validation |
| R10 | Scan UVs on standalone stone, world projection in film, proxy IDs in valley paths | Linear channel parity across all three |
| R11 | [Slab transmittance, phase normalization and sparse input](Evidence/physics.json) | Heterogeneous unbiased transport with majorant checks |
| R12 | 921,600 refracted rays on the cached river grid | Density RMS change 0.165 exceeds temporal change 0.046. Reject for film |
| R13 | [Five WDAS grids](Evidence/clouds.json), supplied Mitsuba comparison | Full input reduced 4× per axis for Metal. Diffusion is approximate |
| R14 | Five synthetic spectral comparisons using CIE data | Reference uncertainty and material-specific RGB fits |
| R15 | Moving rock camera, shutter edge test, flow clock | Deforming shutter integration for wings, waterline and petals |
| R16 | [Compacted Metal bounce queues](Evidence/wave.json), zero max RGB difference at 16 spp | Timings use prior monolithic measurements. Repeat interleaved on natural scenes with sorting and tiling |
| R17 | [Spatial](Evidence/reconstruction.json) and [temporal](Evidence/temporal.json) tests | Offline luma uses 44 spp as comparator. Need independent linear AOVs and denoiser comparisons |
| R18 | Adaptive replay reduced 16 spp RMS from 0.08652 to 0.06566 including a four-sample pilot | Live allocation, bias over seeds and equal wall time |
| R19 | [192-frame trace](Evidence/sustain.json), peak allocation 4.06 GB, thermal state 0 | Dynamic acceleration updates and per-shot fallback limits |
| R20 | Cornell Cycles and [scan diffuse Cycles](Evidence/stone-cycles.json) | Matched wet specular and transmission references |
| R21 | [Dry, damp, wet, macro, grazing, orbit and mesh density](Evidence/rock.json). Scan added 14,800 triangles. Primary hits 0 to 2,244 | Geology unverified. Replace oversized foreground placement and check wet layer |
| R22 | Petal pigment, veins, pollen, close focus pull | Isolate contact, silhouettes and transmission |
| R23 | Grass tip variation, forest litter, low camera | Foreground occlusion and shadow continuity at higher density |
| R24 | Skin-coordinate film, flank and gill variation, open bubble centers | Missing displaced refraction, fin-fluid coupling and traced bubbles |
| R25 | Connected ballistic lip, impact, behind curtain and crossing. Ocean launch and whitewater studies informed the model | Grid residual −0.000495, zero dry leaks in E3. Curtain ribbons have no mass-conservation proof |
| R26 | [Water pass](Evidence/Water.json), [material pass](Evidence/Habitat.json), paired inserts and [speed sweep](../Phase6731/Evidence/Matched-Lean.json) | Isolate each effect against converged truth before 6.7.5 |
| R27 | 4K river at one spp and six iterations over 24, 120 and 192 frames. 1,666 ms GPU mean over 192. Fails 625 ms inclusive budget on this shot | Geometry frozen at first frame. Excludes encoding and moving acceleration updates |
| R28 | Five [proxy views](Evidence/paths.json) and [independent-seed errors](Evidence/seeds.json), native motion, [inserts](Evidence/inserts.json) and local dashboard | Replace noisy proxies with converged natural references |
| R29 | Production rechecked. Research remains isolated | Independent review of this implementation and missing Q508 evidence. No 6.7.4 release claim |

## Handoff

For 6.7.5 keep the connected crest as a candidate. Investigate refracted centers and back-facing ribbon gaps, then benchmark those changes alone. Do not use the proxy paths to approve the film. Keep E until a reviewed replacement has three cold deliveries under 900 seconds. The newer experiments require separate review.

Run from native/Phase674. Build with bash Valley/build.sh. Valley/test.sh takes a unique alphanumeric tag followed by experiment.py flags. Each study directory is write-once. The stage scripts name fixed runs and should use new tags for a repeat. For the sustained probe use --scan --watershed --path 4 --first 0 --sustain 192 --width 3840 --spp 1. Run a single GPU job at a time and preserve 15 GiB free.

The original lab data under Results is local and excluded from Git. With those inputs, run motion.py Water, motion.py Habitat, closeups.py, review.py and verify_stage.py with system Python. For reconstruct.py, temporal.py, seed_report.py and boundaries.py use Blender's Python with NumPy. The queue experiment is invoked as python3 wave.py UNIQUE and consumes the original Cornell, Glass and Copper fixtures. The cloud comparison uses the supplied Mitsuba image. Cloud adaptations are CC BY-SA 3.0, © 2017 Disney Enterprises, Inc., reference photo by Kevin Udy. They remain outside the film.

For the paired noise tests use bash Valley/seeds.sh and bash Valley/seeds.sh Zero 0. These use matching 512 × 288 camera snapshots and include 1, 4, 16 and 64 spp checkpoints with nonfinite propagation. The earlier 32 spp illustrations and sustained run predate that change and replace nonfinite samples with black. Treat them as illustrations and throughput data only. The physical CPU targets in boundaries.py are independent of the Metal implementation.
