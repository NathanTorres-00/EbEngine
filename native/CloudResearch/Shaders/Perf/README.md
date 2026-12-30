# Shaders/Perf · perf candidates (COMPILE UNVERIFIED)

Nothing in this folder has been compiled with Xcode's Metal or Swift
toolchain. Nothing edits `native/`. Every candidate is applied to a *copy* of
an app bundle or of `Lab/*.swift` by a MacValidation stage.

| File | What | Validation stage |
|---|---|---|
| `variants.py` | Exact-anchor source transforms (repo practice of `Phase674/Speed/build.py`). Swift: `pattern` (EB_PATTERN=r2/halton; only `halton`, the multi-line Halton jitter + progressive lens, beats engine-44, and needs 40 spp once SSIM is required: Evidence/perf-sampling-lupine-002; `r2` alone does not), `safe_math` (EB_SAFE_MATH, EB_INVARIANT), `probe` (EB_PROBE_PIXEL=x,y). Metal: `invariant` (River.metal `[[position, invariant]]`), `split_frag` (timing-only constant fragment). `make` builds an isolated worker through `Speed/resident.py`. | perf/10 (compile), perf/40, 50, 55, 60 |
| `test_variants.py` | Linux check that every transform applies exactly once to the current sources and leaves them untouched. | perf/20 |
| `adaptive.metal` | Tile-adaptive sample allocation kernels: tile error from even/odd half sums, log2 histogram, levels, instanced stencil quads, per-pixel normalization. Self-contained; not wired. | perf/10 (standalone compile) |

## Tile-foliage outlier plan (ADVISOR-1, stage perf/50)

1. Build `StayCTileSafe` = Select tile variant + `safe_math` + `probe` +
   `invariant`.
2. Render the Sunset still (point 7) four ways: tile as is, fast math off,
   `preserveInvariance` + `[[invariant]]`, both. Compare each with SpeedBase
   (8-bit peak and squared error, like `Speed/sunset.json`).
3. With `EB_PROBE_PIXEL=613,1475` each run writes the colour of every spatial
   sample at that pixel; the direct path (StayCPattern) writes the same.
   Diffing the two shows which of the nine samples carries the 22-level jump
   and whether it is a sign flip (facing), a hash cell, or coverage.
4. Pass if any variant reaches peak ≤ 3. Then time that variant in film-mode
   clips; if safe math costs more than the tile path saves, try
   `[[invariant]]` alone, or per-function precise math on the two decisions in
   `ClaudeTileReview/decisions.patch`.

Known limits: the StayCA app's Metal sources differ from the repository's
current `native/Phase6731/Metal` (A4 hashes in `measurements.json` match only
Cliff, Study, Visibility, Water and Repairs/Material). Transforms are applied
to the app copy; an anchor missing there fails the stage loudly.

## Adaptive sampling glue (not written)

Renderer changes needed to use `adaptive.metal`: a second `sumOdd` target
for the base passes (alternate the resolve target by sample parity); after
the base passes, dispatch `tileError` → `tileHistogram`, read the 64 bins on
the CPU (or a one-thread kernel) to set thresholds for the budget, `tileLevels`,
then per level L draw `tileStencil` instanced quads into a stencil attachment
(replace with ref L); extra passes for samples beyond n0·2^(L−1) run with
stencil GREATER_EQUAL L on the geometry and resolve passes, blend weight 1;
`finish` reads `normalizeAdaptive`'s mean instead of the fixed 1/spp sum.
Per-frame allocation changes can flicker at tile edges: test with the motion
review before any timing.
