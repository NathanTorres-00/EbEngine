# River Valley · Implementation plan
Review edition · 6.7.3.1 and 6.7.4 · Apple M1 Pro, 16 GB

[Study C evidence and pending gates](../../native/Phase674/ACCEPTANCE.md) · [Separate Claude review](../../native/Phase674/CLAUDE-REVIEW.md)

**Current scope**  The owner selected all 30 milestones in stages, maintaining a 900-second production limit. The [stage review](../../native/Phase674/STAGES.md) lists evidence, pending acceptance tests and the independent review handoff. Release E remains the qualified film. The December amendment still governs storage. Its scope split is superseded.

**Earlier handoff**  The [23 December amendment](Amendment-2026-12-23.md) changes ownership, splits 6.7.4 and sets disk limits. Codex has reviewed S02 and S04 and taken on S05, S06 and S09 for Claude to review. See [Phase6731A](../../native/Phase6731A/README.md).

**Status, 23 December**  The stabilized 6.7.3.1 film is qualified: three cold 4K exports at 835 to 844 seconds. See [results and open items](../../native/Phase6731/README.md). S02, S04, S05, S06, S07 and S09 are in it. The speed work in S11 to S16 is still open. The subsequent R21 wet-rock study is in the stage review.

**First decision for review**  Start with a reproducible film and a corrected measurement system. In parallel, prepare a small wet-granite study. It can show the first visible improvement before the entire tracing backend is finished. Keep the accepted film available throughout.

**Current state**  The approved design covers 510 decisions. This file preserves the original work breakdown. See the [active work log](../../native/Phase6731/README.md) and [reference pilot](../../native/Phase674/README.md) for evidence and pending reviews. The latest qualifying film is 6.7.3.1. Control B remains fb07a0a. All five studies are back in 6.7.4. Storage is the first constraint on new renders.

## Three results worth shipping

1. An equivalent-quality renderer with three fresh masters under 10 minutes. Aim for nine and stretch to eight. Keep the best measured configuration even if it misses.
2. A corrected production renderer with stable motion, conserved material energy and honest highlights. Plan for 14 minutes and require three consecutive cold films under 15 minutes.
3. A native Metal reference renderer with independent convergence evidence, five paired natural studies and a measured shortlist of lighting improvements for 6.7.5.

## Execution waves

| Wave | Work | Review point |
|---|---|---|
| 01 · Establish trust | S00–03 | Storage proposal, restored B and corrected eight-shot measurements |
| 02 · Repair | S04–10 | Fixed-angle material, steep-bank, underwater, motion and exposure pairs |
| 03 · Recover time | S11–17 | Equivalent performance branch and stabilized C with independent timing |
| 04 · Trace | R00–08 | Cornell box, fixed-seed restart and first wet-rock light study |
| 05 · Transport | R09–15 | Boundary, water, cloud, spectral and shutter evidence |
| 06 · Hero studies | R21–25 | Five matched environments with production and reference views |
| 07 · Reduce cost | R16–20 | Equal-time architecture, reconstruction and Cycles comparisons |
| 08 · Demonstrate | R26–28 | Budgeted hybrid shortlist, full-path feasibility and showcase |
| 09 · Decide | R29 | Independent review, delivery manifest and 6.7.5 handoff |

Waves group reviews. The dependencies in the milestone sheets govern scheduling. Begin R00 and R04 while B is being profiled. Prepare asset provenance and camera blockouts early. Compare R06 against Cycles immediately. Wait for material parity and animation before the full R20 review. Reserve one GPU benchmark lane.

## Film controls and output names

| Film | Content | Evidence |
|---|---|---|
| A | Original Phase 6.6 | Existing verified historical master |
| B | 6.7.3 at fb07a0a | Existing film2–4 and a fresh paired control |
| C | Optimized B | Fastest qualifying equivalent build |
| D | Stabilized production | Corrected build, also called control C in Q442 |
| E | Path studies | Raw reference frames, crops and clips with uncertainty |
| F | Five heroes | Five 10-second studies plus 10 seconds of connected context |
| G | Hybrid trial | Matched original edit, full qualification for production claims |
| H | Evolution | Synchronized history with labeled changes |

Use IDs control-66, control-673, speed-673 and stable-6731 in automation to disambiguate control C from film C. The proposed F cut opens with 5 seconds of watershed context, then forest, lupine, granite, falls and trout, closing with 5 seconds of sunlight from below. Keep its timing separate from the eight original shots.

## State and recovery

Proposed runner operations are inventory, restore, build, test, render, profile, compare, verify, report and resume. They are work items. Job inputs include stage, decision IDs, control manifest, candidate revision, shot, frame range, profile, seed and cache policy. Reject unknown options and existing cold output paths. Save state atomically after each verified unit.

Use an evidence folder for each stage, experiment and run. Store manifest.json, events.jsonl, metrics.json, checks.json, pairs, clips and review.md. Record dependency hashes, controls, machine, active process, last verified frame, accepted toggle set, blockers and next action. Save a small Git-tracked summary with checksums and recovery paths. Keep heavy outputs external to Git.

Advance through proposed, running, tested and independently reviewed to accepted, research only, rejected, blocked or deferred. Require reason, evidence and revisit condition for each exception. On interruption validate dependency hashes and rebuild history from the last verified state. Resume development separately from qualification. A failure restores the previous accepted configuration.

## Review navigation

- [Stabilization milestones](Phase-6.7.3.1.md)
- [Path-tracing milestones](Phase-6.7.4.md)
- [All 510 decisions](Phase-6.7-Decision-Register.md)
- [Architecture](Renderer-Architecture.md)
- [M1 Pro budgets](M1-Pro-Performance.md)
- [Five hero specifications](Hero-Environments.md)
- [Validation matrix](Physical-Validation.md)
- [Benchmark protocol](Benchmark-Protocol.md)
- [Research sources](Research-Library.md)
- [Ownership and handoff](Agent-Ownership.md)
- [Storage and recovery](Storage-Recovery.md)
- [Visual review](Visual-Review.md)
- [Original roadmap](../Phase-6.7.md)
