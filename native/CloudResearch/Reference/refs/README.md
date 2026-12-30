# Converged reference set (round two)

Evidence: [realism-reference-set-001](../../Evidence/realism-reference-set-001/result.json). Manifest:
[manifest.json](manifest.json) (fixtures, seeds, sample counts, criterion, measured values, SHA-256 of every chunk and
of the combined reference). Script: [make_refs.py](make_refs.py). Test: [test_refs.py](test_refs.py).

## Convergence criterion

Every reference is the mean of two **independent halves** A and B, each the mean of one or more chunks rendered with
fixed, listed seeds and equal sample counts. A reference is **converged** when the half-vs-half PSNR
(`Lab/metrics.compare_images`, space `linear`, full frame) is at least its manifest threshold. Because A and B are
independent with equal variance, the reference (A + B) / 2 has rms noise rmse(A, B) / 2, i.e. it is ~6.02 dB closer to
its infinite-sample limit than A is to B (`estimated_reference_psnr_db`). The threshold is set per fixture from what the
reference is used to judge (manifest `criterion.why`): its noise must stay small against the differences measured.

| reference | fixture | spp | chunks (A + B) | half vs half | threshold | est. reference PSNR | rms noise (relative) |
|---|---|---|---|---|---|---|---|
| lupine-petal | Valley.metal petal branch (full detail, no LOD fade) on the tilted pet... | 1024 | 1x512 + 1x512 | 58.39 dB | 50.0 dB | 64.41 dB | 0.0005 (0.12%) |
| bubble-closeup | Exact deterministic bubble tracer (Fresnel splitting, TIR, poolShade m... | 128 | 1x64 + 1x64 | 48.25 dB | 45.0 dB | 54.27 dB | 0.0011 (0.60%) |
| bubble-scene | Exact bubble tracer, five bubbles 3-14 mm, 512x288 | 128 | 1x64 + 1x64 | 55.63 dB | 45.0 dB | 61.65 dB | 0.0005 (0.33%) |
| falls | ebref volumetric aerated sheet (Simulation/waterfall/src/falls_ref.cpp... | 768 | 3x128 + 3x128 | 38.52 dB | 38.0 dB | 44.54 dB | 0.0203 (6.36%) |

All four meet their criterion (measured, cloud CPU). The fixtures are hypothesized physical models (bubble optics are
exact for the stated geometry and medium; the lupine is the engine's own full-detail material; the falls are the
aerated-sheet model), so "converged" means converged to the model, not to reality.

Determinism: every chunk is a deterministic function of (fixture, seed, sample count): one PCG32 stream per (seed,
pixel, sample) in ebref, identical for any thread count. `make_refs.py --verify-render <name>` re-renders the first
chunk of each half and compares bytes; all four references re-render identically (measured; for falls the chunks
seed 2027 and 99 were rendered before the density field moved into `falls_field.h` and re-render byte-identically
after it).

## Use

```sh
native/CloudResearch/Reference/build.sh                       # fixtures
python3 native/CloudResearch/Reference/refs/make_refs.py        # render missing chunks (falls: ~20-40 min on 2 cores)
python3 native/CloudResearch/Reference/refs/make_refs.py --check
python3 native/CloudResearch/Reference/refs/make_refs.py --verify-render bubble-closeup
```
Full PFMs are in `Experiments/realism/out/refs/<name>/` (ignored: falls ~0.4 MB per chunk, lupine 1 MB, bubble scene
1.8 MB); only the small previews (`<name>.png`, < 110 KB each, tone-mapped 1 - exp(-k x)) are committed.
Consumers: `Simulation/waterfall/sheet_study.py --r2` and `volume_study.py` read the falls halves.
