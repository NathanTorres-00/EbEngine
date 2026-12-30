# Mac validation · operator quick start (M1 Pro)

This is a one-page guide. For the full detail (thresholds, the A-B-B-A design, strict mode) see
[README.md](README.md). No stage has ever run on a Mac; your run will be the first, so expect
some compile errors.

## 1. Prerequisites

- **Software.**
  - macOS with the Xcode command-line tools (`xcrun metal`, `swiftc`, `clang++`, `patch`).
  - Python 3 with NumPy, Pillow and matplotlib.
  - ffmpeg with `h264_videotoolbox`.
  - Node 22 and npm. Stage lab/35 also needs network access to install Playwright Chromium.
- **Local build products that are not in Git.** Stages that need one exit 2 and name it.
  - In `native/Phase6731/build/`: `StayCA.app`, `StayCTile1.app`, `flow.bin`, `water`.
  - Also `Results/FieldC/spec.json`, `Results/SpeedBase` and `Results/StayPilotA`.
  - Lab/70 also needs the A4 film masters.
- **Machine state.** AC power, lid open and other GPU work paused. Film stages need at least
  16 GiB free.

## 2. Quick run (levels 1–5, about the first hour)

Run these from the repo root:

```sh
bash native/CloudResearch/MacValidation/run-validation.sh --list            # what will run, with levels
bash native/CloudResearch/MacValidation/run-validation.sh --dry-run --max-level 8
python3 native/CloudResearch/MacValidation/stages/perf/lib/strict.py spec \
  --settings-from native/Phase6731/Results/FieldC/spec.json                  # marks the strict settings verified
bash native/CloudResearch/MacValidation/run-validation.sh --keep-going      # default --max-level 5
```

`--keep-going` makes the run continue past the first compile error, so you see every stage.
Without it, the run stops at the first failure.

To re-run one group, use `--only`, for example `--only 'perf/5*'` or `--only 'realism/*'`.

Realism stages 60, 70 and 80 are cheap (CPU gates plus compile checks) and carry `# level: 3`,
so a quick run includes them. Run only the realism group like this:

```sh
bash native/CloudResearch/MacValidation/run-validation.sh --only 'realism/*' --keep-going
```

Optional settings:

- `EB_REALISM_RENDER=1` builds side-by-side review apps.
- `EB_FILM=/path/film.mp4` adds the exposure-at-cuts gate to realism/80.

## 3. Expensive stages (gated)

| Flags | Stages | Notes |
|---|---|---|
| `--max-level 7 --allow-expensive` | perf/60 (film-mode lupine clips), perf/70 and perf/71 (A-B-B-A on the 192-frame lupine), lab/70 (decodes two 60 s 4K films) | perf/70 reads `EB_PATTERN` (from perf/55) and `EB_LUPINE_SPP`, default 44. perf/70 gives both arms that spp (pattern cost at equal spp); perf/71 runs A at 44 and B at `EB_PATTERN_SPP` (default 40), the projected saving. |
| `--max-level 8 --allow-expensive --allow-film` | perf/80, a full cold 4K film A-B-B-A via `Speed/deliver.py`, about 1 hour | Needs `EB_FILM_CANDIDATE=<pilot tag>`; it exits 2 without it |

`EB_STRICT_RUN=run.json` with `--only 'perf/15*'` labels any run `comparable-strict-a4` or
`not-comparable`.

## 4. Where the results land

- **The run.** `native/CloudResearch/MacValidation/results/<UTC stamp>/` (git-ignored) holds:
  - `summary.json`, with one row per stage (status, exit code, seconds, log);
  - `environment.json` (git revision, macOS, power, thermal state, Metal compiler);
  - one folder per stage with `stage.log` and, where the stage writes one, `result.json`.
- **Realism study outputs.** These go to `Experiments/realism/out/macvalidation/`, or to
  `$EB_VALIDATION_OUT` if you set it.
- **Perf variant apps and runs.** These become new bundles in `native/Phase6731/build/` and new
  folders in `Results/`. Both are git-ignored there.
- **Lab/25.** Appends one entry to `Lab/history.jsonl`. Commit that file; never rewrite it.

## 5. Reading pass and fail

| Status | Meaning |
|---|---|
| `pass` (exit 0) | Gate met |
| `fail` (exit 1) | Crash, compile error or assertion. Record it, especially for perf/10 and the realism compiles. |
| `skipped-prerequisite` (exit 2) | A missing app, file, npm or Chromium. Read `stage.log`. |
| `threshold-fail` (exit 3) | A measured result that misses its gate, such as no tile variant reaching peak ≤ 3, or a pattern that wins only on mean error. This is a finding, not a crash. |
| `skipped-level` / `skipped-expensive` / `skipped-film` / `skipped-platform` | Not run with these flags |

A timing counts only when its A-B-B-A row says `resolved = true` and the strict gate says
`comparable-strict-a4`. Quality uses linear-light dumps through `Lab/metrics.py`. The H.264 film
convention is used only for full films.

## 6. Rollback

Nothing touches production:

- Stages never edit tracked files under `native/`.
- Realism stages patch a temporary copy of `native/Phase6731`.
- Perf stages build new variant bundles (`StayCPattern`, `StayCTileSafe`, `StayCSplit`).
- Every run writes new, uniquely tagged result folders.

To roll back, delete these:

- `MacValidation/results/<stamp>`;
- `Experiments/realism/out/macvalidation`;
- the new bundles in `native/Phase6731/build/`;
- the new tagged folders in `native/Phase6731/Results/`.

Release E, Study C, StayCA and every earlier result stay untouched. A candidate reaches the
renderer only through a separate, reviewed change, and reverting that change restores StayCA.
