"""Quantitative performance model of the Study C / StayCA 4K film delivery.

Reads only committed historical evidence (M1 Pro measurements) and the cloud
geometry statistics, and writes one JSON document with:

  * the A4 (833.854 s) delivery decomposition: setup, finish, per-shot render,
    per-frame GPU span, CPU-GPU serialization gap and shot-transition overhead
  * per-shot shares of the delivery
  * per-pass shares from Phase6731/Evidence/profile.json, raw and corrected for
    the eight cold indirect rounds that every isolated still performs
  * the per-sample cost model (lupine fit from Film3-Lupine32/32B/44, other
    shots estimated from corrected profile shares)
  * the repeatability spread of every repeated measurement in the record
  * an attribution of Study C (1,206.73 s) -> A4 (833.854 s)
  * savings estimates for candidate optimizations, each labelled

Every number carries a label: historical / estimated / projected /
hypothesized. Nothing here is a Mac measurement made by this work.

Usage (from the repository root):
  python3 native/CloudResearch/Architecture/model.py [--out PATH] [--fixture PATH]
"""
from __future__ import annotations

import argparse
import json
import math
import statistics as st
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
NATIVE = REPO / "native"
FRAMES = [192, 192, 192, 192, 192, 192, 168, 120]  # Lab/Expedition.swift cuts
NAMES = ["Valley", "Canopy", "Forest", "Lupine", "River", "Dive", "Flight", "Sunset"]
SPP = [8, 8, 10, 44, 10, 10, 12, 9]
# profile.json point -> film shot (Film.swift: point 8 is Trout, shot 5 frame 155)
PROFILE_SHOT = {0: 0, 3: 3, 4: 4, 5: 5, 8: 5}
PER_SAMPLE_PASSES = ("geometry", "water")       # FrameGraph: once per spatial sample
COLD_INDIRECT_ROUNDS = 8                         # Transport.swift indirect(): rounds = follows ? 1 : 8


def load(rel):
    return json.loads((NATIVE / rel).read_text())


def lab(value, label, **extra):
    d = {"value": value, "label": label}
    d.update(extra)
    return d


def spread(values):
    lo, hi = min(values), max(values)
    return {"n": len(values), "min": lo, "max": hi, "median": st.median(values),
            "range_pct_of_min": 100 * (hi - lo) / lo,
            "cv_pct": 100 * st.pstdev(values) / st.mean(values) if len(values) > 1 else 0.0}


# ----------------------------------------------------------------- delivery

def film_breakdown(film):
    """Decompose one delivery record (measurements.json / master-film*.json format)."""
    shots = film["shots"]
    mean = film["mean"]
    frames = sum(FRAMES)
    frame_s = frames * mean["ms"] / 1000
    gpu_s = frames * mean["gpu"] / 1000
    shot_sum = sum(s["seconds"] for s in shots)
    out = {
        "total_s": film["seconds"],
        "setup_s": film["setup"],
        "finish_s": film["finish"],
        "shots_sum_s": shot_sum,
        "unaccounted_s": film["seconds"] - film["setup"] - film["finish"] - shot_sum,
        "frame_loop_s": frame_s,
        "gpu_span_s": gpu_s,
        "cpu_gpu_gap_s": frame_s - gpu_s,
        "cpu_gpu_gap_ms_per_frame": mean["ms"] - mean["gpu"],
        "shot_transition_s": shot_sum - frame_s,
        "per_shot": [],
    }
    for i, s in enumerate(shots):
        per_frame_ms = 1000 * s["seconds"] / FRAMES[i]
        out["per_shot"].append({
            "shot": i, "name": NAMES[i], "frames": FRAMES[i], "spp": s["spp"],
            "seconds": s["seconds"], "share": s["seconds"] / film["seconds"],
            "wall_ms_per_frame": per_frame_ms, "gpu_ms_per_frame": s["gpu"],
            "p95_ms": s.get("p95"),
            "wall_minus_gpu_ms": per_frame_ms - s["gpu"],
            "gpu_ms_per_sample_upper_bound": s["gpu"] / s["spp"],
        })
    return out


# ------------------------------------------------------------ lupine model

def lupine_fit():
    """Linear fit frame = base + spp * per_sample over the Film3 22/32/32B/44 clips.

    These are 24-frame film-mode clips of the lupine shot (frames 660-683)
    with steady-state indirect, i.e. the real film cadence.
    """
    pts = {}
    for f in ("Film3-Lupine32.json", "Film3-Lupine32B.json", "Film3-Lupine44.json"):
        for rec in load("Phase6731/Evidence/" + f):
            pts[rec["tag"]] = (rec["spp"], rec["gpu"], rec["wall"])
    xs = [v[0] for v in pts.values()]
    ys = [v[1] for v in pts.values()]
    n = len(xs)
    mx, my = sum(xs) / n, sum(ys) / n
    slope = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / sum((x - mx) ** 2 for x in xs)
    base = my - slope * mx
    resid = {k: v[1] - (base + slope * v[0]) for k, v in pts.items()}
    two_point = (pts["Lupine44"][1] - pts["Film3"][1]) / (44 - 22)
    return {
        "points": {k: {"spp": v[0], "gpu_ms_mean": v[1], "clip_wall_s": v[2]} for k, v in pts.items()},
        "per_sample_ms": lab(slope, "historical-derived", note="least squares over 4 clips"),
        "per_sample_ms_two_point_22_44": lab(two_point, "historical-derived"),
        "base_ms": lab(base, "historical-derived", note="per-frame work independent of spp"),
        "residual_ms": resid,
        "repeat_32_vs_32B_pct": 100 * (pts["Lupine32B"][1] - pts["Lupine32"][1]) / pts["Lupine32"][1],
        "per_sample_share_at_44": lab(slope * 44 / (base + slope * 44), "estimated"),
    }


# ----------------------------------------------------------- profile shares

def profile_shares(fresh_fraction=(0.1, 0.3, 0.5)):
    """Raw and corrected per-pass shares from the instrumented still profile.

    Every profile row is an isolated still (Film.swift EB_SCREEN path), so
    Transport.indirect() runs 8 cold rounds of 4 rays. The film steady state
    runs 1 round with 3x rays for cells whose reprojection fails (fresh), i.e.
    a cost of (1 + 2f) rounds for fresh fraction f. Corrected indirect =
    raw * (1 + 2f) / 8.
    """
    rows = load("Phase6731/Evidence/profile.json")
    out = []
    for r in rows:
        p = r["passes"]
        total = sum(p.values())
        raw = {k: v / total for k, v in p.items()}
        corr = {}
        for f in fresh_fraction:
            q = dict(p)
            q["indirect"] = p["indirect"] * (1 + 2 * f) / COLD_INDIRECT_ROUNDS
            t = sum(q.values())
            corr[f"f={f}"] = {
                "per_sample_share": sum(q[k] for k in PER_SAMPLE_PASSES if k in q) / t,
                "indirect_share": q["indirect"] / t,
                "geometry_share": q["geometry"] / t,
                "water_share": q["water"] / t,
                "reflection_share": q.get("reflection", 0) / t,
            }
        out.append({
            "point": r["point"], "rep": r["rep"], "shot": PROFILE_SHOT[r["point"]], "spp": r["spp"],
            "instrumented_gpu_ms": r["gpu"], "pass_sum_ms": total,
            "raw_shares": raw,
            "raw_per_sample_share": sum(raw[k] for k in PER_SAMPLE_PASSES if k in raw),
            "corrected": corr,
        })
    return out


def per_shot_sample_model(breakdown, shares, fit):
    """Split each shot's A4 per-frame GPU span into base + spp * per-sample.

    Lupine uses the film-mode fit directly (historical-derived), scaled to
    the A4 lupine GPU span. Profiled shots use the mean corrected
    per-sample share (f=0.3, the middle assumption); unprofiled shots use the
    mean over profiled non-lupine shots, with the f=0.1..0.5 range as bounds.
    """
    by_shot = {}
    for row in shares:
        if row["rep"] != 1:      # rep 1 is warm; rep 0 includes first-use costs
            continue
        by_shot.setdefault(row["shot"], []).append(row)
    nonlupine = [r for s, rows in by_shot.items() if s != 3 for r in rows]
    def share(rows, key):
        return st.mean(r["corrected"][key]["per_sample_share"] for r in rows)
    generic = {k: share(nonlupine, k) for k in ("f=0.1", "f=0.3", "f=0.5")}
    lup_fit_share = fit["per_sample_share_at_44"]["value"]
    model = []
    for s in breakdown["per_shot"]:
        i = s["shot"]
        gpu = s["gpu_ms_per_frame"]
        if i == 3:
            sh = {"f=0.1": lup_fit_share, "f=0.3": lup_fit_share, "f=0.5": lup_fit_share}
            source = "Film3-Lupine fit (film mode)"
            label = "historical-derived"
        elif i in by_shot:
            sh = {k: share(by_shot[i], k) for k in ("f=0.1", "f=0.3", "f=0.5")}
            source = "profile.json rep 1, indirect corrected"
            label = "estimated"
        else:
            sh = generic
            source = "mean of profiled non-lupine shots"
            label = "estimated (low confidence)"
        mid = sh["f=0.3"]
        per_sample = gpu * mid / s["spp"]
        model.append({
            "shot": i, "name": s["name"], "spp": s["spp"], "gpu_ms_per_frame": gpu,
            "per_sample_share": lab(mid, label, low=min(sh.values()), high=max(sh.values()), source=source),
            "per_sample_ms": lab(per_sample, label),
            "base_ms": lab(gpu - per_sample * s["spp"], label),
            "per_sample_seconds_in_film": lab(per_sample * s["spp"] * s["frames"] / 1000, label),
        })
    lupine_check = {
        "fit_per_sample_ms": fit["per_sample_ms"]["value"],
        "a4_scaled_per_sample_ms": model[3]["per_sample_ms"]["value"],
        "note": "A4 lupine GPU span (1098.9 ms) vs fit at 44 spp (%.1f ms)" % (
            fit["base_ms"]["value"] + 44 * fit["per_sample_ms"]["value"]),
    }
    profiled_lupine = [r for r in by_shot.get(3, [])]
    if profiled_lupine:
        lupine_check["profile_corrected_share_f0.3"] = share(profiled_lupine, "f=0.3")
        lupine_check["fit_share_at_22"] = (fit["per_sample_ms"]["value"] * 22 /
                                           (fit["base_ms"]["value"] + fit["per_sample_ms"]["value"] * 22))
    return model, lupine_check


# ----------------------------------------------------------- repeatability

def repeatability():
    m = load("Phase674/Speed/measurements.json")
    r2 = load("Phase674/Speed/round2.json")
    films = {k: m[k]["measured"] for k in ("filmStayA1", "filmStayA3", "filmStayA4")}
    release = {f: load(f"Phase6731/Evidence/master-{f}.json") for f in ("filmE1", "filmE2", "filmE3")}
    out = {
        "stayCA_full_films_s": lab(spread([f["seconds"] for f in films.values()]), "historical",
                                   note="same StayCA renderer; GPU load and battery differed"),
        "stayCA_per_shot_s": [lab(spread([f["shots"][i]["seconds"] for f in films.values()]), "historical",
                                  shot=NAMES[i]) for i in range(8)],
        "releaseE_full_films_s": lab(spread([f["seconds"] for f in release.values()]), "historical",
                                     note="filmE1-E3, Phase6731/Evidence/master-filmE*.json"),
        "releaseE_per_shot_s": [lab(spread([f["shots"][i]["seconds"] for f in release.values()]), "historical",
                                    shot=NAMES[i]) for i in range(8)],
        "pilot_controls_projected_s": lab(spread([r2["CurrentA"]["projected"], r2["CurrentB"]["projected"]]),
                                          "historical", note="same StayCA app, 6 frames per shot"),
        "pilot_stayA_vs_stayC_s": lab(spread([p["elapsed"] for p in m["pilots"][:2]]), "historical",
                                      note="StayPilotA vs StayPilotC 48-frame pilots, different GPU load"),
        "lupine_32_vs_32B_gpu_ms": lab(spread([load("Phase6731/Evidence/Film3-Lupine32.json")[1]["gpu"],
                                               load("Phase6731/Evidence/Film3-Lupine32B.json")[1]["gpu"]]),
                                       "historical"),
        "initial_gpu_load_pct": {k: f["initialLoad"]["gpu"] if "initialLoad" in f else None
                                 for k, f in ((k, m[k]) for k in ("filmStayA1", "filmStayA3", "filmStayA4"))},
    }
    # Same-shot spread across the three StayCA films, as a fraction of each shot.
    worst = max(out["stayCA_per_shot_s"], key=lambda d: d["value"]["range_pct_of_min"])
    out["stayCA_worst_shot"] = {"shot": worst["shot"], "range_pct": worst["value"]["range_pct_of_min"]}
    # Paired stills (Study C vs Release E, alternating E C C E on AC power).
    paired = load("Phase674/Evidence/paired.json")
    e = [r["seconds"] for r in paired["runs"] if r["tag"] == "E"]
    c = [r["seconds"] for r in paired["runs"] if r["tag"] == "C"]
    out["paired_stills_E_C_C_E"] = lab({"E": e, "C": c, "C_minus_E_pct": 100 * (st.mean(c) - st.mean(e)) / st.mean(e)},
                                       "historical", note="nine instrumented stills per run, AC power")
    return out


# ----------------------------------------------------------- attribution

def attribution(a4):
    """Study C 1,206.73 s -> A4 833.854 s, split into what the record can explain."""
    c = load("Phase674/Evidence/filmC.json")
    m = load("Phase674/Speed/measurements.json")
    frames = sum(FRAMES)
    gap_c = c["mean"]["ms"] - c["mean"]["gpu"]
    gap_a4 = a4["mean"]["ms"] - a4["mean"]["gpu"]
    gpu_c, gpu_a4 = c["mean"]["gpu"], a4["mean"]["gpu"]
    still_ca = m["SwiftCA"]
    still_gain = 1 - still_ca["after"] / still_ca["before"]
    total = c["seconds"] - a4["seconds"]
    cpu_overlap = frames * (gap_c - gap_a4) / 1000
    gpu_delta = frames * (gpu_c - gpu_a4) / 1000
    # SwiftCA's still gain applies to stills whose indirect is 8x inflated, so it
    # bounds the film-mode GPU work removal from above.
    code_gpu_upper = frames * gpu_c * still_gain / 1000
    release = load("Phase6731/Evidence/master-filmE2.json")
    return {
        "studyC_s": lab(c["seconds"], "historical"), "a4_s": lab(a4["seconds"], "historical"),
        "saved_s": lab(total, "historical"),
        "cpu_gpu_overlap_s": lab(cpu_overlap, "historical-derived",
                                 note="per-frame wall minus GPU span: %.1f ms (Study C) vs %.1f ms (A4); resident worker + animation prepared during the previous submission" % (gap_c, gap_a4)),
        "gpu_span_reduction_s": lab(gpu_delta, "historical-derived",
                                    note="mean GPU span %.1f -> %.1f ms" % (gpu_c, gpu_a4)),
        "gpu_code_attributable_upper_s": lab(code_gpu_upper, "estimated",
                                             note="SwiftCA nine-still gain %.1f%% applied to the Study C GPU span; stills over-weight indirect" % (100 * still_gain)),
        "gpu_unexplained_s": lab(gpu_delta - code_gpu_upper, "estimated",
                                 note="GPU span reduction not explained by any code change on record; most likely contention/power (Study C started on battery at 30%)"),
        "other_s": lab(total - cpu_overlap - gpu_delta, "historical-derived", note="setup, finish, transitions"),
        "releaseE_filmE2_s": lab(release["seconds"], "historical",
                                 note="Release E (less content) took 835.03 s; A4 is within 0.2% of it"),
        "releaseE_gpu_ms": lab(release["mean"]["gpu"], "historical"),
        "releaseE_gap_ms": lab(release["mean"]["ms"] - release["mean"]["gpu"], "historical"),
    }


# ----------------------------------------------------------- candidates

def candidates(bd, sample_model, fit, fixture=None):
    frames = sum(FRAMES)
    lup = sample_model[3]
    lup_ps = fit["per_sample_ms"]["value"]
    lup_frames = FRAMES[3]
    per_sample_total = sum(m["per_sample_seconds_in_film"]["value"] for m in sample_model)
    water_share_lupine = st.mean(r["raw_shares"]["water"] / r["raw_per_sample_share"]
                                 for r in profile_shares() if r["shot"] == 3)
    c = []
    def add(cid, title, low, mid, high, label, confidence, quality, basis):
        c.append({"id": cid, "title": title, "saving_s": {"low": low, "mid": mid, "high": high},
                  "label": label, "confidence": confidence, "quality_impact": quality, "basis": basis})
    gap = bd["cpu_gpu_gap_s"]
    add("pipeline-frames", "Encode frame N+1 while frame N runs (remove the per-frame CPU-GPU gap)",
        0.5 * gap, 0.8 * gap, gap, "projected", "medium", "none (bit-identical intended)",
        "A4 mean wall %.2f ms vs GPU span %.2f ms per frame" % (bd["frame_loop_s"] * 1000 / frames, bd["gpu_span_s"] * 1000 / frames))
    fixed = bd["setup_s"] + bd["finish_s"] + bd["shot_transition_s"]
    add("fixed-overhead", "Overlap setup (water solve, AS build, probes) and shot transitions; Metal binary archives",
        0.25 * fixed, 0.45 * fixed, 0.7 * fixed, "projected", "medium", "none",
        "setup %.2f + finish %.2f + shot transitions %.2f s" % (bd["setup_s"], bd["finish_s"], bd["shot_transition_s"]))
    # Lupine sample pattern and adaptive allocation, from the CPU fixture
    # (Evidence/perf-sampling-lupine-001). model_input gives the uniform spp of a
    # decorrelated progressive pattern that matches the engine's 44-spp error,
    # and the adaptive equal-error effective spp with its pass count.
    fx = fixture or {}
    pat = fx.get("pattern_equal_error_spp", {"conservative": 44, "mid": 44, "optimistic": 44})
    add("lupine-sample-pattern", "Lupine: decorrelate pixel jitter from the lens sample (progressive Halton pattern) at fewer spp",
        (44 - pat["conservative"]) * lup_ps * lup_frames / 1000, (44 - pat["mid"]) * lup_ps * lup_frames / 1000,
        (44 - pat["optimistic"]) * lup_ps * lup_frames / 1000, "projected", "medium" if fixture else "low",
        "must match or beat engine-44 on linear RMSE, tonemapped PSNR, max and p99.9 error at 4K (MacValidation perf/55)",
        "fixture: equal-error spp %s; per-sample %.2f ms x 192 frames; no extra passes" % (pat, lup_ps))
    ad = fx.get("adaptive", {"equal_error_effective_spp": 44, "passes": 44})
    def adaptive_saving(v):  # v = vertex/raster share of a pass, not skipped by the stencil
        cost = ad["passes"] * v + ad["equal_error_effective_spp"] * (1 - v)
        return max(0.0, 44 - cost) * lup_ps * lup_frames / 1000
    add("lupine-adaptive", "Lupine: tile-adaptive allocation (stencil-masked extra passes, Shaders/Perf/adaptive.metal)",
        adaptive_saving(0.6), adaptive_saving(0.4), adaptive_saving(0.2), "projected", "low",
        "adaptive class; worst-pixel error rises (fixture max error 0.80 vs 0.66 tonemapped)",
        "fixture: engine-44 error at %.1f effective spp but %d passes; savings for vertex share 0.6/0.4/0.2 (unknown; MacValidation perf/60)"
        % (ad["equal_error_effective_spp"], ad["passes"]))
    layer_ok = not fixture   # the fixture measured no gain: error is limited by the in-focus layer
    add("lupine-defocus-layer", "Lupine: render the far defocused layer at half resolution and composite",
        0.0, (0.25 if layer_ok else 0.0) * lup["per_sample_seconds_in_film"]["value"],
        (0.4 if layer_ok else 0.1) * lup["per_sample_seconds_in_film"]["value"], "hypothesized", "low",
        "approximation; layer boundary and partial occlusion must be validated",
        "per-sample work in lupine %.1f s; half-res background removes 3/4 of its fragment+resolve cost" % lup["per_sample_seconds_in_film"]["value"])
    add("visibility-buffer-shading", "Shade once per visible pixel per sample (tile or compute resolve; removes 2x2 quad over-shading on sub-pixel foliage)",
        0.05 * per_sample_total, 0.09 * per_sample_total, 0.15 * per_sample_total, "projected", "low",
        "must be bit-close; blocked by the 22-level tile outlier",
        "round2 PilotSelect 776.6 s vs CurrentA 851.8 s projected (8.8%%); 17-42%% sub-pixel triangles (perf-geometry-stats-001); per-sample work %.0f s" % per_sample_total)
    add("resolve-bandwidth", "Fold per-sample resolve inputs into fewer passes (memoryless color, 2 samples per resolve read)",
        0.02 * per_sample_total, 0.04 * per_sample_total, 0.07 * per_sample_total, "estimated", "low",
        "none if exact",
        "per sample: color rgba16F store+load and sum load+store = ~265 MB at 4K; water/resolve is %.0f%% of lupine per-sample GPU time (raw profile)" % (100 * water_share_lupine))
    # Indirect lives in per-frame (base) work. Its film-mode fraction of base
    # comes from the corrected profile (f=0.3); fresh cells cost 2f/(1+2f) of it.
    prof = [r for r in profile_shares() if r["rep"] == 1]
    frac = {}
    for r in prof:
        k = r["corrected"]["f=0.3"]
        frac.setdefault(r["shot"], []).append(k["indirect_share"] / (1 - k["per_sample_share"]))
    generic = st.mean(v for vals in frac.values() for v in vals)
    indirect_s = sum(m["base_ms"]["value"] * FRAMES[m["shot"]] *
                     (st.mean(frac[m["shot"]]) if m["shot"] in frac else generic) for m in sample_model) / 1000
    extra = indirect_s * (2 * 0.3) / (1 + 2 * 0.3)
    recover = {"low": 0.2, "mid": 0.4, "high": 0.7}
    dp = REPO / "native/CloudResearch/Evidence/perf-disocclusion-001/result.json"
    if dp.is_file():   # fraction of the 3x fresh-cell rays that are false positives
        d = json.loads(dp.read_text())["metrics"]
        recover = {"low": min(d["extra_ray_recoverable_nbhd3"]), "mid": st.mean(d["extra_ray_recoverable_nbhd3"]),
                   "high": max(d["extra_ray_recoverable_ideal"])}
    add("indirect-fresh-budget", "Disocclusion-aware indirect budget (fresh cells get 3x rays only where history truly fails)",
        recover["low"] * extra, recover["mid"] * extra, recover["high"] * extra,
        "projected", "low", "must keep the 6.7.3.1 fresh-pixel accuracy (stricter rejection without extra rays was worse)",
        "film-mode indirect ~%.0f s (corrected profile, f=0.3); fresh-cell extra rays ~%.0f s; README: fresh rays cost 17%% of the forest shot" % (indirect_s, extra))
    add("msaa-coverage", "Pinhole shots: replace k of the jittered full passes with 4x MSAA coverage (shade per pixel per primitive)",
        0.10 * per_sample_total, 0.25 * per_sample_total, 0.40 * per_sample_total, "hypothesized", "low",
        "quality trade: shading and stochastic patterns no longer supersampled; needs converged-reference test",
        "six of eight shots have aperture 0; per-sample work %.0f s" % per_sample_total)
    return c, per_sample_total


def targets(a4_s, cands):
    out = {}
    for t in (600, 540, 300):
        need = a4_s - t
        out[str(t)] = {"required_saving_s": need, "required_pct": 100 * need / a4_s}
    safe = [x for x in cands if x["label"] in ("projected", "estimated")]
    out["sum_projected_mid_s"] = sum(x["saving_s"]["mid"] for x in safe)
    out["sum_all_mid_s"] = sum(x["saving_s"]["mid"] for x in cands)
    out["note"] = "Savings overlap (e.g. adaptive sampling and visibility-buffer shading both act on lupine per-sample work); sums are optimistic upper bounds, not forecasts."
    return out


def build(fixture_path=None):
    m = load("Phase674/Speed/measurements.json")
    a4 = m["filmStayA4"]["measured"]
    bd = film_breakdown(a4)
    fit = lupine_fit()
    shares = profile_shares()
    sample_model, lupine_check = per_shot_sample_model(bd, shares, fit)
    fixture = None
    if fixture_path and Path(fixture_path).is_file():
        fixture = json.loads(Path(fixture_path).read_text()).get("model_input")
    cands, per_sample_total = candidates(bd, sample_model, fit, fixture)
    geometry = None
    gp = REPO / "native/CloudResearch/Evidence/perf-geometry-stats-001/stats-studyC.json"
    if gp.is_file():
        g = json.loads(gp.read_text())
        geometry = {"static_triangles": g["staticTriangles"],
                    "triangles_rasterized_per_frame_upper": [
                        {"shot": s["shot"], "per_sample": s["static"]["inFrustum"] + s["living"]["inFrustum"],
                         "per_frame": (s["static"]["inFrustum"] + s["living"]["inFrustum"]) * SPP[s["shot"]]}
                        for s in g["shots"]]}
    return {
        "schema": "perf-model/1",
        "labels": "historical = M1 Pro record; historical-derived = arithmetic on it; estimated/projected/hypothesized as README",
        "a4": bd,
        "film_seconds_by_category": {
            "per_sample_gpu_s": lab(per_sample_total, "estimated"),
            "per_frame_gpu_s": lab(bd["gpu_span_s"] - per_sample_total, "estimated"),
            "cpu_gpu_gap_s": lab(bd["cpu_gpu_gap_s"], "historical-derived"),
            "shot_transitions_s": lab(bd["shot_transition_s"], "historical-derived"),
            "setup_s": lab(bd["setup_s"], "historical"),
            "finish_s": lab(bd["finish_s"], "historical"),
        },
        "lupine_fit": fit,
        "profile": shares,
        "per_shot_sample_model": sample_model,
        "lupine_consistency": lupine_check,
        "repeatability": repeatability(),
        "attribution": attribution(a4),
        "geometry": geometry,
        "candidates": cands,
        "targets": targets(a4["seconds"], cands),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(REPO / "native/CloudResearch/Evidence/perf-model-001/model.json"))
    ap.add_argument("--fixture", default=str(REPO / "native/CloudResearch/Evidence/perf-sampling-lupine-001/result.json"))
    a = ap.parse_args()
    model = build(a.fixture)
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    Path(a.out).write_text(json.dumps(model, indent=1, sort_keys=False))
    bd = model["a4"]
    print("A4 %.3f s = setup %.2f + shots %.2f + finish %.2f (+%.3f)" % (
        bd["total_s"], bd["setup_s"], bd["shots_sum_s"], bd["finish_s"], bd["unaccounted_s"]))
    print("frame loop %.1f s, GPU span %.1f s, CPU-GPU gap %.1f s, transitions %.1f s" % (
        bd["frame_loop_s"], bd["gpu_span_s"], bd["cpu_gpu_gap_s"], bd["shot_transition_s"]))
    for s, sm in zip(bd["per_shot"], model["per_shot_sample_model"]):
        print("%-7s %6.1f s %5.1f%%  gpu %6.1f ms  per-sample %5.1f ms (%s)  base %6.1f ms" % (
            s["name"], s["seconds"], 100 * s["share"], s["gpu_ms_per_frame"],
            sm["per_sample_ms"]["value"], sm["per_sample_share"]["label"], sm["base_ms"]["value"]))
    for c in model["candidates"]:
        print("%-28s %6.1f %6.1f %6.1f s  %s" % (c["id"], c["saving_s"]["low"], c["saving_s"]["mid"], c["saving_s"]["high"], c["label"]))
    print("wrote", a.out)


if __name__ == "__main__":
    main()
