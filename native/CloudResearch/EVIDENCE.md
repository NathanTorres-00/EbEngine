# Evidence format

Each experiment writes `Evidence/<experiment-id>/result.json`. Large images
stay out of Git; keep committed images small (PNG under ~400 KB, preferably
downscaled previews) and write full-size outputs to an ignored `out/` folder.

```json
{
  "id": "sampling-adaptive-001",
  "title": "Adaptive sample allocation on synthetic foliage fixture",
  "owner": "perf | realism | lab",
  "date": "2026-12-30",
  "label": "measured | historical | estimated | projected | hypothesized | requires-apple-silicon",
  "summary": "One or two sentences.",
  "hardware": {"cpu": "...", "cores": 4, "os": "Linux", "gpu": null},
  "revision": "git sha of the source used",
  "command": "exact command to reproduce from the repo root",
  "metrics": {"wall_s": 1.23, "psnr_db": 48.1, "ssim": 0.998},
  "baseline": "id of the experiment this compares against, or null",
  "images": ["preview.png"],
  "notes": "caveats, worst case, what it does not show"
}
```

`label` applies to the whole result. Mixed results are split into separate
files. Worst-case values sit beside means.
