#!/usr/bin/env python3
"""Lupine petal study: per-pixel shading variance and bias vs pixel footprint
for the current shader (LOD fade), the full-detail material (truth) and the
prefiltered candidate; images at the macro and a distant footprint; plots and
Evidence/realism-lupine-001.

Usage: python3 analyze.py [--skip-render]
"""
import argparse
import json
import math
import os
import statistics
import subprocess
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "Lab"))
sys.path.insert(0, os.path.join(ROOT, "Experiments", "realism"))
import metrics  # noqa: E402

OUT = os.path.join(ROOT, "Experiments", "realism", "out", "lupine")
BIN = os.path.join(ROOT, "Experiments", "realism", "out", "bin", "lupine")
STUDY = os.path.join(OUT, "study.json")
# Historical (Phase6731/Evidence/Film3-Lupine32/44.json via ADVISOR-1): ~115 ms + 20.8 ms per sample.
SAMPLES_FILM = 44
MACRO_FW_MM = (0.139, 0.227)  # 4K, lens 4.0 (EB_INSERT) and 2.45 at 0.6 m: 2 tan(hfov) d / 2160


def timed(cmd, runs=1):
    ts = []
    for _ in range(runs):
        t0 = time.perf_counter()
        subprocess.run(cmd, check=True, capture_output=True)
        ts.append(time.perf_counter() - t0)
    return {"median_s": statistics.median(ts), "min_s": min(ts), "max_s": max(ts), "runs": runs}


def render():
    os.makedirs(OUT, exist_ok=True)
    t = {"study": timed(["taskset", "-c", "2,3", BIN, "study", STUDY, "2"], 1)}
    for fw, c, k in ((0.23, 4, 4), (1.8, SAMPLES_FILM, 4)):
        t[f"image_{fw}mm"] = timed(["taskset", "-c", "2,3", BIN, "image", os.path.join(OUT, f"fw{fw}"), str(fw), str(c),
                                    str(k), "2"], 1)
    return t


def analyse():
    d = json.load(open(STUDY))
    rows = []
    for f in d["footprints"]:
        m = f["mean_luma_truth"]
        r = {"fw_mm": f["fw_mm"],
             "rel_std_truth": math.sqrt(f["var_truth"]) / m, "rel_std_current": math.sqrt(f["var_current"]) / m,
             "rel_std_candidate": math.sqrt(f["var_candidate"]) / m,
             "rel_bias_current": math.sqrt(f["bias2_current"]) / m,
             "rel_bias_candidate": math.sqrt(f["bias2_candidate"]) / m,
             "mean_shift_current": f["mean_luma_current"] / m - 1, "mean_shift_candidate": f["mean_luma_candidate"] / m - 1}
        # MSE against the truth pixel mean with N samples: bias^2 + var / N.
        mse_cur = f["bias2_current"] + f["var_current"] / SAMPLES_FILM
        r["rel_rmse_current_at_44"] = math.sqrt(mse_cur) / m
        for n in (1, 4, 16, 44):
            r[f"rel_rmse_candidate_at_{n}"] = math.sqrt(f["bias2_candidate"] + f["var_candidate"] / n) / m
        need = f["var_candidate"] / (mse_cur - f["bias2_candidate"]) if mse_cur > f["bias2_candidate"] else float("inf")
        r["candidate_samples_to_match_current_44"] = need
        rows.append(r)
    return d, rows


def images():
    out = {}
    for fw in (0.23, 1.8):
        t, _ = metrics.read_image(os.path.join(OUT, f"fw{fw}-truth.pfm"))
        for k in ("current", "candidate"):
            a, _ = metrics.read_image(os.path.join(OUT, f"fw{fw}-{k}.pfm"))
            c = metrics.compare_images(a, t, "linear")
            out[f"{fw}mm_{k}"] = {"psnr_db": c["psnr_db"], "rmse_linear": c["rmse_linear"], "ssim_luma": c["ssim"]["luma"],
                                  "mean_ratio": float(a.mean() / t.mean())}
    return out


def plot(rows, path):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    fw = [r["fw_mm"] for r in rows]
    fig, ax = plt.subplots(1, 3, figsize=(15, 4), dpi=80)
    for key, col, lab in (("truth", "#222222", "full-detail material"), ("current", "#c0504d", "current (LOD fade)"),
                          ("candidate", "#2f6fb0", "prefiltered candidate")):
        ax[0].loglog(fw, [r["rel_std_" + key] for r in rows], "o-", color=col, label=lab)
    ax[0].set_title("Per-pixel shading std / mean (one sample)")
    for key, col, lab in (("current", "#c0504d", "current"), ("candidate", "#2f6fb0", "candidate")):
        ax[1].loglog(fw, [max(r["rel_bias_" + key], 1e-5) for r in rows], "o-", color=col, label=lab)
    ax[1].set_title("RMS bias of the pixel mean / mean")
    ax[2].loglog(fw, [r["rel_rmse_current_at_44"] for r in rows], "o-", color="#c0504d", label="current, 44 spp")
    for n, ls in ((1, ":"), (4, "--"), (44, "-")):
        ax[2].loglog(fw, [r[f"rel_rmse_candidate_at_{n}"] for r in rows], "o" + ls, color="#2f6fb0",
                     label=f"candidate, {n} spp")
    ax[2].set_title("Relative RMSE vs truth (material only)")
    for a in ax:
        a.set_xlabel("pixel footprint fw [mm]")
        for x in MACRO_FW_MM:
            a.axvline(x, color="#888", ls=":", lw=.8)
        a.grid(alpha=.3, which="both")
        a.legend(fontsize=8)
    fig.tight_layout()
    fig.savefig(path)
    plt.close(fig)


def previews(dest):
    from PIL import Image
    for fw in (0.23, 1.8):
        for k, tag in (("current", "before"), ("candidate", "after"), ("truth", "reference")):
            Image.open(os.path.join(OUT, f"fw{fw}-{k}.png")).crop((0, 0, 256, 216)).save(
                os.path.join(dest, f"lupine-fw{fw}-{tag}.png"), optimize=True)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--skip-render", action="store_true")
    ap.add_argument("--no-evidence", action="store_true")
    a = ap.parse_args(argv)
    times = None if a.skip_render else render()
    d, rows = analyse()
    img = images()
    res = {"noise_box_response": {"w_cells": d["noise_ratio_w"], "measured": d["noise_ratio_measured"],
                                  "model": "(1 + w^2 / (2.47 + 1.14 w))^-1/2"},
           "footprints": rows, "images": img, "timing_cloud_cpu": times,
           "macro_footprint_mm": MACRO_FW_MM}
    print(json.dumps(res, indent=1))
    plots = os.path.join(HERE, "plots")
    os.makedirs(plots, exist_ok=True)
    plot(rows, os.path.join(plots, "lupine-footprint.png"))
    previews(plots)
    if not a.no_evidence:
        import evidence_util
        rel = "native/CloudResearch/Materials/lupine/plots/"
        macro = min(rows, key=lambda r: abs(r["fw_mm"] - 0.23))
        far = min(rows, key=lambda r: abs(r["fw_mm"] - 1.8))
        evidence_util.write(
            "realism-lupine-001", "Lupine petal: shading variance and prefiltering vs pixel footprint", "measured",
            "At the 4K macro footprint (0.14-0.23 mm/px) the petal texture is resolved: one-sample shading std is "
            "%.1f%% of the mean, so at 44 spp material variance is ~%.2f%% and prefiltering cannot cut the sample "
            "budget there (candidate needs %.0f spp to match). Beyond 0.5 mm the current LOD fade fades terms to zero "
            "and shifts the petal mean by %+.1f%% at 1.8 mm; the prefiltered candidate keeps it within %+.2f%% and "
            "beats current@44 spp with 1 spp (rel. RMSE %.3f vs %.3f)." % (
                100 * macro["rel_std_truth"], 100 * macro["rel_std_truth"] / math.sqrt(44),
                macro["candidate_samples_to_match_current_44"], 100 * far["mean_shift_current"],
                100 * far["mean_shift_candidate"], far["rel_rmse_candidate_at_1"], far["rel_rmse_current_at_44"]),
            "python3 native/CloudResearch/Materials/lupine/analyze.py",
            res,
            images=[rel + "lupine-footprint.png"] + [rel + f"lupine-fw{fw}-{t}.png" for fw in (0.23, 1.8)
                                                     for t in ("before", "after", "reference")],
            notes="Material-only study: planar tilted petal, pinhole, no DOF, no indirect light, sun suns[0] and the "
                  "engine sky SH; noise variance is the within-pixel variance of the shading function, i.e. what film "
                  "samples must average for the petal texture alone. It says nothing about DOF, geometry or indirect "
                  "noise, which dominate the lupine's 44 spp (see Perf agent's sampling study). Truth = the same "
                  "material with every detail term at full strength, box-filtered with 1024 samples. Footprint derivatives "
                  "are the exact plane Jacobian (dfdx/dfdy on the Mac). Timing is cloud CPU for the study, not shader "
                  "cost. On the Mac: MacValidation/stages/realism/40-lupine-prefilter.sh (requires-apple-silicon).")
    return res


if __name__ == "__main__":
    main()
