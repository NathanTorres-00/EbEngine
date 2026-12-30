# Mac validation package

One entry point runs every owner's stages in order, from compile checks to the
full 4K film. Written in the Linux cloud; **no stage has been run on a Mac**.
Results of the dry run on Linux are the only executed outcome.

```sh
bash native/CloudResearch/MacValidation/run-validation.sh --list
bash native/CloudResearch/MacValidation/run-validation.sh --dry-run --max-level 8   # plans only; works on Linux
bash native/CloudResearch/MacValidation/run-validation.sh                          # levels 1-5 on the Mac
bash native/CloudResearch/MacValidation/run-validation.sh --max-level 7 --allow-expensive
bash native/CloudResearch/MacValidation/run-validation.sh --max-level 8 --allow-expensive --allow-film
bash native/CloudResearch/MacValidation/run-validation.sh --only 'perf/5*'
```

## 1. Setup on the M1 Pro

- macOS with Xcode command-line tools (`xcrun metal`, `swiftc`), Python 3 with
  NumPy and Pillow, ffmpeg with `h264_videotoolbox`.
- The existing local build products in `native/Phase6731/build/` from the
  Speed trials: `StayCA.app`, `StayCTile1.app`, `flow.bin`, `water`, and
  `Results/FieldC/spec.json`, `Results/SpeedBase`, `Results/StayPilotA`. These are
  not in Git; stages that need one exit 2 (skipped-prerequisite) and say which.
- ≥ 16 GiB free for film stages; AC power; lid open; other GPU work paused.

## 2. Levels and stages

| Level | Kind | Perf stages | Gate |
|---|---|---|---|
| 1 | compile checks | `perf/10` adaptive.metal and transformed libraries, fast-math on/off; `perf/15` strict A4 reference gate (any platform) | — |
| 2 | unit tests | `perf/20` model, delivery model, variants, BVH, disocclusion, temporal reprojection, sampling fixtures v1/v2, water solver, strict gate, geometry shim | — |
| 3 | synthetic fixtures | `perf/30` CPU fixtures on the Mac CPU | — |
| 4 | small renders | `perf/40` build StayCPattern, one lupine still per pattern | — |
| 5 | 4K stills | `perf/50` tile outlier; `perf/55` pattern quality vs 1024-spp reference | — |
| 6 | short sequences | `perf/60` film-mode lupine clips, default vs constant fragment | `--allow-expensive` |
| 7 | representative shot | `perf/70` A-B-B-A on the 192-frame lupine | `--allow-expensive` |
| 8 | full film | `perf/80` A-B-B-A cold films via `Speed/deliver.py` | `--allow-film` |

Discovery: `stages/<owner>/NN-*.sh` for every owner; order by NN, then owner.
Level is the `# level:` header or the first digit of NN. Exit codes: 0 pass,
1 fail, 2 skipped (prerequisite), 3 threshold not met. Output:
`results/<UTC>/summary.json`, `environment.json` (git revision, macOS, power,
thermal, Metal compiler) and one folder per stage with `stage.log` and the
stage's own `result.json`.

## 3. Thresholds and failure conditions (perf)

| Stage | Pass | Fail |
|---|---|---|
| perf/10 | all `.air` files compile | any compile error (record it; it is the first real compile of these candidates) |
| perf/20 | all tests pass | any assertion |
| perf/40 | `EB_PATTERN` unset reproduces StayCA's PNG exactly (peak 0) | any difference with the default pattern |
| perf/50 | a variant reaches Sunset peak ≤ 3 levels vs SpeedBase | exit 3 if none does (a result, not a crash) |
| perf/15 | selftest passes; with `EB_STRICT_RUN` the run is labelled `comparable-strict-a4` | exit 3 `not-comparable` when any source hash, setting, per-shot spp or flow hash differs from `stages/perf/strict/a4-reference.json` |
| perf/55 | report the smallest spp at which `halton` (the multi-line prog pattern) or `r2` has lupine linear RMSE ≤ engine-44, max and p99.9 error ≤ engine-44, tonemapped PSNR ≥ engine-44 **and SSIM ≥ engine-44**, on every view tested; forest and valley must not get worse at their own budgets | a pattern that only wins on mean error (the CPU fixture's prog-32 wins four metrics and loses SSIM: perf-sampling-lupine-002) |
| perf/60 | per-sample split recorded; no invalid linear samples | invalid samples, or clips that drift > 5% between the A B A B repeats |
| perf/70, perf/80 | `resolved = true`: the B–A difference exceeds both within-arm spreads | unresolved runs are reported, never rounded into a claim |

Quality comparisons use linear-light dumps (`EB_DIAGNOSTIC=1`, `linear-N.f16`)
through `Lab/metrics.py`. The 8-bit H.264 film convention (ffmpeg SSIM "All",
PSNR from mean MSE) stays separate and is only used for full films.

## 4. A-B-B-A repeatability harness

Implemented in `stages/perf/lib/perfstage.py abba` (Mac-only; `abba-plan`
runs anywhere). Design:

- **Order** A B B A, then B A A B for the next pair, so linear drift (battery,
  heat, background indexing) cancels within each pair.
- **Gates before every run**: AC power, lid open, GPU utilization ≤ 10% over
  four 1-s `ioreg AGXAccelerator` samples (first sample ignored), free disk,
  no thermal limit; wait up to 15 min for the gate, then record the run as
  skipped with the reason rather than running dirty. 60 s settle after the gate.
- **Record** with each run: the gate samples, power string, app and shader
  hashes, environment, per-frame GPU span and wall time.
- **Decision**: report medians of A and B, within-arm spreads, and
  `resolved` only when |B − A| exceeds both spreads. Two pairs (4 runs per
  arm) is the minimum; Release E's 1.0% spread suggests 2 pairs resolve
  effects ≥ 2–3% on full films.
- Pilots (6-frame and 24-frame clips) use the same harness with `--kind clip`.
  Clips must be film-mode (steady-state indirect), never the nine-still
  harness, for any timing claim (stills run eight cold indirect rounds).

## 5. Strict reference mode

`stages/perf/strict/a4-reference.json` freezes what made A4: the 33 source
hashes of the A4 record (`eblab`, `water`, `job.py`, every `.metal`, assets),
the flow cache key and SHA-256, per-shot spp `8,8,10,44,10,10,12,9`, frames
per shot, the film's SHA-256 and stream, and the EB_ environment. A4's own
record carries no environment; `deliver.py` asserts it equals
`Results/FieldC/spec.json`, which is Mac-only, so the committed spec holds
Study C's recorded settings marked `unverified`. On the Mac, first run

```sh
python3 native/CloudResearch/MacValidation/stages/perf/lib/strict.py spec \
  --settings-from native/Phase6731/Results/FieldC/spec.json
```

which marks the settings `verified`. `strict.py check run.json [--settings settings.json]`
labels a run `comparable-strict-a4` or `not-comparable` with every reason, and exits 3 when
not comparable; stage perf/15 wraps it (`EB_STRICT_RUN=...`), and the film A-B-B-A
(perf/80) records the label for every row. A timing that is `not-comparable` may be
reported but is never ranked against A4. The flow hash is platform-specific
(Evidence/perf-water-solver-001), so only a Mac-made `flow.bin` can pass.

## 6. Rollback

Stages never edit `native/`. Variant apps are new bundles under
`native/Phase6731/build/` (`StayCPattern`, `StayCTileSafe`, `StayCSplit`) and
results are new folders under `native/Phase6731/Results/` with fresh tags. To
roll back: delete those bundles and folders. Release E, Study C, StayCA and
every earlier `Results/` folder are untouched. A candidate is integrated only
by a separate, reviewed change after its stage passes; reverting that change
restores the StayCA renderer.
