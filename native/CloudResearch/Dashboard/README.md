# Research Lab dashboard

Static, dependency-free page that aggregates every `Evidence/*/result.json`.

```sh
python3 native/CloudResearch/Dashboard/build.py        # writes Dashboard/data.js (+ out/heatmaps/)
open native/CloudResearch/Dashboard/index.html           # or any browser, file:// works
# live difference heatmap with adjustable gain needs http (canvas pixel access):
(cd native/CloudResearch && python3 -m http.server 8000)  # then http://localhost:8000/Dashboard/
```

What it shows

- Evidence table with owner and label filters, search, label badges and validation errors
  (validated with `Lab/evidence.py` against EVIDENCE.md). Clicking a row shows every field,
  the reproduction command, hardware and revision.
- Quality vs performance scatter: choose any two numeric metrics; colour = label (first three
  labels present; the rest fold to grey), shape = owner. A note appears whenever labels or
  hardware are mixed, because those points must not be ranked against each other.
- Image comparison: wipe (drag or arrow keys), side by side, and a difference heatmap with
  gain. Pairs come from evidence images named `<stem>-reference.png` / `<stem>-candidate.png`
  (also `-ref` / `-cand`); `build.py` computes PSNR/SSIM/max error with `Lab/metrics.py`.
  `fixtures/` holds one synthetic pair (labelled *fixture*, not a render) so the viewer can be
  checked before any agent has published pairs; regenerate with `fixtures/make_fixtures.py`.
- Historical benchmarks quoted from `native/Phase674/Speed/measurements.json` (M1 Pro), always
  badged *historical*: film exports, per-shot times, nine-still variants, pilots and the sunset
  tile discrepancy, with the caveats from ADVISOR-1.md beside them.

Seed data: `Lab/seed_historical.py` writes `Evidence/lab-hist-*` (label `historical`) from
measurements.json; no cloud number is shown until an agent writes measured evidence.
`data.js` is generated; rebuild it before committing.

## Round two

- **Sequence comparison**: records whose images include `<stem>-reference-NNN.png` and
  `<stem>-<variant>-NNN.png` get a frame scrubber (slider, play, step), sequence wipe, side by
  side, precomputed flicker and ghosting heatmaps, and a per-frame PSNR strip with each variant's
  worst frame circled (click to jump). Per-frame metrics come from `metrics.sequence` in the record
  (written by `Lab/temporal_demo.py` / `metrics.sequence_report`). Sequence frames are excluded from
  pair detection.
- **Regression history**: `Lab/history.jsonl` entries with their check result (regressions in red)
  and a sparkline of any probe or tracked metric over entries on the newest entry's hardware.
