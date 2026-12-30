# Advisor review 2 (after round one)

Reviewer: advisor subagent on Opus (Fable unavailable). Read-only.

## Integrity corrections required

- Lupine: the winning variant is `uniform-prog` (Halton jitter + lens radius + lens angle
  + helper, Shaders/Perf/variants.py:46-90), not a one-expression change. The one-expression
  R2 decorrelation (`engine-r2`) at 32 spp loses to engine-44 on tone-mapped PSNR
  (36.97 vs 37.94) and max error (0.711 vs 0.660). "Every metric" is overstated (no SSIM for
  Halton-32). Supported projection ≈ 47.6 s (12 samples x 20.67 ms x 192 frames), one fixture,
  one frame, one crop, no flicker test.
- "≈245 s has no code explanation": relies on SwiftCA's nine-still gain vs the stale 12.777 s
  run; per-frame CPU gap fell 43.4 → 5.5 ms (a code change). Restate as "not explained by
  recorded still deltas; load/power likely but unverified". Better evidence: Release E GPU span
  533 ms vs Study C film 772 ms while paired stills differ by 1.7%.
- Waterfall sheet: candidate is farther from the reference on the 4–16 px band, the ≥16 px band
  and gradient anisotropy; RMSE gain is mostly top-band brightness; reference noise floor not
  reported; reference is a hypothesized model. "~70%" is ~63%.
- Bubble: candidate regresses on the close-up (core luminance 0.887 vs current 0.919, exact 1.0).
- Workspace estimate: slope set by one point (lupine); in-sample 0.8% check; unweighted;
  scene content ignored; per-frame costs wrongly scaled by pixels.
- Minor: perf-model-001 mixes labels; README label table incomplete; disocclusion river ≈51%.

## Gaps, ranked

1. Corrections above. 2. No motion/temporal results. 3. No strict reference configuration.
4. Lab lacks parameter sweep/optimizer and regression history. 5. Simulation (§6.5) and
delivery (§6.6) untouched. 6. Workspace render is simulated; no visual review.
7. Terrain, vegetation, cinematography realism untouched.

## Lead decision on visual review

Playwright's browser download host is deliberately disabled in this environment. The lead
does not try alternative browser downloads; pixel review is left to Mac stage
MacValidation/stages/lab/35-workspace-screenshots.sh.
