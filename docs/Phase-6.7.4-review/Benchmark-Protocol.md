# Benchmark protocol

## Lock the comparison

Use [the accepted control](../../native/Phase673/README.md) and [qualification records](../../native/Phase673/Evidence/qualification.json). Save machine, OS, toolchain, active power state, thermal state, pressure, swap, free storage, build and shader hashes, source inputs, camera paths, animation, material settings, seed, shutter, sample policy, color and encoder. Original output is 3840 × 2160 at 24 fps with 1,440 frames, 8-bit Rec.709 H.264. Pin the original VideoToolbox settings including 130 Mbps target. Separate alternate formats, proxy resolution and creative edits.

Use distinct result labels for exact, numerically equivalent, perceptually equivalent, improved at equal cost and experimental. Exact claims require comparing the specified buffers or decoded frames, not container sizes. Predeclare precision bounds for numerical equivalence. Require normal motion, reference crops and independent review for perceptual equivalence. Show any change to resolution, geometry, samples, temporal filtering or cache state.

## Cost ladder

1. Run unit checks, known pixels, cropped references and native stills. Freeze exposure and camera.
2. Compare matched clips of 24, then 48 frames. Include first-frame cost, cold restart, camera cuts and disocclusion. Use a five-second sequence, then an entire shot, before promoting expensive trials.
3. Alternate three complete matched pairs in balanced order B/X, X/B, B/X. Record failures and all ordering effects. These pairs establish comparison evidence. For consecutive qualification schedule a separate uninterrupted candidate series of three if necessary.
4. Start every cold job in a new empty output directory. Time project submission through load, simulation, scene setup, probes, rendering, encoding, drain, joining and final metadata. Exclude build, reusable asset import, independent verification and review, each reported separately.
5. Reject cold status when a film-specific cache, flow, frame, checkpoint or shot was reused. Build-time cache validation alone cannot certify this. Record surviving OS and driver caches. Warm, resumed and incremental trials each have their own table.
6. Preserve each failed run and reason. Do not cherry-pick triples. If a candidate changes, restart its qualification sequence. Verify storage before each run.

## Verification and decision

Decode independently with a separate reader. Check frame count, rate, resolution, monotonic presentation times, 60-second duration, color tags, range, full sequence, shot cuts, missing or duplicate content and master hash. Inspect pre-encode invalid-value counters. Hash source and output manifests. Independently check that all measured shots and flow were fresh.

Log median, range, slowest, frame p50/p95/p99, setup, join, CPU intervals, GPU spans, queue stalls, allocation, resident footprint, swap change and thermal history. Do not add overlapping intervals. Serialized pass traces guide experiments only. Label estimates and record actual completed extent.

Proof of speed requires three consecutive equivalent results below 600, 540 or 480 seconds for each claimed tier. Production requires each fresh run below 900 seconds. Use 840 seconds internally. Extended 30- and 55-minute profiles require separate qualification before claiming their targets. If the limit is missed, restore the last accepted configuration, isolate the regression and publish the miss.

## Minimum report for every experiment

ID, decision IDs, hypothesis, one changed variable, control and candidate hashes, inputs, order, timing boundary, parity class, sample counts, measured costs, before/after evidence, limits, disposition, rollback and next action. Re-run the combined film because isolated improvements may overlap.
