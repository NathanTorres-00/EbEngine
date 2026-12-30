# Lab — comparison tools, evidence validator, baselines

**Usage (for every agent).** Import the shared metrics instead of writing your own:
`sys.path.insert(0, "native/CloudResearch/Lab"); import metrics` (numpy + Pillow only).
`img, space = metrics.read_image("x.pfm")` reads PFM as `linear` and PNG as `display`
(0..1). `metrics.compare_images(candidate, reference, space)` returns PSNR, SSIM (Gaussian
11x11, sigma 1.5, per channel, mean and Rec.709 luma), max error with its `(y, x, channel)`,
error percentiles, and for `space="linear"` also linear RMSE, relative error and relMSE.
`metrics.diff_heatmap(a, b, path="heat.png")` writes a heatmap; `metrics.temporal_flicker(frames,
reference_frames)` and `metrics.sequence_metrics(...)` cover sequences and worst frames.
The film convention of `native/Phase674/Speed/report.py` (ffmpeg SSIM "All" on 8-bit YUV420
video, PSNR from mean MSE) is **separate**: `metrics.film_metrics(reference_mp4, candidate_mp4)`,
tagged `convention: "ffmpeg-yuv420-film"`; never compare it with linear-light numbers.
CLI: `python3 Lab/metrics.py compare cand.png ref.png --heatmap heat.png` and
`python3 Lab/metrics.py film ref.mp4 cand.mp4`. C++ prototypes: `#include "Lab/metrics.hpp"`
(`eb::lab::psnr`, `eb::lab::max_abs_error`, same definitions). Validate evidence with
`python3 Lab/evidence.py validate` (checks every `Evidence/*/result.json` against EVIDENCE.md).

## Files

| File | Purpose |
|---|---|
| `metrics.py` | Image, sequence and film metrics; PNG/PFM readers and writers; CLI |
| `metrics.hpp` | Header-only C++17 PSNR / MSE / max-error, same definitions as metrics.py |
| `evidence.py` | result.json validator, baseline registry, regression comparison, reports |
| `baselines.json` | Registered baselines (`evidence.py baseline add`); holds `a4-film-historical` |
| `selfcheck.py` | Measured self-check → `Evidence/lab-metrics-selfcheck-001` (film convention vs numpy, metric cost on this CPU) |
| `seed_historical.py` | Writes `Evidence/lab-hist-*` (label `historical`) from `native/Phase674/Speed/measurements.json`; `--check` verifies they are current |

## Evidence CLI

```sh
python3 native/CloudResearch/Lab/evidence.py validate            # exit 1 on any error (--strict: warnings too)
python3 native/CloudResearch/Lab/evidence.py scaffold perf-x-001 --owner perf --label measured --title "..." [--write]
python3 native/CloudResearch/Lab/evidence.py baseline add my-base perf-x-001
python3 native/CloudResearch/Lab/evidence.py compare perf-x-002 --baseline my-base --rule wall_s:lower:0.03 --out report.json
python3 native/CloudResearch/Lab/evidence.py hardware             # cpu, cores, os, memory, git sha + dirty flag
```

`compare` writes a machine-readable report (run and baseline hardware and revision, host
hardware, host git state, per-metric delta / relative change / status, regressions,
improvements). It exits 0 (no regression), 1 (regression) or 3 when label or hardware differ,
in which case no metric is ranked (status `not-comparable`): a Linux CPU time is never compared
with an M1 Pro GPU time. Default directions come from metric names (`psnr`, `ssim`, `margin`,
`saved` higher is better; `_s`, `_ms`, `error`, `rmse`, `bytes` lower is better; `*_frame`
unranked); override with `--rule name:lower|higher:tolerance[:abs|rel]` (default 2% relative).

Image pairs for the dashboard: name images `<stem>-reference.png` / `<stem>-candidate.png`, or
include an image whose name contains `reference` and siblings with the same stem
(`scene-reference.png`, `scene-before.png`, `scene-after.png`).

## Definitions

- `mse` is the mean over all pixels and channels of `(a-b)^2`.
- `psnr(a, b, peak) = 10 log10(peak^2 / mse)`; `inf` for identical inputs. Display images use
  peak 1.0 (equivalent to 255 on 8-bit data). Linear images use the reference maximum unless
  a peak is given; PSNR and SSIM then use values clipped to `[0, peak]`.
- `relative_error = mean(|a-b| / (|b| + 1e-3))`, `relmse = mean((a-b)^2 / (b^2 + 1e-2))`,
  with `b` the reference. Only reported for linear data.
- SSIM follows Wang et al. 2004 with the `valid` window region (no padding), K1 0.01, K2 0.03.
- `temporal_flicker(frames, reference)` is the per-step RMS of the candidate's luma change
  minus the reference's luma change. Without a reference it measures raw change and rewards
  smearing, so judge temporal reconstruction against a converged reference.
- Film convention (`film_metrics`): input 0 is the reference, input 1 the candidate, ffmpeg
  `psnr` and `ssim` filters with stats files; `psnr = 10 log10(65025 / mean(mse_avg))`,
  `ssim = mean(All)`, `minimum = min(All)`, `frame = argmin` (zero based). This includes
  H.264 encoding differences. ffmpeg writes `mse_avg` with two decimals, so the convention
  inherits that rounding (as report.py does). ffmpeg's SSIM uses 8x8 blocks, not the Gaussian
  window above, which is another reason the two SSIM numbers are not interchangeable.

EXR is not read (no new dependencies); convert to PFM.

## Temporal tools (round two)

- `flicker_map(frames, reference)`: per-pixel RMS of the excess luma step (candidate change minus
  reference change); `ghosting_map(candidates, references)`: per-pixel least-squares alpha in
  `c[t] - r[t] = alpha (r[t-1] - r[t])` — the share of the previous reference frame the candidate
  still shows — over pixels where the reference changed by more than 5% of its range.
- `sequence_report(...)` adds both maps, per-step ghost alpha and the worst frames (PSNR, SSIM,
  flicker step, ghost step) to `sequence_metrics`; `python3 Lab/metrics.py sequence CAND_DIR REF_DIR
  --heatmaps DIR --stem NAME` runs it on two folders of frames.
- `Lab/temporal_demo.py` → `Evidence/lab-temporal-demo-001` (CPU-rendered orbit frames, 1 spp and
  a naive moving average vs a 16-spp reference). Frames named `<stem>-<variant>-NNN.png` show up in
  the dashboard's sequence viewer.

## Sweeps and the budgeted optimizer (round two)

```sh
python3 native/CloudResearch/Lab/sweep.py run native/CloudResearch/Lab/sweeps/lupine-pattern-spp.json --budget 1.5 [--no-prune] [--dry-run]
python3 native/CloudResearch/Lab/sweep.py pareto lab-sweep-lupine --quality psnr_tm:max --cost cpu_s:min
python3 native/CloudResearch/Lab/sweep.py optimize lab-sweep-lupine --budget 2.5
```
A spec (JSON, see the docstring) names another agent's binary, an argument template, a grid,
which parameters are batched into one invocation, how to parse its JSON-lines output, and the
quality and cost metrics. One evidence record per point (`<prefix>-<values>`), one summary
(`<prefix>-summary`) with the Pareto front and the best point under the budget. With
`cost_model` and `--budget`, points predicted (linear in that parameter) to exceed 1.25x the
budget are pruned. Usage errors stop the sweep (`cli_mismatch`), missing output keys mark the
point `output_format_changed`, and the binary's SHA-256 is checked after every run. The target is
never modified; if its binary is missing the spec's `fallback` compiles its unmodified source into
`Lab/out/bin`.

## Regression history (round two)

`Tests/run-all.sh --regress` → `Lab/regress.py record --suites … --check`: appends one line to
`Lab/history.jsonl` (never rewritten) keyed by git revision and a hardware fingerprint, with suite
results, live CPU probes (median of 5, pinned) and tracked evidence metrics, then compares it with
the previous entry on the same hardware using `Lab/regress-thresholds.json`. `python3
Lab/regress.py show` lists entries. Mac stage `MacValidation/stages/lab/25-regress-history.sh`
adds the Mac's own entries.
