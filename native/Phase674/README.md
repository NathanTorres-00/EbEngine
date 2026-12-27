# 6.7.4 · Native reference pilot

[Study C evidence and pending gates](ACCEPTANCE.md) · [Separate Claude review](CLAUDE-REVIEW.md)

[Current R00–R29 stage review](STAGES.md) · [Local dashboard](Results/Review.html)

The original pilot below is preserved as a baseline.

[Measurements](Evidence/convergence.json) · [Camera snapshots and oracle](Evidence/oracle.json) · [Local comparison](Results/Reference.png) · [Material probes](Results/Transport.png)

This pilot runs independently of the production film. It tests a 36-triangle Cornell-style room in metres. The compact fixture uses the engine's 32-byte vertex stride with a separate meaning for the last 16 bytes (linear reflectance or emission). It cannot treat a River Valley vertex normal as a material. The full static valley snapshot remains an input to future adapter work.

## Measured on M1 Pro

| Probe | Result |
|---|---|
| 96² pinhole primary hits | 9,216 of 9,216 triangle IDs match a float64 CPU intersection. Maximum distance error 3.47 µm and barycentric error 7.01e-6 |
| 256 spp checkpoint | Restarted at 64 spp and matched every output byte |
| Two independent 4096 spp seeds | Linear RGB RMS difference 0.00755 |
| Metal 8 bounces vs Blender 5.2.3 LTS Cycles CPU | RMS 0.00631, 95th percentile absolute error 0.00936 at 4096 spp |
| BSDF only vs independent 4096 spp | RMS 0.01705. Same sample count, different time |
| Metal with MIS | 2.922 s GPU for 96² at 4096 spp, excluding setup and checkpoints |
| Cycles CPU | 12.42 s including the render call and saving the EXR. Different timing boundaries preclude a speed ratio |
| Negative tests | Denoising, history, cache, clamp, changed restart seed and incomplete checkpoint rejected |

The initial Cycles run retained Blender's default world nodes despite a black world color property. That produced a 0.02415 RMS difference. The corrected run clears the world nodes. Both output directories remain in Results. The validated diffuse reference uses a box pixel filter, black exterior, camera at (0,1,-3.2) looking along +Z, horizontal tangent 0.34, and a two-sided 0.62 m square emitter at height 1.99 m. Cycles mirrors Z and winding. Metal uses a 20 µm minimum ray distance. The viewer applies the same x/(1+x) and display power to both. The raw buffers stay scene-linear.

## Scope and reproducibility

R00–R06 are partial. The Metal kernel samples by mesh digest prefix, pixel, absolute sample and dimension. Camera jitter uses dimensions 0–1, 2–7 are reserved. Each bounce gets eight more dimensions for the emitter, BSDF and Fresnel. Strict runs have no cache reuse, history, denoiser or radiance clamp. One 64-byte pixel holds running RGB means and count, M2 and invalid count, direct light and primary-hit data. A maximum of 64 samples is accumulated per dispatch. The compact image is one tile. Checkpoints at powers of two carry immutable input hashes and a per-frame checksum. Strict runs reject nonfinite or negative output and inconsistent counts.

R07–R10 are demonstrations. Mirror, single-scattering isotropic GGX with Schlick conductor reflectance, and smooth absorbing glass are separate 256² probes. The glass uses a single inside flag, radiance scaling and total internal reflection. Diffuse vertices use area-light next-event estimation and power-weighted MIS. Delta and conductor events use BSDF sampling only. The CPU comparison covers diffuse transport only. No wet-granite parity, general nested media, sun/sky sampling, instanced/refit comparison, low-discrepancy ordering, animated camera adapter, path-space AOV suite or production ray budget is certified. R20 has an initial still, R21 awaits Claude, R29 remains open.

Use a clean results directory on an isolated checkout to reproduce. Run one job at a time. The first Metal trials predate the optional conductor code. Regression repeated the original 256 spp diffuse output byte-for-byte after adding it. Do not resume an old checkpoint using a new binary.

```sh
mkdir -p build Results Evidence
swiftc -O -module-cache-path build/modules main.swift -o build/ebtrace
python3 run.py Cornell --width 96 --samples 4096
python3 run.py Second --width 96 --samples 4096 --seed 482
python3 run.py Deep --width 96 --samples 4096 --seed 792 --depth 16
python3 run.py Random --width 96 --samples 4096 --seed 84 --bsdf
python3 run.py Direct --width 96 --samples 512 --depth 1
python3 run.py Restart --width 96 --samples 64
python3 run.py Restart --width 96 --samples 256 --resume 64
python3 run.py Regression --width 96 --samples 256
python3 test_strict.py
python3 run.py Beauty --width 256 --samples 512
python3 run.py Chrome --width 256 --samples 512 --kind mirror
python3 run.py Glass --width 256 --samples 1024 --kind glass --depth 16
python3 run.py Copper --width 256 --samples 1024 --kind metal
python3 ../Phase6731/Tools/guard.py .15 && /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -t 6 --python-exit-code 1 -P cycles.py
/Applications/Blender.app/Contents/Resources/*/python/bin/python3.13 validate.py
/Applications/Blender.app/Contents/Resources/*/python/bin/python3.13 oracle.py
python3 sheets.py
```

The oracle also reads Phase6731/Results/Capture. Screens and raw images are local. Source and small numerical summaries are portable.
