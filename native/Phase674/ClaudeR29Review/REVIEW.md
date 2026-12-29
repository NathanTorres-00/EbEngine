# Phase 6.7.4 R29 independent review

Claude, 28 December 2026. Evidence read up to 12:39 PST. Paths are relative to `native/` unless they start with `docs/`.

## Verdict

**R29 stays open. Release E remains production.** Do not promote original Study C, StayCA or any tile variant yet.

| Build | What it is | Position |
|---|---|---|
| Release E | `Release` app, films E1–E3 | Three cold films under 900 s. Remains production |
| Original Study C | `OpticsStudy` app, film FieldC1 | Rejected at 1,206.73 s, as `Phase674/ACCEPTANCE.md:9` already says |
| StayCA | Study C with trimmed shaders and one resident process, films StayA1–A4 | Promising. One of three completed films under 900 s |
| Tile and ray variants | StayCTile1, Decision1–4, Whole, Packed1, Bound1, Select | Experiments. No completed film inspected for any of them |

I read source, JSON, small text logs and hashes of small files. I did not build, render, decode video or view any image or clip. I did not rerun the 1,028-file audit; that result is Codex's.

## Priority findings

### 1. StayCA has not met the timing gate

| Film | Total s | Sum of GPU frame times s | Everything else s | Under 900 s |
|---|---:|---:|---:|---|
| E1 | 837.4 | 768.5 | 68.9 | Yes |
| E2 | 835.0 | 767.8 | 67.3 | Yes |
| E3 | 843.7 | 775.8 | 68.0 | Yes |
| FieldC1 | 1206.7 | 1111.5 | 95.2 | No |
| StayA1 | 978.6 | 945.2 | 33.4 | No |
| StayA2 | Interrupted by sleep | | | No result |
| StayA3 | 925.9 | 895.1 | 30.8 | No |
| StayA4 | 833.9 | 802.9 | 30.9 | Yes |

The protocol asks for three fresh cold runs, each under 900 s. A4 also used a changed delivery script: it adds water sharing and lowers the storage check from 2.95 to 2.45. It therefore starts a new series and does not complete the A1/A3 one. A4 ran on battery from 57% to 44%.

`Phase674/Speed/README.md` does say that only A4 met the budget and that repeatability is open. That caveat is correct.

E3 at 843.7 s misses the internal 840 s target, but meets the 900 s limit.

### 2. "Saved 30.9%" is not a measured code speedup

`Phase674/Speed/README.md:9` compares A4 with one FieldC1 run made under different load and power conditions. The arithmetic is right. Attributing it to the code is not supported:

- The same StayCA app took 51.19 s and 32.28 s for the same 48-frame pilot on different occasions. Load alone can move results by more than 30%.
- In quiet alternating stills (`Phase674/Evidence/paired.json`), original Study C was only 1.70% slower than Release E.
- **My estimate, not a measurement:** Study C under E3-like conditions would take about 858 s. That would make A4 roughly 3% faster.

The best-supported saving is outside the GPU: about 31 s of other time per film, against about 68 s for E and 95 s for FieldC1. That fits keeping geometry resident.

Ten minutes is not close. A4's GPU time alone is 803 s, so it needs at least 25% less GPU work even with zero overhead.

### 3. The quality evidence does not establish parity

I found no visible regression recorded and no cause for one in source. That is weaker than proof of parity:

- The nine PNG pairs, with a maximum difference of 3/255, came from **SwiftCA**, which has the same shader trims but the original process flow. The only StayCA still I found is SunControl.
- Stills start with cold lighting history. They do not test the accumulated history or prepared animation used in films.
- All three completed films drop abruptly at frame 471, reach their minimum SSIM of about 0.976 at frame 479, and recover at 480. The shared cause could be the FieldC1 reference, the encoder or a systematic renderer difference. It is unresolved.
- A3 alone dips to about 0.979 around frames 371–383 using the same renderer as A1 and A4. Run-to-run variation can therefore move the score that far.
- No same-renderer comparison, such as A1 against A4, sets a noise floor. No lossless film-frame comparison exists.

### 4. Strict natural-subject validation is incomplete

Cornell passes within its scope. The natural subject does not yet:

- Cycles matches cover isolated diffuse stone, a smooth wet coat and thin transmission, at 128 × 128. The complete wet-granite material, with roughness, moisture, normals and beads together, has no match.
- `Phase674/Valley/Reference.metal:7` stops at six bounces. Line 29 uses `skyLight`, which caps sky radiance at 4. This is a useful comparison image, not a strict reference.
- Two-seed agreement (RMS 0.0052–0.0094) measures noise. Both seeds share the same simplifications, so it cannot reveal bias.

### 5. "Zero invalid samples" omits traced lighting

In the renderer source saved with StayPilotA, `Transport.metal:274` replaces nonfinite traced light with zero, and line 209 does the same for another sum. Neither is counted. The counter at `River.metal:795` runs later. The reported zero is true for final values only. The traced-light clamp applies to E, Study C and StayCA, so this is not a StayCA regression.

### 6. The frozen audit does not cover StayCA

The 1,028-file manifest contains no Speed, Swift or Stay entries. Its success says nothing about the StayCA app, its delivery script or its films. The work after commit `e487f36` is also uncommitted.

## StayCA renderer changes

I compared the original and trimmed shaders by reading (`Phase674/Speed/build.py:8-22`). Each edit skips a term whose weight is exactly zero, or reuses a value already computed:

- Valley and cloud sampling where the result has no weight
- Small gravel when it was not selected
- Sky clouds near or below the horizon, and cloud shading without cover
- Back lighting when transmission is zero
- Haze at close range
- A second direct-light evaluation, now reused

**I found no reduction in samples, resolution, geometry, ray count or lighting.** Film records agree: all use budgets 8/8/10/44/10/10/12/9, unscaled 4K and, for Study C and StayCA, 9,669,620 triangles. Small pixel differences fit fast-math recompilation, but I have not proved that cause.

The resident process creates a new surface and encoder for each shot. Animal animation clears and reseeds on each call. I found no state leaking between shots.

**Recovery is untested for StayCA.** `Phase6731/Tools/qualification.py:25-30` labels a check "restoredShot 4", but it only decodes the existing shot and compares it with the film. It does not interrupt or resume anything.

## Water sharing

The logic in `Phase674/Speed/deliver.py:12-20` is sound and stops on error. It runs the simulation, hashes the result, checks the existing file against that hash, clones it, hashes the clone and only then replaces the fresh file. All of this is inside the timed setup. A4's setup was 7.63 s, against 6.32–6.71 s before.

This is storage sharing, not reuse of old water to save time. Two small gaps:

- `run.json` does not record that the rendered file is a clone.
- The check for other GPU jobs between shots was replaced by a disk-only check. Contention during a run can go unnoticed.

## Experimental variants

| Variant | Largest still difference | Pilot result |
|---|---:|---|
| TileTest1 | 22/255 at Sunset | 28.52 s, against a 32.28 s control |
| Decision1–3 | 22/255 | No qualifying evidence |
| Decision4 | 1/255 | No qualifying evidence |
| Whole | 2/255 | 32.36 s, against 35.61 s and 33.92 s controls |
| Packed1 | 3/255 | **44.24 s, slower** than the 35.61 s control |
| Bound1 | 3/255 | 33.90 s, about equal to the 33.92 s control |
| Select | 4/255 at Forest | In progress when I read it |

- **Do not use the original tile variant.** Its Sunset error is a real change. Whole removes the group split and the error, which points to that split. The mechanism is unproven.
- **Whole is the most interesting completed pilot**, at about 8% lower projected film time than either control. Falls was slower than both. The runs were single and not alternated.
- **The stills speed table is misleading.** `Phase674/Speed/round2.py:40` prints a before and after time, but every "before" is the same instrumented 12.78 s run from 27 December. Packed1 looks 36% faster there and was slower in its own pilot.
- `filmStaySelect1` had just started at 12:39. It is **pending** and supports nothing here.

## Cornell

Passes for a diffuse 96 × 96 room with 36 triangles:

- 9,216 rays with no triangle mismatches
- Two 4,096-sample seeds differ by 0.00755 RMS
- Cycles differs by 0.00631 RMS
- Restart and reordered tile restoration are byte-identical

It does not test glossy, transmitting or natural materials.

## Five hero scenes

JSON records 24-frame native clips for forest, lupine, rock, falls and trout, plus inserts and a 15-second 1080p study. **I viewed none of them, so visual acceptance is pending for all five.**

- The worst frame-interpolation scores are 25.25–31.29 dB. Those frames need viewing.
- Film F is 15 s, against the tracker's proposed cut of about 60 s.
- Film slot C holds a historical speed control. The separate optimized foundation with the later repairs is missing, as `Phase674/Q508.md` discloses.
- `docs/Phase-6.7.4-review/Hero-Environments.md` asks for more than was delivered, including the longer five-variant waterfall study, pollinator contact and tank trout.

## Q508 requirements

"Limited" means shown within a narrow test, not approved for production. Evidence paths are relative to `Phase674/`.

| Requirement | Status | Evidence | Main gap |
|---|---|---|---|
| 1. Native Metal reference | Limited | `Trace.metal`, `Valley/Reference.metal` | The strict lab and the simplified valley adapter are separate tools |
| 2. Shared scene and materials | Partial | `Evidence/primary.json` | Geometry and cameras match. Material and transform parity is open |
| 3. Progressive rendering | Partial | `test_strict.py`, `Tiles.swift` | Restart shown in the strict room, not a natural scene |
| 4. Physical transport | Limited | `Evidence/convergence.json`, `Evidence/probe.json` | Controlled scenes. No path-by-path energy accounting |
| 5. Dielectric boundaries | Partial | `Interfaces.metal`, `Evidence/SlabValidation.json` | The nested medium stack is not in the scene integrator |
| 6. Direct lighting and importance sampling | Limited | `LabChecks.metal` | Unblocked fixtures only. Real window visibility is open |
| 7. Multiple bounces | Limited | `Evidence/wave.json` | Natural transport is still approximate |
| 8. Volume rendering | Partial | `Evidence/uncertainty.json` | Reduced grid. Multiple scattering is approximate |
| 9. Water and caustics | Partial | `Evidence/flux.json` | Screen-space refraction and horizontal receivers only |
| 10. Camera and motion | Partial | `Evidence/worst.json`, `Evidence/physics.json` | No complete shutter with deforming geometry |
| 11. Scientific scenes | Limited | `Evidence/oracle.json`, `Evidence/boundaries.json` | Controlled scenes. Known failures are disclosed |
| 12. Blender Cycles | Limited | `Evidence/wet-cycles.json`, `Evidence/thin-cycles.json` | Diffuse, wet and thin surfaces in isolation |
| 13. Disney cloud | Limited | `Evidence/clouds.json` | Grid reduced four times per axis. Not used in delivery |
| 14. Reconstruction | Limited | `Evidence/oidn-metal.json`, `Evidence/temporal.json` | Offline RGB proxies. No equal-time or moving per-lobe test |
| 15. Adaptive sampling | Limited | `Evidence/packed.json`, `Evidence/allocation.json` | Benefit in motion is unproven |
| 16. Five reference environments | **Open** | `Valley/Reference.metal` | Simplified 320 × 180 stills, not strict references |
| 17. Five production demonstrations | Pending | `showcase.py` | Clips exist. I have not viewed them |
| 18. Full path feasibility | Limited | `Evidence/sustain.json` | A frozen-geometry result that already exceeds the budget |
| 19. Hybrid experiments | Limited | `Evidence/paired.json` | Combined builds. Individual effects are not isolated |
| 20. M1 Pro performance | Limited | `Evidence/finalists.json`, `Speed/measurements.json` | Full exports ran under different conditions |
| 21. Visual dashboard | Pending | `Results/ReviewC.html` | Not viewed |
| 22. 15-minute baseline | Release E only | `Evidence/rechecked.json` | Study C and StayCA have not qualified |
| 23. Independent review | Delivered, not signed off | This file | The review exists. Its blockers remain |
| 24. 6.7.5 handoff | Limited | `ACCEPTANCE.md` | Remaining gaps are listed. No feature is approved for transfer |

The full path integrator averaged 1,666 ms of GPU time per 4K frame at one sample. It is a research tool at that cost, not a production path.

## Blockers and smallest tests

| # | Blocker | Reference | Smallest test that resolves it |
|---:|---|---|---|
| 1 | Cold timing | `Phase674/Speed/deliver.py` | Three consecutive cold films with one frozen script, on AC power, with GPU load logged throughout. Each under 900 s |
| 2 | Film parity | `Phase674/Speed/README.md:17` | Decode A1 against A4 for a noise floor. Then compare lossless frames from Study C and StayCA for film frames 468–491 |
| 3 | StayCA stills | `Phase674/Speed/resident.py` | Render the nine views with the StayCA app and compare them with SpeedBase |
| 4 | Recovery | `Phase6731/Tools/qualification.py:25` | In an APFS copy of a finished run, remove one shot, resume and compare its frames with the original |
| 5 | Invalid traced light | `Phase6731/Results/StayPilotA/Transport.metal:209,274` | Count nonfinite values before replacement, on one frame per hero scene |
| 6 | Wet granite | `Phase674/Field/run.py`, `Field/cycles.py` | Match one full wet-granite still in Cycles |
| 7 | Strict natural reference | `Phase674/Valley/Reference.metal:7,29` | Render one view without the sky cap, at two path depths, and show that the result has settled |
| 8 | Provenance | `Phase674/audit.py` | Add a manifest for the StayCA app, sources, delivery script and qualifying films, then verify it |
| 9 | Hero motion | `docs/Phase-6.7.4-review/Visual-Review.md` | View the five clips at full and quarter speed, starting with falls and trout |
| 10 | Hero scope | `docs/Phase-6.7.4-review/Implementation-Tracker.md` | Deliver Films C and F as specified, or have the owner record a reduced scope |

Two further tests are needed only for specific claims:

- **A code speedup percentage:** alternate Study C and StayCA on the 48-frame pilot in the order C/A, A/C, C/A.
- **Promoting Whole or Select:** alternate it with StayCA in the same way. If it wins, check nine views and motion, then run three cold films. Qualification restarts because the renderer changes.

## Suggested wording for the speed claim

> StayCA delivered one 60-second 4K film in 833.9 seconds. Two other completed runs took 925.9 and 978.6 seconds. Qualification is open.

## Explicitly pending

- All motion, including the five heroes, inserts, interpolation and StayCA films
- `filmStaySelect1` and every later export
- The Select pilot
- Any visual claim about images I did not open
- Q508 rows marked Partial, Pending or Open
