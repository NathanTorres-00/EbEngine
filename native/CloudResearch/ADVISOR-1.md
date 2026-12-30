# Advisor review 1 (start of work)

Reviewer: advisor subagent. Fable was requested but unavailable in this
environment, so this review ran on Opus. Read-only review of the repository.

## Changes adopted to the split

- Shaders/ split into Shaders/Perf/ and Shaders/Look/.
- MacValidation/run-validation.sh (perf owner) discovers
  `MacValidation/stages/<owner>/NN-*.sh`; each agent writes only its own stages.
- Lab delivers `Lab/metrics.py` (+ C++ header) and a result.json validator first;
  other agents import them rather than writing their own metrics.
- Perf owns a simd shim (`Geometry/shim/`) that compiles `native/Phase6731/Core`
  unmodified on clang 18 (capped at one hour; assets not in Git may block makeScene).
- Lead owns PROGRESS.md, EVIDENCE.md, README.md and the root package.json/lockfile.
  Workspace gets its own package.
- 4 cores are shared: pin benchmarks with taskset, report medians of >= 5 runs.

## Key facts from the evidence (historical)

- A4 film is GPU-bound: ~563 ms mean render x 1,440 frames ≈ 811 s of 834 s.
  Setup 7.6 s, finish 3.8 s. Delivery-pipeline overlap can recover ~23 s at most.
- Lupine (shot index 3) is 212 s of A4 (25.4%); 319 s in the original Study C export.
- Lupine frame ≈ 115 ms + 20.8 ms per sample (Film3-Lupine32/44.json).
- profile.json shares for lupine: indirect ~45%, geometry ~40%, water ~11%
  (instrumented ≈ 2.5x film time: use shares, not absolute times).
- round2.json projects tile-deferred foliage at ~9% (PilotSelect 776.6 s vs CurrentA 851.8 s);
  blocked by the tile outlier.
- Packed1/Bound1 still gains (30–36%) did not survive pilots. Do not chase them.

## Where the repo qualifies the brief

- 833.854 s is one run; the same build measured 925.92 s and 978.62 s (17% spread), with
  different GPU load and battery state.
- The 30.9% gain is against a single Study C run under different power; paired stills put
  Study C only 1.70% slower than Release E (Phase674/Evidence/paired.json). Code-attributable
  gain is unknown.
- SSIM/PSNR compare H.264 with H.264 (8-bit YUV420); the worst frame is SSIM 0.976104 at
  frame 479.
- The 22-level tile discrepancy is deterministic (pixel 613,1475 in Sunset). The tile path also
  raised peak error in 7 of 9 views and squared error 10–100x. Cause open.

## Integrity traps

- Never compare cloud CPU ms with Mac GPU ms.
- Nine-still "before" is a single stale 12.777 s run; still percentages are not speedups.
- The motion (steadiness) score rewards smearing; temporal reconstruction must be judged
  against a converged reference plus disocclusion tests.
- Film metrics use ffmpeg SSIM "All" on 8-bit YUV420 H.264 with PSNR from mean MSE
  (Speed/report.py:49-63); keep that convention separate from linear-light metrics.
- Delivery uses h264_videotoolbox at 130 Mb/s; libx264 timings on Linux mean nothing for it.
- Fewer lupine samples is a quality trade (a 0.568 dB loss was rejected); label it adaptive.

## Later correction (lead)

The lupine frame-time fit in Architecture/model.py is 129.4 ms + 20.67 ms per sample;
the 115 + 20.8 figure above was the advisor's rough reading.
