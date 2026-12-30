# Performance model · where the 833.854 s goes

Script: [`model.py`](model.py) (test: [`test_model.py`](test_model.py)).
Output: [`Evidence/perf-model-001/model.json`](../Evidence/perf-model-001/model.json).
Evidence records, one per label (round two, ADVISOR-2): `perf-model-historical-001`
(records and arithmetic on them), `perf-model-estimated-001` (model splits and the
attribution residual), `perf-model-projected-001` (candidate savings, targets).
`perf-model-001/result.json` mixed labels and is kept only as the round-one record.

```sh
python3 native/CloudResearch/Architecture/model.py        # writes model.json, prints tables
python3 native/CloudResearch/Architecture/test_model.py   # invariants, deterministic
```

Inputs are only committed M1 Pro records: `Phase674/Speed/measurements.json`
(A1, A3, A4, stills, pilots), `round2.json`, `Phase6731/Evidence/profile.json`,
`Film3-Lupine32/32B/44.json`, `master-filmE1..3.json`, `Phase674/Evidence/filmC.json`
and `paired.json`, plus the cloud geometry counts in
`Evidence/perf-geometry-stats-001`. Labels: **historical** = the record,
**historical-derived** = arithmetic on it, **estimated** = model output,
**projected** = forecast of M1 Pro time, **hypothesized** = untested idea.

## 1. Delivery decomposition (historical / historical-derived)

| Component | Seconds | Share |
|---|---:|---:|
| Setup (water solve or verified clone, hashing) | 7.63 | 0.9% |
| Shots (sum of eight) | 822.35 | 98.6% |
| · frame loop, 1,440 × 563.06 ms | 810.80 | 97.2% |
| · · GPU span, 1,440 × 557.59 ms | 802.93 | 96.3% |
| · · CPU–GPU gap per frame (5.47 ms) | 7.87 | 0.9% |
| · shot transitions (first-frame AS build, encoder start/stop) | 11.55 | 1.4% |
| Finish (concat join + colour tags) | 3.84 | 0.5% |
| Unaccounted | 0.03 | 0.0% |
| **Total A4** | **833.854** | |

The GPU is busy 96% of the delivery. Everything that is not GPU work adds up
to ≈ 31 s (3.7%), so pipeline and I/O work alone can never approach the
10-minute target (which needs 233.9 s, 28.0%).

## 2. Per shot (A4, historical) with the per-sample split (estimated)

| Shot | spp | s | share | wall ms/frame | GPU ms/frame | per-sample ms | base ms | per-sample s | per-sample share (f = 0.1–0.5) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| Valley | 8 | 96.7 | 11.6% | 503.5 | 442.8 | 49.6 | 45.9 | 76.2 | 0.88–0.91 profiled |
| Canopy | 8 | 100.9 | 12.1% | 525.4 | 519.4 | 54.8 | 81.0 | 84.2 | 0.82–0.86 generic |
| Forest | 10 | 109.9 | 13.2% | 572.5 | 565.9 | 47.8 | 88.3 | 91.7 | 0.82–0.86 generic |
| **Lupine** | **44** | **212.0** | **25.4%** | 1104.4 | 1098.9 | 21.9 | 136.9 | **184.7** | 0.875 film-mode fit |
| River | 10 | 98.8 | 11.9% | 514.7 | 508.6 | 38.7 | 121.6 | 74.3 | 0.73–0.79 profiled |
| Dive | 10 | 92.7 | 11.1% | 482.7 | 476.3 | 40.9 | 66.9 | 78.6 | 0.84–0.88 profiled |
| Flight | 12 | 57.6 | 6.9% | 342.6 | 336.0 | 23.6 | 52.4 | 47.6 | 0.82–0.86 generic |
| Sunset | 9 | 53.8 | 6.5% | 448.2 | 441.7 | 41.4 | 68.9 | 44.7 | 0.82–0.86 generic |
| **Total** | | 822.4 | | | | | | **682.1** | |

Valley's wall-minus-GPU (60.7 ms/frame, 11.7 s) holds most of the shot
transition time: the first frame of the film builds the acceleration
structure and the irradiance probes (A4 maximum frame 2,271 ms).

**Per-sample work ≈ 682 s, per-frame GPU work ≈ 121 s** (estimated). The
per-sample work is the geometry pass (rasterize + `valleySurface`) plus the
full-screen `resolve`, repeated spp times. Any plan for large savings must
reduce *per-sample* cost or *the number of full passes*.

### 2.1 Lupine per-sample cost (historical-derived)

Four 24-frame film-mode clips of lupine frames 660–683 (steady-state indirect):

| Clip | spp | mean GPU ms | residual vs fit |
|---|---:|---:|---:|
| Film3 | 22 | 571.66 | −12.5 |
| Lupine32 | 32 | 793.22 | +2.4 |
| Lupine32B | 32 | 811.17 | +20.4 |
| Lupine44 | 44 | 1028.41 | −10.4 |

Least squares: **frame ≈ 129.4 ms + 20.67 ms × spp** (two-point 22→44:
20.76 ms/sample). The two 32-spp repeats differ by 2.3%, which bounds the fit's
precision. In A4 the lupine frame was 1,098.9 ms, 5.8% above the clip fit at 44.

### 2.2 Profile shares and the cold-indirect correction (estimated)

`profile.json` comes from the nine-still harness, where every still starts a
new light history: `Transport.indirect()` runs **8 rounds** of 4 rays per cell.
The film steady state runs 1 round, with 3× rays only for cells whose
reprojection fails (fresh fraction f). Corrected indirect = raw × (1 + 2f) / 8.

| Point | spp | raw per-sample share | corrected (f = 0.1 / 0.3 / 0.5) | raw indirect | corrected indirect (f = 0.3) |
|---|---:|---:|---|---:|---:|
| Valley | 8 | 0.74 | 0.91 / 0.90 / 0.89 | 0.21 | 0.05 |
| Lupine | 22 | 0.54 | 0.87 / 0.84 / 0.81 | 0.44 | 0.14 |
| River | 10 | 0.49 | 0.79 / 0.76 / 0.74 | 0.45 | 0.14 |
| Dive | 10 | 0.54 | 0.82 / 0.80 / 0.77 | 0.40 | 0.12 |
| Trout | 10 | 0.71 | 0.94 / 0.92 / 0.91 | 0.29 | 0.08 |

(rep 1, warm.) Check: the lupine film-mode fit gives a per-sample share of
0.78 at 22 spp; raw profile says 0.54, corrected says 0.84. The correction
moves the estimate most of the way to the film measurement; the remaining
gap is consistent with per-command-buffer overhead in trace mode inflating
the many short per-sample passes. Film-mode indirect is therefore ≈ 85 s,
of which ≈ 32 s is the fresh-cell 3× rays (estimated, f = 0.3).

### 2.3 Geometry processed per frame (measured counts, cloud)

| Shot | triangles per sample (frustum, static + living) | per frame (× spp) | projected depth complexity | sub-pixel share |
|---|---:|---:|---:|---:|
| Valley | 6.99 M | 55.9 M | 11.8 | 42% |
| Canopy | 5.64 M | 45.1 M | 15.4 | 29% |
| Forest | 4.06 M | 40.6 M | 18.1 | 18% |
| Lupine | 4.63 M | **203.9 M** | 24.6 | 22% |
| River | 3.18 M | 31.8 M | 18.0 | 18% |
| Dive | 4.13 M | 41.3 M | 26.4 | 22% |
| Flight | 2.11 M | 25.3 M | 10.2 | 17% |
| Sunset | 5.66 M | 51.0 M | 12.5 | 35% |

Mid-shot cameras; upper bounds (frustum only, no occlusion; cluster culling
submits slightly more). Over the film ≈ 9.1 × 10¹⁰ triangles are rasterized,
43% of them in lupine.

## 3. Repeatability (historical) — the largest evidence gap

| Measurement | Values | Range |
|---|---|---:|
| StayCA full films A4/A3/A1 | 833.9 / 925.9 / 978.6 s | **17.4%** |
| StayCA per shot across A1/A3/A4 | Valley 28%, Canopy 37%, Forest 25%, Lupine 19%, River 27%, Dive 26%, Flight 7%, Sunset 6% | 6–37% |
| Release E masters filmE1/E2/E3 | 837.4 / 835.0 / 843.7 s | **1.0%** |
| Release E per shot | 0.4–2.6% | |
| Pilot controls CurrentA / CurrentB (same app, 6 frames/shot) | 851.8 / 855.4 s projected | 0.4% |
| StayPilotA / StayPilotC (48 frames) | 51.19 / 54.69 s | 6.8% |
| Lupine32 / Lupine32B GPU | 793.2 / 811.2 ms | 2.3% |
| Paired stills E C C E (AC power) | E 15.94, 15.56 s; C 16.08, 15.97 s | C − E = +1.8% |

Initial GPU utilization sampled before each StayCA film: A4 99,0,0,0,7%;
A3 ~20%; A1 ~70–93% (all on battery). The slowest run had the busiest GPU.
The early shots (0–5) carry the spread; the last two shots agree to 6–7%,
consistent with background load fading during the run.

**Consequences.** A single film cannot resolve a change below ~±9%. Release E's
1.0% shows the Mac *can* be stable when conditions are controlled. Every
speed claim from this work therefore needs the A-B-B-A harness
(MacValidation/README.md §4), with power and GPU-load gates.

## 4. Study C 1,206.73 s → A4 833.85 s (attribution)

| Part | Seconds | Label |
|---|---:|---|
| Total saved | 372.9 | historical |
| CPU–GPU overlap (43.4 → 5.5 ms gap per frame; resident worker, prepared animation) | 54.7 | historical-derived |
| GPU span reduction (771.9 → 557.6 ms per frame) | 308.6 | historical-derived |
| · of which code changes on record can explain at most (SwiftCA −5.8% on stills) | ≤ 64.1 | estimated |
| · not explained by recorded still deltas; load/power likely but unverified | ≈ 244.5 | estimated (residual) |
| Setup, finish, transitions | 9.7 | historical-derived |

The ≈ 244.5 s line is a residual, not a cause: its "code" bound uses SwiftCA's
nine-still gain against the single stale 12.777 s "before" run, and stills
over-weight indirect light. The better evidence that the Study C film ran
under worse conditions is a pair of historical records: **Release E's film
GPU span is 533.2–538.7 ms/frame (filmE1–E3) against Study C's 771.9 ms/frame
(−31%), while paired alternating stills (E C C E, AC power,
`Phase674/Evidence/paired.json`) put Study C only ≈ 1.7–1.8% slower than Release E (1.8% on run seconds).**
A 31% film gap beside a < 2% controlled-still gap points at the Study C run's
conditions (it started on battery at 30%), but nothing on record verifies it.
The CPU-gap reduction (43.4 → 5.5 ms per frame) is a code change.

Release E, with less content, measured 835.0–843.7 s and a 27.6 ms per-frame
CPU gap; its GPU span (533.2 ms) is 4.4% below A4's. A defensible statement
is: *StayCA renders Study C content in the same delivery time as Release E,
by recovering CPU–GPU overlap; the code-attributable gain over Study C is
roughly 55–120 s (5–10% of Study C), not 373 s.*

## 5. Candidate savings (vs A4; see ROADMAP.md for ranking)

Current `model.json` values (with the CPU fixtures' inputs; round two: lupine
from perf-sampling-lupine-002, fixed overhead from perf-delivery-model-001):

| Id | Low | Mid | High | Label | Basis |
|---|---:|---:|---:|---|---|
| pipeline-frames | 3.9 | 6.3 | 7.9 | projected | remove the 5.47 ms/frame gap (DES: 7.5 s at most) |
| fixed-overhead | 0.0 | 7.6 | 11.3 | projected | DES: setup beside shot 0's 10.6 s cold start; next-shot prep and join (0 if the cold start needs the flow) |
| lupine-sample-pattern | 0.0 | 15.9 | 15.9 | projected | perf-sampling-lupine-002: multi-line `prog` pattern at **40** spp ≥ engine-44 on all five metrics in 3 seeds and in motion; at 32 it loses SSIM (round one claimed 47.6–67.5 s from 32 spp on four metrics and called it a one-expression change: both wrong) |
| lupine-adaptive | 0.0 | 31.1 | 67.9 | projected | 17.6 effective spp but 64 passes; depends on unknown vertex share |
| lupine-defocus-layer | 0.0 | 0.0 | 18.5 | hypothesized | fixture: no gain (limited by in-focus layer) |
| visibility-buffer-shading | 34.1 | 61.4 | 102.3 | projected | PilotSelect −8.8%; blocked by the tile outlier |
| resolve-bandwidth | 13.6 | 27.3 | 47.7 | estimated | ~265 MB render-target traffic per sample |
| indirect-fresh-budget | 11.1 | 12.9 | 23.8 | projected | perf-disocclusion-001: 51–88% of fresh cells are false (river-like 51%) |
| msaa-coverage | 68.2 | 170.5 | 272.8 | hypothesized | 682 s per-sample work, six pinhole shots |

Pattern and adaptive both act on the same lupine samples and do not add;
visibility-buffer shading and resolve work act on all shots. Sums are not
forecasts.

## 5.1 Delivery pipeline model (estimated, round two)

[`delivery_model.py`](delivery_model.py) (test: `test_delivery_model.py`;
Evidence/perf-delivery-model-001) list-schedules setup, per-frame CPU encode and
GPU render, shot transitions and the join over CPU, GPU, WATER and IO lanes,
with A4's recorded durations held fixed. The serial schedule reproduces A4
(−0.03 s). Shot 0's transition is 10.6 s of the 11.55 s total (cold start:
scene, acceleration structure, probes); the other seven are 0.01–0.22 s.

| Scenario | Total s | Saving s |
|---|---:|---:|
| serial (A4 as run) | 833.8 | 0.0 |
| pipeline frames | 826.3 | 7.5 |
| pipeline + prepare next shot (50% of transitions) | 825.8 | 8.0 |
| pipeline + prepare next shot (100%) | 825.3 | 8.5 |
| pipeline + setup beside shot-0 cold start | 818.7 | 15.2 |
| all overlap, flow needed from shot 0 | 815.0 | 18.8 |
| all overlap, flow needed from shot 4 (upper bound) | 815.0 | 18.8 |

Overlap alone is worth ≤ 18.8 s (2.3%). Setup (7.63 s) fits inside shot 0's
cold start, so whether shot 0 needs the water flow does not change the bound
unless the cold start itself needs the flow first (then fixed-overhead low = 0).
The water solver's bit-exact OPT1 (Evidence/perf-water-solver-001) would only
matter on a cache miss with no overlap.

## 6. What the model cannot tell

- The split of a sample into vertex, raster, fragment and resolve time, and
  hence how much of 682 s is shading that could be reused. Needs Metal GPU
  counters or a per-pass timestamp run in film mode (MacValidation stage
  `perf/60-perf-pass-split.sh`).
- How much of the 17% spread is GPU contention vs power state. Needs the
  A-B-B-A harness with logged load.
- Non-profiled shots (Canopy, Forest, Flight, Sunset) use the mean of the
  profiled non-lupine shares and are low confidence.
