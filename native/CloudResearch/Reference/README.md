# ebref: portable CPU reference path tracer

`include/ebref.h` (header-only C++17, double precision, standard library + zlib) is the strict
reference renderer for the realism fixtures. Original code for EB Engine; estimators follow the
standard literature (PBRT 4th ed. ch. 14, Kutz et al. 2017; see Research/SURVEY.md).

| Feature | Notes |
|---|---|
| Shapes | sphere, axis-aligned box, parallelogram |
| Surfaces | Lambert (procedural albedo), smooth dielectric with exact unpolarised Fresnel and TIR, mirror, emitter (procedural emission), null boundary (medium switch only) |
| Media | homogeneous: analytic absorption, hero-channel free-flight with path-level spectral MIS; heterogeneous: weighted delta tracking and ratio tracking, optional majorant grid (DDA), spatially varying HG `g` |
| Lights | environment function, sun disc by next-event estimation through null boundaries and media (no sun caustics through specular chains) |
| Determinism | one PCG32 stream per (seed, pixel, sample); identical bytes for any thread count (tested) |
| Output | linear RGB, PFM read/write, PNG preview (`1 - exp(-x * exposure)` then sRGB, same for every before/after pair) |

Camera note: `ebref::Camera` uses `right = cross(forward, up)` (right-handed). The engine uses
`right = cross(up_world, forward)`; fixtures that must match the engine build their rays from the
engine's basis (see Simulation/waterfall/src/falls_common.h, Materials/bubble/src/bubble.cpp).

Tests (`tests/test_ebref.cpp`, ~2 s): Fresnel identities, diffuse/dielectric/bubble/homogeneous/
heterogeneous/majorant-grid furnaces (exact or statistical), Russian-roulette regression (no sample
above the furnace radiance), Beer-Lambert, ratio tracking against an analytic ramp (with and
without grid), sun NEE on a tilted plane, thread-count determinism, PFM round trip, PNG writer.

Two estimator bugs were found with the waterfall fixture and are covered by tests: Russian
roulette divided by a 0.95 survival cap even when throughput was 1 (unbiased but heavy-tailed:
fireflies of 3,400 in a conservative medium), and weighted delta tracking with a tight majorant
and chromatic absorption (null-collision weights grow geometrically; majorants now carry 10%
slack, Cycles uses 1.5x).

```sh
native/CloudResearch/Reference/build.sh test   # builds ebref tests and every realism fixture
native/CloudResearch/Reference/run-tests.sh     # same, discovered by Tests/run-all.sh
```
Binaries go to `Experiments/realism/out/bin` (ignored). Image metrics use the Lab agent's
`Lab/metrics.py` (no private helper was needed).

## Converged reference set (round two)

[refs/README.md](refs/README.md): lupine petal, two bubble views and the falls, each the mean of two independent
fixed-seed halves with a documented half-vs-half PSNR criterion, a manifest with hashes, and `refs/make_refs.py` to
regenerate (`--check`, `--verify-render`). Evidence: realism-reference-set-001.
