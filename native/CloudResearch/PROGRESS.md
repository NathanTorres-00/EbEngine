# Progress (living document)

Branch: `claude/project-thread-22wwpo` (the branch this environment assigns;
the brief suggested `cloud/render-optimization`). Never merged to main.

Environment (measured 2026-12-30): Linux x86_64, 4 cores, 15 GiB RAM, no GPU,
no /dev/dri, no Metal. g++ 13.3, clang 18.1, Python 3.13 with numpy 2.5 and
Pillow, Node 22.24, ffmpeg, cmake, ninja. Root suite: `npm test` 63/63 pass.

## Team

| Role | Model | Scope |
|---|---|---|
| Lead / integrator | Opus 5.5 (this session) | Split, integration, commits, report |
| Advisor | Fable requested but unavailable in this environment; every advisor review (ADVISOR-1, ADVISOR-2) ran on Opus | Reviews the split, phase boundaries, unsticks loops |
| Perf agent | Opus | Phase 1 audit, Phase 2 optimization prototypes, Mac validation |
| Realism agent | Opus | Phases 3–4 realism experiments and research |
| Lab/workspace agent | Opus | Research lab, dashboard, tests, Phase 5 workspace prototype |

## Status

Cloud work is complete for this assignment. Mac validation has not run. Start with
[REPORT.md](REPORT.md); to resume, read [CONTINUATION.md](CONTINUATION.md).

- [x] Branch, directory skeleton, evidence format
- [x] Phase 1 audit, performance model, ranked roadmap (Architecture/)
- [x] Phase 2 optimization prototypes. These are CPU prototypes and Metal/Swift candidates;
      **nothing was compiled for Metal or measured on the M1 Pro.**
- [x] Phase 3–4 realism experiments and research (CPU references and patch candidates)
- [x] Research lab and dashboard. `Dashboard/data.js` has been rebuilt with all 52 records.
- [x] Workspace prototype. Structural tests only; pixel review waits for Mac stage lab/35.
- [x] Mac validation package (`MacValidation/`, `QUICKSTART.md`). Only a dry run on Linux has
      been done.
- [x] Final report (REPORT.md) and continuation (CONTINUATION.md)
- [ ] Mac validation run (stages 1–8 on the M1 Pro): the next owner's first task

Headline results (labels and sources in REPORT.md, Numbers):

- A4 833.9 s equals Release E (historical).
- Per-sample work is ≈ 682 s of the GPU span (estimated).
- The best-supported speed candidate is the lupine `prog` pattern at 40 spp, projected at
  ≈ 15.9 s.
- The projected roadmap total is ≈ 703 s; under 10 minutes is not demonstrated.

## Log

- 2026-12-30 02:46 UTC: CloudResearch skeleton, evidence format, this log (ca05fa7).
- 02:52: Advisor review 1 (on Opus; Fable unavailable). Shaders split into Perf/ and Look/,
  per-owner validation stages, worker rules (f96b54d, 608a3ac, e3515ac).
- 04:40: Round one committed for all three workers (3626a88, 10ba871, b44e595).
  - Perf: audit, model, roadmap, prototypes, Mac package.
  - Realism: ebref, waterfall, bubble, lupine, atmosphere, survey.
  - Lab: metrics, validator, dashboard, test runner, workspace.
- 04:48: Advisor review 2 recorded (b4ec3b0). It required integrity corrections:
  - the lupine projection;
  - the 245 s residual;
  - mixed labels;
  - the waterfall and bubble metrics;
  - the workspace estimate.

  The lead decided to leave pixel review to Mac stage lab/35, because the browser download
  is disabled here.
- 05:49: Round two committed (61a526e, 3d53150, bcc6b93) and the label note added (b238b1a).
  - Corrections: lupine 47.6–67.5 s → ≈ 15.9 s; disocclusion 51–88%; waterfall against a
    768 spp reference; bubble candidate2; leave-one-shot-out estimate.
  - Perf: water solver (Mac hash not reproduced; OPT1 −33% on Linux), delivery model
    (≤ 18.8 s), temporal reuse, strict A4 gate.
  - Realism: reference set, falls volume, leaf, terrain, camera.
  - Lab: CPU preview frames, sweep runner, regression history, temporal tools.
  - Status: 15/15 suites (history entry 1) and 52 valid evidence records. The final quick run
    (history entry 3) had 18 suites: 17 pass, 1 skipped (`Lighting/atmosphere`), 335 s.
- Final: REPORT.md, CONTINUATION.md, MacValidation/QUICKSTART.md and this update written for the
  lead to commit.
