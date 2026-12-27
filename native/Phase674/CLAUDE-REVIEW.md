# Independent review • River Valley 6.7.4

The owner requested separate Claude review. No approval is recorded. Release E remains the production baseline. Study C here means FieldC from this round. It is distinct from Release C in the earlier stabilization work.

[Q508 evidence and film register](Q508.md) · [Current decisions and limitations](ACCEPTANCE.md)

## Start from the evidence

Run the following from native/Phase674 on the same M1 Pro. Read the fixtures before reviewing the implementation conclusions. Results and app bundles are local and excluded from Git.

```sh
python3 -B audit.py
```

The [manifest](Evidence/review-manifest.json) pins the candidate settings, executable, shader snapshots, code, videos, controlled tests and comparison reports. The audit checks the links, decodes review clips, rejects four altered configurations and recomputes file hashes. Use the pinned OpticsStudy binary and FieldC shader snapshots for the original film. ReferenceStudy was compiled later with additional primary-ray diagnostics in Renderer.swift, Transport.swift and main.swift. Rebuilding either app may change its executable hash. Do the read-only audit first. An audit pass verifies reproducibility of the evidence set. It cannot sign off the implementation.

1. Inspect [the study film](../Phase6731/Results/filmFieldC1/Results/15/River-Valley.mp4) and [the production master](../Phase6731/Results/filmE3/Results/15/River-Valley.mp4) at full size. Check the [matched clips](Results/Finalists.mp4) at normal speed and quarter speed. Use [the review page](Results/ReviewC.html) for camera numbers and direct native clip links. Evaluate perceived detail, edge shimmer, visible ribbons, repeated foliage, unstable scales and overlap at the waterline.
2. Cross-check the executable and each pinned shader in ../Phase6731/Results/FieldC/spec.json against the finished run in ../Phase6731/Results/filmFieldC1/Results/15/run.json. Independently inspect shot0.json through shot7.json, solver.json, delivery.json, verified.json, the packet sequence and all 1,440 presentation timestamps. Confirm the spatial budgets of 8, 8, 10, 44, 10, 10, 12 and 9. Confirm the 60-second duration, 3840 × 2160, 24 fps and Rec.709 tags. Verify every frame decodes, no neighbor repeats and no invalid linear samples are reported.
3. Check [cold study evidence](Evidence/filmC.json) against [the prior masters](Evidence/rechecked.json). Simulation, all shots, join and tagging count toward the 900-second budget. Decode checks follow delivery. Keep cross-session timing changes separate from isolated effect cost. One trial is insufficient to qualify a new production renderer. The user also requested a stretch goal under 600 seconds.
4. Audit study camera and geometry identity. Each LinearS{2,3,4,5,8}N{0,7617} directory holds a camera snapshot, primary.bin, hits.bin and linear path checkpoints. Primary records are eight little-endian floats per pixel, comprising one-based triangle ID, distance, two barycentric coordinates, material, tint, normal X and normal Y. Misses are all zero. Each hit corresponds to three consecutive vertices in hits.bin with stride 32 bytes. Reconstruct in float64. Test both seeds. Record all mismatched IDs and normals even where depth agrees.
5. Challenge the earlier [strict room](Evidence/convergence.json), [queue experiment](Evidence/wave.json), [five-seed adaptive study](Evidence/packed.json), [furnace](Evidence/probe.json) and [independent Cycles calibration](Results/Calibration.png). Confirm which trials use a simplified material, instrumented readback, cached inputs, different samples or different hardware state. A 320 × 180 reference is a transport proxy. It cannot establish identical appearance of the hybrid film.
6. Inspect [paired worst frames](Results/Worst.jpg), [the failure measurements](Evidence/worst.json) and the individual clip metadata. Report objectionable differences even where interpolation scores improved. A score can improve through loss of detail.

7. Compare [both entire films](Results/FullPair.mp4) to the [paired stills](Evidence/paired.json). Record the power source at the beginning and end of both tests. Avoid projecting the still results to film time.
8. Inspect [denoising](Results/Noise.png) and [tile losses](Results/Allocation.png). Challenge the reference noise and edge metric. Compare [initial](Evidence/Layers.json) and [corrected](Evidence/SlabValidation.json) slab tests including the CPU expectation changes. The eight fields are RGB extinction factors, path probability or Fresnel reflectance, outgoing vertical cosine, final radiance factor, interior radiance factor and ten times the stack depth plus state. The fixed stack is isolated from the film.
9. Recheck the [film register](Q508.md). The separate repaired speed film remains open. Compare editorial timing in [Evolution](Results/Evolution.mp4) and inspect changes at full size in the originals.

## Reproduction

Use existing outputs for a read-only check. Fresh renders require unique result names, a free GPU and at least 15 GiB left after the job. Never overwrite existing evidence. The render scripts use fixed study labels for the recorded sequence. For isolated repeats use new alphanumeric labels. Build scripts target the study app, so use a separate copy of the workspace if preserving its hash. No production integration, cleanup or publication is part of the review.

```sh
# Example fresh isolated still after the read-only audit
bash Valley/optics.sh ReviewerStill01 --features 4194240 --settle --botany --flux 2 --points 2,3,4,5,8
# Example independent proxy with a third seed
cd ../Phase6731
EB_APP=ReferenceStudy python3 -B Tools/experiment.py ReviewerRay01 --scan --settle --botany --features 4194240 --history 2 --repair --probe --watershed --path 5 --first 155 --width 320 --spp 512 --seed 10337
```

The capture scripts are [finalists](Valley/finalists.sh), [primary rays](Valley/references.sh), [film validation](film_check.py) and [calibration](Field/validate.sh). The original study delivery command from native/Phase6731 was `EB_APP=OpticsStudy caffeinate -i python3 -Bu Tools/film673.py filmFieldC1 FieldC`. That name is occupied. The original report scripts write evidence, so use a copy for any independent regeneration.

## Return format

Return a separate report keyed by the candidate SHA in the manifest. Include findings by milestone, exact commands, fixture identities, measured values, failed cases, worst frames, visual disagreements, and a decision for each proposed promotion. State whether each finding was independently reproduced. Leave uncertain claims open. Do not alter the supplied evidence or replace Release E.


### Additional fixtures

Use a fresh copy for regenerating files. Run `python3 -B lab_checks.py NewLayers` for a fresh GPU slab and lighting test. To check the corrected equations against the exact saved output, run `python3 -B lab_checks.py LayersB ReviewerEquations`. Both commands expect new report labels. The latter reads the same raw GPU bytes used for SlabValidation. The initial invalid-exit probability field had no physically defined result. The test now compares it with its initialized zero value. The interior nested radiance factor is (1/1.5)², including entry into water. The first comparison of LayersB used (1.333/1.5)².

For OIDN use Blender 5.2's bundled Python 3.13 with `denoise.py cpu` then `denoise.py metal`. Use empty output locations in the copy. Run paired.py only with the two frozen film apps present. It checks their shader and binary hashes before invoking them. The media pipeline uses allocation.py, showcase.py and gallery.py after film_check.py. Existing media are locally available for direct inspection.
