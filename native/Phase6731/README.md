# Phase 6.7.3.1 · Stabilized River Valley

[Follow-up review of the lupine and projection changes](../Phase674/STAGES.md) · [Local comparisons](../Phase674/Results/Review.html)

Same scene, camera and edit as 6.7.3, with the physical and motion faults repaired. Codex built S05, S06, S07 and S09. Claude built S02 and S04, reviewed Codex's changes, then tuned and qualified the build.

## Cold films on M1 Pro

3840 × 2160, 24 fps, 1,440 frames. Every run simulates its own water and reuses nothing.

| Film | Delivery | Under 900 s by |
|---|---:|---:|
| filmE1 | 837.4 s | 62.6 s |
| filmE2 | 835.0 s | 65.0 s |
| filmE3 | 843.7 s | 56.3 s |

All 1,440 frames of each film decode, no two neighbours are identical, no invalid light values were found, there was no thermal warning, and Metal memory peaked at 3.17 GB. filmE3 missed the 840 s internal target by 3.7 s. 6.7.3 took 659 to 664 s. About 90 s of the difference is the lupine going from 22 to 44 samples. The rest is the repairs, plus macOS indexing that was running at the time.

The S11 to S15 speed target of under 600 s remains open. The later lower-sample pilot lost motion stability.

## What changed

- **Material energy (S04):** surfaces no longer return more light than they receive.
- **Light history (S05):** traced light from the last frame is dropped when the surface under a pixel changes, and fresh pixels get three times the rays.
- **Surfaces (S06):** stones on steep banks are projected from the side, scanned normals keep their direction, and wetness follows the moving water line.
- **Underwater surface (S07):** the surface seen from below now uses the same moving water as the view from above.
- **Highlights (S09):** three brightness limits are gone and the sunset tint moved to the display step. Every film frame is checked for invalid values.
- **Lupine:** 44 samples, which removes most of the grain in the blurred background.

## Is the motion flicker real?

6.7.3 scored lower than 6.7.2 for steadiness in shots 1 to 5. Two tests explain it.

**Four times the samples** (`Tools/converge.sh`) changes shots 1, 2, 3 and 5 by 0.13 dB at most, so sampling noise is not the cause there. The lupine gained 1.5 dB, so its grain was real.

**Light recomputed from scratch every frame** (`Tools/history.py`), with unrelated random numbers, gives the error of each rule:

| Shot | Lasting error, 6.7.3 | Now | Steadiness, 6.7.3 rule | Now |
|---|---:|---:|---:|---:|
| Forest | 0.788 | 0.522 | 34.27 dB | 33.60 dB |
| Lupine | 0.806 | 0.624 | 40.31 dB | 39.58 dB |
| River | 0.448 | 0.389 | 29.78 dB | 29.71 dB |

The new rule is more accurate and still scores as less steady. The old rule smeared old light over moving leaves, and the score rewards smearing. Do not use the steadiness score alone to accept or reject a change. Frame to frame flicker of the error is within about 2% between the two.

Steadiness of the finished films, 6.7.3 then 6.7.3.1: 42.75→42.81, 40.59→40.34, 34.41→33.61, 40.54→40.54, 29.94→29.72, 30.35→30.54, 36.73→36.63, 42.57→42.32 dB.

## Review findings

- The side projection held three copies of the stone pattern in the shader and slowed every ground pixel by 9%. It now uses one copy and skips slopes under about 25 degrees. River stills went from 979 to 823 ms and trout from 772 to 516 ms, with no visible change (56 dB).
- Fresh-pixel rays cost 17% in the forest shot. This is the best place to look for speed next.
- Stricter rejection without the extra rays was worse than 6.7.3 on fresh river pixels. The two belong together.

## Open

- S11 to S16 speed work, and S08 as a full sweep. S10 has a snapshot writer but no agreed contract.
- Codex reviewed the lupine change and projection rewrite in the linked stage review. S17 speed qualification remains open.
- Bubbles are visibly six-sided, and the waterfall crest is still a hard, spiky edge. Both predate this phase.
- filmC1 is an interrupted run, kept but not used.

## Reproduce

The accepted settings and shader hashes are in `Evidence/release.json`. Shader feature 131008, light history 2, repaired `Repairs/Material.metal`.

```sh
EB_APP=Release Tools/compile.sh
EB_APP=Release python3 Tools/experiment.py ReleaseE --features 131008 --history 2 --repair --counts 8,8,10,44,10,10,12,9
bash Tools/series.sh filmE1
python3 Tools/qualification.py filmE1 filmE2 filmE3
python3 Tools/review.py
```

Names cannot be reused, so pick new ones for a new run. `history.py` needs NumPy. Its `Indep` clips use line 220 of `Transport.metal` with 13u changed to 7919u. `Evidence/cost.json` keeps the timings of clips that were removed to make room. Each film keeps shot 4 only, because the finished film holds the same data as the other shots.

Local review: `Results/Review.html`. Side by side: `Results/FilmPair.mp4`.
