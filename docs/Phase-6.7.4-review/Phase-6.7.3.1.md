# 6.7.3.1 · Stabilize and recover performance

Freeze Claude’s fb07a0a as B. Preserve 6.6 as A. Run two branches of experiments against B. One changes only efficiency, the other repairs correctness. Apply winning optimizations independently to both. C is the combined stabilized build. A faster film that omits a repair is never substituted for C.

Codex owns renderer work. S02 and S04 require independent checks. Claude is the proposed reviewer. A planned experiment stays open until its evidence exists. Snapshot source and configuration before each change, then restore the last accepted toggle set on failure.

## Implementation order

The prerequisites below are the minimum inputs. Independent work can overlap. Every row inherits the evidence and rollback rules in the benchmark protocol.

## S00 · Inventory and recovery

**Requires** Workspace read access

**Build** Inventory tracked and untracked sources, dependencies from Phase671/build, external assets and rights. Count shared inodes once. Forecast peak disk for each run including partial files. Prepare a recovery manifest and a file-level proposal.

**Advance when** A dry reconstruction resolves every required input. Storage fits the agreed envelope or the proposed change receives explicit approval before growth.

## S01 · Reproduce B

**Requires** S00

**Build** Rebuild in an isolated tree. Match the eight cameras, nine diagnostic views including submerged trout, sample vector, seed, weather, film settings and input hashes. Compare with film2–4. Preserve original outputs.

**Advance when** All inputs resolve. Explain any image or timing drift before optimizing. Validate the restored master independently.

## S02 · Repair measurements

**Requires** S00

**Build** Fork Tools/shimmer.py into validation tooling. Parse FFmpeg frame numbers and infinity before selecting predicted frames. Match source timestamps, trim boundaries explicitly and test both identical frames and injected one-frame defects.

**Advance when** A known 24-frame fixture scores the intended indices exactly. Missing, duplicate or shifted timestamps fail. Reissue all eight scores with counts and worst frames.

## S03 · Profile normal execution

**Requires** S01

**Build** Instrument Lab/FrameGraph.swift, Renderer.swift, Film.swift and FilmSink.swift. Record queue boundaries, overlapping GPU intervals, pass counts, bytes, encoder drain and cold setup. Capture serialized diagnostics separately.

**Advance when** Reconcile whole-film elapsed time and unexplained gaps. Rank geometry, resolve, indirect and submission costs on the actual candidate.

## S04 · Material energy

**Requires** S01 S02

**Build** Compare Metal/Material.metal evaluation, sampling and PDFs for dielectric, wet, film, metal, fuzz and thin sheets. Sweep angle, roughness, IOR and RGB channels. Check nested layers and production presets.

**Advance when** White-furnace excess above 1% fails production after uncertainty is accounted for. Verify reciprocal cases and explain transmission conventions. Archive fixed-light spheres and angular plots.

## S05 · Temporal stability

**Requires** S02 S03

**Build** Instrument Lab/Transport.swift and Metal/Transport.metal for depth, object identity, normal, motion, history length and rejection. Separate newly exposed pixels from stable areas. Compare history off, current and corrected.

**Advance when** Run Q446 motion cases. No unexplained persistent silhouette trails, stale shadows or cut leakage. Show off/on crops and error traces against independent fresh frames.

## S06 · Surface consistency

**Requires** S04 S05

**Build** Trace identifiers and coordinates through Core, Valley.metal and River.metal. Fix steep-bank cobble projection, tangent orientation, texture sliding and shared wetness inputs. Compare grazing, overhead and moving views.

**Advance when** Texture scale stays coherent on steep slopes. No temporal seams or unreported material substitutions. Log remaining topology work for 6.7.6.

## S07 · Water and shafts

**Requires** S05 S06

**Build** Compare the same crossing from above and below. Audit medium distances, surface orientation, reflected objects, submerged shafts and time alignment with the flow grid. Isolate each fix.

**Advance when** Waterline, trout and river pairs show stable lighting under motion. Recheck absorption against the slab fixture. Document the separate waterfall geometry limitation.

## S08 · Restore sampling selectively

**Requires** S03 S07

**Build** Sweep AO 4/8/16/32, volume 5/12/24/48/64 and spray 6/10/16/32 independently. Hold jitter and lights fixed. Test per-tile allocation around high-error regions.

**Advance when** Plot milliseconds against error and normal-speed preference. Keep the cheapest visually supported choice. Preserve higher-cost references.

## S09 · Audit scene-linear output

**Requires** S01 S02

**Build** Capture values before River.metal’s cap of 16, accumulation, both edge falloffs, weather multipliers and AgX. Test one change at a time. Preserve a legacy switch and a clean linear branch.

**Advance when** An exposure ramp, bright water, foliage and sunset show where clipping occurs. Compare a common linear input through both display paths and verify decoded Rec.709 levels.

## S10 · Freeze scene contract

**Requires** S04 S06 S09

**Build** Version IDs, transforms, materials, medium boundaries, units, scene time, camera and random dimensions. Export a compact test scene and a full-frame snapshot. Implement capability reporting.

**Advance when** Both consumers agree on hits, depth, transforms, albedo and camera rays within recorded precision. Unsupported features fail visibly.

## S11 · Remove redundant work

**Requires** S03

**Build** On unmodified B, count repeated pass inputs per sample. Hoist invariants, prune unused reflections, classify background and bound resolve operations. Protect lens-dependent work and secondary visibility.

**Advance when** Paired measurements show a repeatable saving or a rejected experiment with reason. Check every camera, including edge reflections and defocused foliage.

## S12 · Geometry and shading

**Requires** S11

**Build** Compare current forward pipeline, visibility IDs with barycentrics, per-surface reuse and tile grouping. Split resolve into measurable parts, then test selective fusion. Profile geometry and shader divergence separately.

**Advance when** Lupine 22-sample edges, flying silhouettes, steep banks and fine highlights pass matched motion inspection. Report gaps versus B for each variant.

## S13 · Metal residency and scheduling

**Requires** S11

**Build** Sweep memoryless attachments, format precision, tile locality, specialization, resource aliasing and command batches 1/2/3/4/6/8. Bound pending submissions and test startup, steady state and drain.

**Advance when** Resource lifetime and interruption tests pass. Show footprint, swap, bandwidth evidence where available and elapsed savings. Reject gains lost to compilation or contention.

## S14 · Adaptive effort

**Requires** S05 S12

**Build** Keep fixed-sample control. Compare variance and edge-aware tile allocation, per-material reuse and fresh-sample floors. Track actual samples, disocclusion, defocus and shadow quality. Keep reconstructed candidates separate.

**Advance when** No detail loss at 1× or objectionable temporal change. Only unchanged-work or explicitly qualified equivalent results enter their own speed class.

## S15 · Combine winners

**Requires** S12 S13 S14

**Build** Test interactions with one winner removed at a time. Alternate B and finalist over three pairs. Repeat on corrected settings. Use slowest qualifying time. Log 600, 540 and 480 second outcomes.

**Advance when** Select fastest verified equivalent candidate. Record rejected variants and unresolved bottlenecks. Never infer a speed qualification from clips.

## S16 · Reinvest savings

**Requires** S08 S09 S10 S15

**Build** Apply accepted optimizations to corrected materials, motion, water and color. Reconcile the initial 30-second correction target against measured cost. Rank optional restorations by visible gain per second.

**Advance when** C preserves every mandatory repair. Recalculate available time from C before funding later work. Target 840 s internally and preserve the 900 s ceiling.

## S17 · Qualify and hand off

**Requires** S16

**Build** Archive B, optimized B and C separately. Independently decode masters, restore a checkpoint, rebuild a test from the manifest and obtain independent review. Reconcile Q507.

**Advance when** Three fresh C exports each finish under 900 s, visuals pass and failures remain listed. Classify speed claims separately and freeze the C manifest for R00.

## Release review

Publish the fastest equivalent configuration and the corrected production configuration with separate settings and timing distributions. A missed speed target remains open for 6.7.19 after credible alternatives are exhausted. If C exceeds 900 seconds, keep B available and continue repairs. Reference research can proceed independently.
