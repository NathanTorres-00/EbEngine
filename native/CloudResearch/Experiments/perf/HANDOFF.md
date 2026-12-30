# Perf agent handoff · 2026-12-30

Scope: CLOUD_AGENT_PROMPT.md §3, 5, 6, 9, 10, 13, 14 (architecture and
performance audit, optimization prototypes, Mac validation package).
No git state was changed. Nothing outside native/CloudResearch was edited.

## What was done

| Deliverable | Files | Evidence | Label |
|---|---|---|---|
| Architecture audit (Mermaid diagrams, subsystem review, tried/failed table) | `Architecture/AUDIT.md` | — | source review |
| Performance model + test | `Architecture/model.py`, `test_model.py`, `PERFORMANCE-MODEL.md` | `perf-model-001` | historical-derived / estimated |
| Ranked roadmap, path to 600 s and 300 s | `Architecture/ROADMAP.md` | — | projected |
| simd shim: Core/Scene.cpp compiles unmodified on clang 18 | `Geometry/shim/simd/simd.h`, `build.sh`, `geomstats.cpp`, `test_geometry.py` | `perf-geometry-stats-001` | measured |
| BVH refit vs rebuild on real foliage | `Geometry/bvh_refit.cpp`, `test_bvh.py` | `perf-bvh-refit-001` | measured (CPU) |
| Lupine sample-allocation fixture | `Sampling/lupine_fixture.cpp`, `build.sh`, `test_fixture.py` | `perf-sampling-lupine-001` | measured (CPU fixture) |
| Disocclusion-aware indirect budget model | `Reconstruction/disocclusion.cpp`, `build.sh`, `test_disocclusion.py` | `perf-disocclusion-001` | measured (CPU fixture) |
| Metal/Swift candidates (compile unverified) | `Shaders/Perf/variants.py`, `test_variants.py`, `adaptive.metal`, `README.md` | — | hypothesized |
| Mac validation package | `MacValidation/run-validation.sh`, `README.md`, `stages/perf/10..80`, `stages/perf/lib/perfstage.py` | dry run on Linux | requires-apple-silicon |

## Key findings

1. **Measured (cloud):** with `-mfma -ffp-contract=on` the shim reproduces the
   Mac triangle counts exactly (9,511,188 Release E, 9,669,620 Study C);
   without FMA 489 triangles differ. Study C: 928 MB non-indexed vertex
   buffer; 2.1–6.9 M triangles per pass; lupine re-rasterizes 4.6 M triangles
   44× per frame (≈ 204 M/frame).
2. **Estimated:** per-sample work ≈ 682 s of the 803 s GPU span; per-frame GPU
   ≈ 121 s; everything non-GPU ≈ 31 s.
3. **Estimated, explains history:** the nine-still harness runs 8 cold indirect
   rounds per still; the film runs 1. Packed1/Bound1 still gains were mostly
   cold-start artefacts, which is why pilots showed nothing.
4. **Historical-derived:** A4 (833.9 s) ≈ Release E (835.0–843.7 s). The 30.9%
   is against one Study C run; ≈ 55 s is CPU–GPU overlap, ≤ 64 s
   code-attributable GPU work, ≥ 245 s unexplained (load/power).
5. **Measured (CPU fixture):** the engine's thin-lens pattern couples jitter to
   lens position and plateaus; a decorrelated Halton pattern at 32 spp beats
   engine-44 on every metric. **Projected** lupine saving 48–68 s with a
   one-expression change (ROADMAP #1).
6. **Measured (CPU fixture):** 47–88% of 3×-ray "fresh" indirect cells are not
   disoccluded; a 3×3 test halves false-fresh but raises missed disocclusions.
7. **Measured (CPU):** foliage BVH refit is ~3% of a rebuild with no
   degradation under the engine's wind (identical hits on 200 k rays).
8. **Not promising:** half-resolution defocus layer (no gain in fixture);
   tile-adaptive allocation only pays if vertex work is < ~40% of a pass.

## What failed or is incomplete

- No Metal or Swift code was compiled. `variants.py` transforms are only
  checked to apply to the current sources; `adaptive.metal` is not wired.
- The StayCA app's River/Transport/Valley/Material shaders are not in the
  repository (hashes differ); transforms target the app copy and fail loudly
  on a missing anchor.
- Perf stages 10, 40–80 have only been dry-run. Stage scripts call
  `Speed/resident.py` and local `build/` products that exist only on the Mac.
- Profile shares for Canopy, Forest, Flight and Sunset are low confidence.
- The fixture scene is procedural; only rankings and the plateau transfer.
- Lab/metrics.py (Lab agent) is used for SSIM and Mac-side linear metrics; the
  fixture's own C++ error metrics are linear RMSE / tonemapped PSNR / max /
  p99.9 and are documented in its result.json (no private metric module).

## Commands

```sh
python3 native/CloudResearch/Architecture/model.py && python3 native/CloudResearch/Architecture/test_model.py
python3 native/CloudResearch/Geometry/test_geometry.py        # builds the shim, ~20 s
python3 native/CloudResearch/Geometry/test_bvh.py
python3 native/CloudResearch/Reconstruction/test_disocclusion.py
python3 native/CloudResearch/Sampling/test_fixture.py         # ~1 min
python3 native/CloudResearch/Shaders/Perf/test_variants.py
bash native/CloudResearch/MacValidation/run-validation.sh --dry-run --max-level 8
bash native/CloudResearch/MacValidation/run-validation.sh --max-level 3 --only 'perf/*'   # runs on Linux
# full fixture (≈ 8 min, 2 cores):
bash native/CloudResearch/Sampling/build.sh && taskset -c 2,3 native/CloudResearch/Sampling/out/lupine_fixture --out native/CloudResearch/Sampling/out/full --ref-spp 4096 --threads 2
```

## Next steps (in order)

1. On the Mac: `run-validation.sh` levels 1–5. First real compile of the
   candidates (perf/10), then perf/40 (default pattern bit-identical),
   perf/55 (pattern quality at 4K), perf/50 (tile outlier).
2. If perf/55 confirms ≤ 32 spp, run perf/70 A-B-B-A on the lupine shot, then
   a film A-B-B-A (perf/80) for the combined ROADMAP #1–#4.
3. Run perf/60 to get the per-sample vertex/fragment/resolve split; it decides
   whether #6–#8 are worth building.
4. Extend the pattern study to the Forest shot (aperture 9 mm, focus 11 m,
   10 spp) in the CPU fixture before touching its budget.

## Notes for the lead

- Ignore files added: `.gitignore` (`out/`, `__pycache__/`) in Geometry,
  Sampling, Reconstruction, Architecture, Shaders/Perf, MacValidation/stages/perf.
  `MacValidation/results/` (written by run-validation.sh) is not ignored yet;
  please add it (MacValidation/.gitignore is outside my listed files).
- Running the full dry run executed the lab and realism stages too; the lab
  stage wrote `MacValidation/out/lab-run-all.json` (outside its stage folder).
- Evidence previews total ~0.37 MB (perf-sampling-lupine-001 PNGs).

---

# Round two · 2026-12-30

Same rules: no git state changed; nothing outside native/CloudResearch edited;
only perf-owned folders written. Round-one statements corrected here supersede
the round-one sections above (kept for the record).

## Corrections (ADVISOR-2)

| Claim in round one | Corrected statement | Where |
|---|---|---|
| "One-expression change; Halton 32 beats engine-44 on every metric; 48–68 s" | The winning variant is the multi-line `prog` pattern (Halton jitter + progressive lens + helper; `EB_PATTERN=halton`). The one-expression `engine-r2` loses at 32 (PSNR 36.97 vs 37.94, max 0.711 vs 0.660) and needs 64 spp in v2. v1 had no SSIM for Halton-32; v2 shows prog-32 **loses SSIM in all 3 seeds**. prog first beats engine-44 on all five metrics in all seeds at **40 spp** → supported projection **15.9 s** (projected), was 47.6 s from one fixture/frame/crop. | AUDIT §1.6, ROADMAP #1, PERFORMANCE-MODEL §5, model.py, perf-sampling-lupine-001 `corrections` |
| "≥ 245 s unexplained (load/power)" | ≈ 245 s is not explained by recorded still deltas; load/power likely but unverified. Better evidence: Release E film GPU span 533–539 ms vs Study C 772 ms (−31%) while paired stills differ by 1.7–1.8%; the CPU gap 43.4 → 5.5 ms is a code change. | AUDIT §1.4, PERFORMANCE-MODEL §4, perf-model-historical/estimated-001 |
| perf-model-001 mixed labels | Split into perf-model-historical-001, perf-model-estimated-001, perf-model-projected-001 (written by model.py); perf-model-001 keeps model.json and a `superseded_by` field | Evidence/ |
| Disocclusion 47–88% | 51–88% (river-like 51%, forest-like 58%, lupine-like 88%) | AUDIT §1.7, PERFORMANCE-MODEL, model.py basis, perf-disocclusion-001 `corrections` |
| Roadmap order | Re-ranked: #1 lupine pattern (0/15.9/15.9), #2 pipelining, #3 fixed overhead (DES 0/7.6/11.3), #4 tile shading, #5 fresh-cell budget …; new #10 temporal reuse; water OPT1 listed as hygiene. Low-risk items + tile path now reach ≈ 703 s mid, not 656 s. | ROADMAP §1–3 |

## New work

| Item | Files | Evidence | Label |
|---|---|---|---|
| Lupine v2: 3 seeds, SSIM everywhere, isolated jitter/lens variants, extra spp 26/36/40 | `Sampling/lupine_v2.cpp`, `run_v2.sh`, `run_v2_extra.sh`, `analyze_v2.py`, `test_v2.py`; `lupine_fixture.cpp` constants made mutable (defaults and v1 results unchanged) | `perf-sampling-lupine-002` | measured (CPU fixture) |
| Forest lens (9 mm, focus 11 m, lens 2.18, 10 spp) on the fixture field, near layer removed | same | `perf-sampling-forest-001` | measured (CPU fixture) |
| 24-frame moving camera (lupine shot frames 84–107 motion + focus pull), 512-spp per-frame references, flicker and worst frame | same | `perf-sampling-lupine-seq-001` | measured (CPU fixture) |
| Water solver: unmodified water.cpp on Linux, hash check vs Mac, bit-exact optimizations | `Benchmarks/water/build.sh`, `water_opt.cpp`, `bench.py`, `test_water.py`, `libm_cr.c` | `perf-water-solver-001` | measured (Linux CPU) |
| Delivery pipeline discrete-event model | `Architecture/delivery_model.py`, `test_delivery_model.py` | `perf-delivery-model-001` | estimated |
| Temporal reconstruction prototype | `Reconstruction/temporal.py`, `test_temporal.py` | `perf-temporal-reprojection-001` | measured (CPU fixture) |
| Strict reference mode | `MacValidation/stages/perf/strict/a4-reference.json`, `lib/strict.py`, `lib/test_strict.py`, `15-perf-strict-gate.sh`; perfstage abba film rows carry the label; README §5 | — (selftest) | historical spec |

## Key results

1. **Lupine pattern (measured, fixture, 3 seeds):** engine-44 PSNR_tm 35.84 dB / SSIM 0.9445;
   prog-32 36.16 / 0.9400 (loses SSIM in every seed); prog-36 wins SSIM in 1 of 3; prog-40
   37.25 / 0.9507 wins all five metrics in all seeds; prog-44 wins everything at equal cost.
   Halton jitter alone or progressive lens alone needs 64. In motion: prog-32 worse than
   engine-44 (SSIM 0.9369 vs 0.9402, flicker 0.0305 vs 0.0274); prog-40 better on SSIM
   (0.9499), worst frame (0.9422 vs 0.9339), PSNR, RMSE and flicker (0.0263); reference-halves
   flicker floor 0.0138.
2. **Forest lens (measured, fixture):** no pattern beats engine-10 everywhere at 10 spp; prog-10
   improves SSIM (0.9007 vs 0.8692) and RMSE but raises max/p99.9 in 2 of 3 seeds, and never
   matches engine-10's max error up to 16 spp → gate `EB_PATTERN` to the lupine shot.
3. **Water (measured, Linux):** the unmodified solver does **not** reproduce the Mac A4 flow hash
   (e191b5b2… vs 49b1d198…; inputs match). On the older Phase6 solver, whose Mac solver.json is
   committed, the FMA build matches the FLIP sections, initial volume, inflow and CFL exactly and
   diverges at the 8th–9th digit of outflow/final/peak; a correctly-rounded libm probe moved
   further away. OPT1 (row-only slope term hoisted) is bit-exact: 8.35 → 5.58 s median (−33%,
   5 interleaved runs, taskset). OPT2 (2 threads, spin barrier) bit-exact but not faster on the
   shared host. Mac bound: ≤ 7.63 s (historical setup), 0 on a cache hit or once setup overlaps.
4. **Delivery DES (estimated):** serial reproduces A4 (−0.03 s); frame pipelining 7.5 s; + setup
   beside shot 0's 10.6 s cold start 15.2 s; everything overlapped ≤ 18.8 s (2.3%).
5. **Temporal reuse (measured, fixture):** reprojection without a clamp loses 6–8 dB PSNR while
   SSIM rises (smearing — why steadiness is never the judge). With variance clipping engine-44
   goes SSIM 0.9402 → 0.9615, PSNR 33.39 → 34.22 dB, ghost RMSE 0.0259 → 0.0236. engine-40 +
   clip ≈ engine-44 alone (PSNR 33.31, ghost 0.0266): no supported spp cut. prog-16rot + clip
   PSNR 31.46: not enough.
6. **Strict gate:** A4's record (with the spec env) passes; Study C's fails on eblab, River,
   Valley and job.py hashes. Spec settings are `unverified` (A4 record has no env).

## Failed / limits

- Cross-platform water determinism: failed (reported, not hidden); cause not isolated (time-boxed
  after the libm probe).
- OPT2 threading: no gain here; not tuned.
- All fixture results are a procedural scene with deterministic shading; the forest run reuses the
  lupine field. Center-ray reprojection is approximate under defocus; disocclusion masks are ideal.
- v2 outputs (~1.1 GB PFMs) stay in ignored `Sampling/out/v2` so analysis and temporal.py can be
  rerun without the ~40 min of rendering; water outputs were deleted.

## Commands

```sh
bash native/CloudResearch/Sampling/run_v2.sh && bash native/CloudResearch/Sampling/run_v2_extra.sh   # ~40 min, 2 threads
# sequence prog/engine at 40 spp against the existing references:
native/CloudResearch/Sampling/out/lupine_v2 sequence --reuse-ref --first 84 --frames 24 --variants prog:40,engine:40 \
  --out native/CloudResearch/Sampling/out/v2/sequence --threads 2 | grep '"result"' > native/CloudResearch/Sampling/out/v2/sequence/results-extra.jsonl
python3 native/CloudResearch/Sampling/analyze_v2.py
python3 native/CloudResearch/Reconstruction/temporal.py
python3 native/CloudResearch/Benchmarks/water/bench.py --runs 5                # ~2 min, needs 5 GiB free
python3 native/CloudResearch/Architecture/delivery_model.py
python3 native/CloudResearch/Architecture/model.py && python3 native/CloudResearch/Architecture/test_model.py
python3 native/CloudResearch/MacValidation/stages/perf/lib/strict.py selftest
bash native/CloudResearch/Tests/run-all.sh --quick --filter Sampling           # ~1.5 min (v1 + v2 tests)
```

## Next steps

1. Mac: rebuild the strict spec with `--settings-from Results/FieldC/spec.json`, then perf/15 on A4's
   run.json; perf/55 (now 36/40 spp, SSIM, forest held at 10); perf/70 with EB_PATTERN=halton at 40.
2. Gate the pattern per shot (lupine only) before any film A-B-B-A.
3. Water: if the Mac rebuild of water_opt.cpp hashes identical to its own unmodified build, it is a
   free 33% on cache misses; otherwise drop it. Do not expect Linux flow files to be reusable.
4. Temporal reuse: try it on a Mac film-mode clip only after motion vectors for defocused pixels
   exist; judge with converged references and the disocclusion masks.

## Notes for the lead

- README's label table lacks `historical-derived` (used in model.json); evidence records use only
  the six README labels.
- `MacValidation/results/` is still not ignored; I deleted the one folder my stage run created.
- `Sampling/lupine_fixture.cpp` constants are now mutable (no numeric change); Lab's sweeps that call
  the fixture are unaffected.
- The Sampling quick suite takes ~1.5 min on the loaded host; mark it `.slow` if that is too long.
