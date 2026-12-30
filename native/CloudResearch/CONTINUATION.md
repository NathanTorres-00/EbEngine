# Continuation · how to resume EB Engine 3.0 cloud research

Read [REPORT.md](REPORT.md) first. This file is for the next agent, who should be able to start
without repeating work. All paths are relative to `native/CloudResearch/` unless they start with
`native/`.

## 1. Branch state (2026-12-30)

- **Branch.** `claude/project-thread-22wwpo`. The brief suggested `cloud/render-optimization`;
  this environment assigns this branch instead. It has never been merged to main.
- **HEAD.** `b238b1a`. It was in sync with `origin/claude/project-thread-22wwpo` before the
  report files (REPORT, CONTINUATION, PROGRESS, MacValidation/QUICKSTART) were written. The lead
  commits those.
- **Scope of the changes.** Since the prompt commit `3607da5`, the branch touches 406 files with
  51,688 insertions and no deletions, all inside `native/CloudResearch/`.
  `native/Phase673` and `native/Phase6731` are unchanged.

Commits after `main` (oldest first):

| Commit | Subject |
|---|---|
| ca05fa7 | Set up CloudResearch skeleton, evidence format and progress log |
| f96b54d | Record advisor review and split shared shader and validation folders |
| 608a3ac | Add common worker rules |
| e3515ac | Workers share one tree; lead commits |
| 3626a88 | Perf: architecture audit, performance model, roadmap, C++ prototypes and Mac validation package |
| 10ba871 | Realism: reference path tracer, waterfall, bubble, lupine and atmosphere studies, survey |
| b44e595 | Lab: metrics, evidence validator, dashboard, test runner and workspace prototype |
| b4ec3b0 | Record advisor review of round one |
| 61a526e | Perf round two: corrected lupine projection, water solver benchmark, delivery model, temporal prototype, strict reference gate |
| 3d53150 | Realism round two: full waterfall and bubble metrics, converged reference set, falls volume, leaf, terrain and camera studies |
| bcc6b93 | Lab round two: leave-one-out render estimate, CPU preview frames, sweep runner, regression history, temporal tools |
| b238b1a | Note historical-derived wording in result labels |

`main` is at `3607da5` ("Add cloud agent prompt …").

## 2. Directory ownership

| Owner | Directories |
|---|---|
| Lead | `README.md`, `PROGRESS.md`, `EVIDENCE.md`, `ADVISOR-*.md`, `REPORT.md`, `CONTINUATION.md`, `MacValidation/QUICKSTART.md`, the root `package.json` and lockfile; all commits |
| Perf | `Architecture/`, `Benchmarks/`, `Geometry/`, `Sampling/`, `Reconstruction/`, `Shaders/Perf/`, `MacValidation/run-validation.sh` and `README.md`, `MacValidation/stages/perf/`, `Evidence/perf-*`, `Experiments/perf/` |
| Realism | `Research/`, `Reference/`, `Lighting/`, `Materials/`, `Simulation/`, `Shaders/Look/`, `MacValidation/stages/realism/`, `Evidence/realism-*`, `Experiments/realism/` |
| Lab/workspace | `Lab/`, `Dashboard/`, `Tests/`, `Workspace/`, `MacValidation/stages/lab/`, `Evidence/lab-*`, `Experiments/lab/` |

The worker rules are in `Experiments/COMMON-BRIEF.md`:

- one shared tree;
- no state-changing git commands;
- pin benchmarks with `taskset`;
- report medians of at least 5 runs;
- keep every CPU job under about 10 minutes.

## 3. How to run everything

The durations below come from the handoffs and from `Lab/history.jsonl`. All are on the shared
4-core cloud host (measured, cloud).

| Task | Command (from repo root) | Duration |
|---|---|---|
| All suites | `native/CloudResearch/Tests/run-all.sh` | 15 suites, 420 s in total (history entry 1: Sampling 114.8 s, waterfall 69.0 s, atmosphere 67.9 s, water 46.6 s) |
| Quick suites | `native/CloudResearch/Tests/run-all.sh --quick` | Skips `Lighting/atmosphere` (`.slow`), so about 352 s by subtraction. Round one's smaller tree took ~2.5 min. |
| Regression entry | `native/CloudResearch/Tests/run-all.sh --regress` | Same as a full run, plus probes. It appends to `Lab/history.jsonl`. |
| One area | `run-all.sh --quick --filter Sampling` | ~1.5 min (perf handoff) |
| Evidence check | `python3 native/CloudResearch/Lab/evidence.py validate` | 52 checked, 0 failed, < 0.1 s |
| Workspace | `cd native/CloudResearch/Workspace && npm install && npm test && npm run typecheck && npm run build`; `npm run dev` serves http://127.0.0.1:5190/ | `npm test` is 49 tests; its suite took 8.1 s in history entry 1 |
| Workspace frames | `node native/CloudResearch/Workspace/Tools/render-frames.mjs --width 320 --height 180 --spp 4 --step 48` | ~4.0 s per frame |
| Estimate evidence | `node native/CloudResearch/Workspace/Tools/estimate-evidence.mjs --check` | seconds |
| Dashboard | `python3 native/CloudResearch/Dashboard/build.py`, then open `Dashboard/index.html` (or `python3 -m http.server` in CloudResearch for live heatmaps) | not timed |
| Mac package plan | `bash native/CloudResearch/MacValidation/run-validation.sh --dry-run --max-level 8` | runs on Linux |
| Long CPU studies | `Sampling/run_v2.sh` + `run_v2_extra.sh` (~40 min, 2 threads); full v1 fixture (~8 min); `sheet_study.py` (~3 min); `volume_study.py` (~5 min); `make_refs.py` (falls chunks 3–7 min each); `Benchmarks/water/bench.py --runs 5` (~2 min, needs 5 GiB free); atmosphere `analyze.py` (~2.5 min) | from the handoffs |

The exact per-study commands are in `Experiments/{perf,realism,lab}/HANDOFF.md`. Use the round-two
sections; they supersede round one.

Ignored outputs such as `Sampling/out/v2` (~1.1 GB of PFMs) and `Experiments/realism/out/` exist
only in this cloud tree. A fresh clone has to re-render them (about 40 min for lupine v2).

## 4. Open experiments and their next step

| Experiment | Next step |
|---|---|
| Lupine `prog` pattern (perf-sampling-lupine-002, -seq-001) | Mac perf/55 at 36/40 spp with SSIM, with Forest held at 10. Then a corrected perf/70 (see §6). |
| Tile shading outlier | Mac perf/50: fast math off, `[[invariant]]`, a per-sample probe at Sunset (613,1475) |
| Per-sample split | Mac perf/60, film-mode clips at 22/44 spp. Decides roadmap #6–#8. |
| Fresh-cell 3×3 test (perf-disocclusion-001) | Needs a Mac stage that measures missed disocclusions; none exists yet |
| Temporal reuse (perf-temporal-reprojection-001) | Mac film-mode clip once defocused motion vectors exist. Judge it against converged references with the disocclusion masks. |
| Water OPT1 (perf-water-solver-001) | Rebuild on the Mac. Keep it only if its hash equals the Mac's own unmodified build. |
| Falls volume (realism-falls-volume-001) | GPU density kernel from Cascade/Life flow. Fix the +6–13% brightness. Time the four kernels. |
| Leaf (realism-leaf-001) | Decide bug vs art. At least apply the energy half to Transport or Valley. |
| Atmosphere | Wire in `atmosphere.metal` with an art-directed distance scale |
| Terrain | A breaching (carving) erosion variant and a look review of the far range |
| Camera | `exposure_cuts.py` on filmE3; list the hidden EB_INSERT Dive cut; a DOF gather blur for the lupine background |
| Workspace | Reprojection accumulation in the CPU renderer (a real ghost-metric candidate), node-graph authoring, lab/35 screenshots |
| Lab | A 2048-spp reference sweep through `sweep.py`; a first Mac entry in `history.jsonl` (lab/25) |
| Dashboard | `data.js` rebuilt by the lead with all 52 records; rebuild after new evidence |

## 5. Mac stage order

The single entry point is `bash native/CloudResearch/MacValidation/run-validation.sh`. The
operator guide is [MacValidation/QUICKSTART.md](MacValidation/QUICKSTART.md).

The runner stops at the first failure unless you pass `--keep-going`. Exit codes:

- 0 = pass
- 1 = fail
- 2 = skipped (missing prerequisite)
- 3 = threshold not met

| Order | Stage | Pass | Fail |
|---|---|---|---|
| 1 | `perf/15` strict gate. Run `strict.py spec --settings-from native/Phase6731/Results/FieldC/spec.json` first. | the selftest passes; a run is labelled `comparable-strict-a4` | exit 3 `not-comparable` |
| 2 | `perf/10` compile; `realism/10` ridge | every `.air` compiles; the CPU gates hold | any compile error (it is the first real compile) |
| 3 | `perf/20`, `lab/20`, `lab/25`, `realism/20` | all tests pass | any assertion |
| 4 | `perf/30`, `realism/30`, `lab/35` | fixtures agree with the cloud evidence; screenshots written | a mismatch, or no Chromium (exit 2) |
| 5 | `perf/40`, `realism/40` | with `EB_PATTERN` unset, the output equals StayCA's PNG exactly (peak 0) | any difference |
| 6 | `perf/50`, `perf/55`, `realism/50` | a variant reaches Sunset peak ≤ 3 levels; a pattern ≥ engine-44 on all five metrics in every view | exit 3 |
| 7 | `perf/60` (`--allow-expensive`) | the split is recorded; no invalid samples | drift > 5% between repeats |
| 8 | `perf/70`, `perf/71`, `lab/70` (`--allow-expensive`) | `resolved = true`; `film_metrics` equals PSNR 52.2634 / SSIM 0.9974236 | unresolved runs are reported, never claimed |
| 9 | `perf/80` (`--allow-film`) | resolved film A-B-B-A, every row labelled strict | — |

Realism stages 60, 70 and 80 now carry `# level: 3` headers (added by the lead), so they run with
the quick levels without `--allow-expensive`. Stage 80's film exposure check runs only when
`EB_FILM` points at a finished film.

## 6. Known traps

- **The stale 12.777 s.** The nine-still "before" is one stale run. Still percentages are not
  speed-ups. Stills also run 8 cold indirect rounds against the film's 1. Time only film-mode
  clips.
- **The steadiness score rewards smearing.** Judge temporal work against converged references,
  with disocclusion masks and the ghost metrics.
- **The H.264 metric convention is not linear light.** Film PSNR/SSIM is ffmpeg SSIM "All" on
  8-bit YUV420, with PSNR from mean MSE (`Lab/metrics.py film_metrics`, tagged
  `ffmpeg-yuv420-film`). Never mix it with linear-light metrics.
- **h264_videotoolbox vs libx264.** Delivery uses `h264_videotoolbox` at 130 Mb/s. Linux
  `libx264` timings mean nothing for it.
- **Cloud CPU vs M1 GPU.** A cloud CPU millisecond is never an M1 Pro GPU millisecond.
  `evidence.py compare` refuses to rank mixed labels or hardware (exit 3).
- **`Lab/history.jsonl` is append-only.** Never rewrite it. Comparisons only use the previous
  entry on the same hardware fingerprint.
- **The Workspace core test depends on perf-model-001.** `Workspace/Tests/core.test.mjs` reads
  `Evidence/perf-model-001/model.json` and the Phase6731 `Film3-Lupine*.json`. If perf changes
  the A4 decomposition, update `A4` in `src/core/estimate.ts` and rerun `estimate-evidence.mjs`.
- **perf/70 runs both arms at the same spp.** It measures the pattern's cost at equal spp. The
  44 → 40 saving is measured by perf/71, which passes `--clip-b` so arm B runs at
  `EB_PATTERN_SPP` (default 40) while arm A stays at 44.
- **The water flow hash is platform-specific.** Linux `flow.bin` never passes the strict gate.
- **Scene digests need FMA.** Without `-mfma -ffp-contract=on`, the triangle count is off by 489.
- **The repository does not hold the A4 shaders.** River, Transport, Valley and Material differ
  from the A4 source hashes; the A4 copies live in the Mac-only `Results/FieldC`.
- **Stale documents.**
  - `Workspace/README.md` still says "40 tests"; the current count is 49.
  - PERFORMANCE-MODEL §6 names `perf/30-pass-split`; the real stage is `perf/60-perf-pass-split.sh`.
  - ADVISOR-1 quotes a lupine fit of "115 ms + 20.8 ms"; the model fit is 129.4 ms + 20.67 ms.

## 7. What not to repeat

- **Do not try to download Playwright, Chromium or any other browser here.** The download host
  is disabled on purpose; use lab/35 on the Mac.
- **Do not chase dead ends:**
  - Packed1 and Bound1;
  - lower lupine spp with the current pattern;
  - the one-expression `engine-r2` pattern;
  - the half-resolution defocus layer;
  - Wrenninge octaves for the falls;
  - water OPT2 on the shared host;
  - Linux reproduction of the Mac flow hash (time-boxed after the libm probe).
- **Do not redo the round-one corrections** (see REPORT, Integrity corrections). Never quote the
  round-one numbers 47.6–67.5 s, 47–88%, "~70%", 0.98× or "within 0.8%".
- **Do not re-render the lupine v2 set** if `Sampling/out/v2` exists. `analyze_v2.py` and
  `temporal.py` reuse it.
- **Do not write outside your owner's directories,** and never edit `native/Phase673` or
  `native/Phase6731`. Patches go to copies.
