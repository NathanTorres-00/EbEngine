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
