#!/usr/bin/env python3
"""Bubble study: render (Reference build of Materials/bubble/src/bubble.cpp),
measure every variant against the exact tracer, plot radial profiles, write
previews and Evidence/realism-bubble-002 (round two; -001 is kept as written).

Usage: python3 analyze.py [--skip-render] [--threads N]
"""
import argparse
import json
import os
import statistics
import subprocess
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
REPO = os.path.abspath(os.path.join(ROOT, "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "Lab"))
sys.path.insert(0, os.path.join(ROOT, "Experiments", "realism"))
import metrics  # noqa: E402  (Lab agent's shared metrics)

OUT = os.path.join(ROOT, "Experiments", "realism", "out", "bubble")
BIN = os.path.join(ROOT, "Experiments", "realism", "out", "bin", "bubble")
VARIANTS = ["current", "candidate", "valley", "valleyfix", "candidate2", "nobubble"]
LUMA = np.array([0.2126, 0.7152, 0.0722])


def load(view, name):
    img, _ = metrics.read_image(os.path.join(OUT, f"{view}-{name}.pfm"))
    return img.astype(np.float64)


def render(threads):
    os.makedirs(OUT, exist_ok=True)
    times = {}
    for view in ("closeup", "scene"):
        runs = []
        for _ in range(5):
            t0 = time.perf_counter()
            subprocess.run(["taskset", "-c", "2", BIN, view, OUT, str(threads)], check=True, capture_output=True)
            runs.append(time.perf_counter() - t0)
        times[view] = {"median_s": statistics.median(runs), "min_s": min(runs), "max_s": max(runs), "runs": 5}
    return times


def region_metrics(view):
    mask = load(view, "mask")
    idx, rho = mask[..., 0], mask[..., 1]
    exact = load(view, "exact")
    out = {"bubbles": int(idx.max())}
    inside = idx > 0
    core = inside & (rho < 0.4)
    ring = inside & (rho > 0.8)
    le = exact @ LUMA
    for v in VARIANTS[:-1]:
        img = load(view, v)
        lv = img @ LUMA
        d = img - exact
        m = {
            "rmse_inside": float(np.sqrt((d[inside] ** 2).mean())),
            "mean_signed_luma_inside": float((lv - le)[inside].mean()),
            "core_luma_ratio": float(lv[core].mean() / le[core].mean()),
            "ring_luma_ratio": float(lv[ring].mean() / le[ring].mean()),
            # Chroma: haze is blue-green; a missing water path shows as a lower G/R ratio.
            "core_g_over_r": float(img[core][:, 1].mean() / img[core][:, 0].mean()),
            "max_abs_inside": float(np.abs(d[inside]).max()),
        }
        cmp = metrics.compare_images(img.astype(np.float32), exact.astype(np.float32), "linear")
        m["psnr_frame_db"] = float(cmp["psnr_db"])
        m["rmse_frame_linear"] = float(cmp["rmse_linear"])
        m["ssim_frame_luma"] = float(cmp["ssim"]["luma"])
        out[v] = m
    out["exact_core_g_over_r"] = float(exact[core][:, 1].mean() / exact[core][:, 0].mean())
    nb = load(view, "nobubble")
    out["background_core_g_over_r"] = float(nb[core][:, 1].mean() / nb[core][:, 0].mean())
    # Per-bubble core ratio (worst case beside the mean)
    per = {v: [] for v in ("current", "candidate", "candidate2")}
    for b in range(1, int(idx.max()) + 1):
        c = (idx == b) & (rho < 0.4)
        if c.sum() < 3:
            continue
        for v in per:
            per[v].append(float((load(view, v) @ LUMA)[c].mean() / le[c].mean()))
    out["per_bubble_core_luma_ratio"] = per
    return out


def radial(view, name, bins=24, chroma=False):
    mask = load(view, "mask")
    idx, rho = mask[..., 0], mask[..., 1]
    img = load(view, name)
    lum = img[..., 1] / np.maximum(img[..., 0], 1e-6) if chroma else img @ LUMA
    b = 1 if view == "closeup" else int(idx.max())  # the largest bubble in the scene
    sel = idx == b
    edges = np.linspace(0, 1, bins + 1)
    r = rho[sel]
    vals = lum[sel]
    prof = [float(vals[(r >= edges[i]) & (r < edges[i + 1])].mean()) if ((r >= edges[i]) & (r < edges[i + 1])).any()
            else float("nan") for i in range(bins)]
    return (edges[:-1] + edges[1:]) / 2, np.array(prof)


def vertical(view, name):
    mask = load(view, "mask")
    idx, rho, qy = mask[..., 0], mask[..., 1], mask[..., 2]
    lum = load(view, name) @ LUMA
    b = 1 if view == "closeup" else int(idx.max())
    ys, xs = np.nonzero(idx == b)
    cx = int(round(xs.mean()))
    col = (idx[:, cx] == b)
    return qy[col, cx], lum[col, cx]


def plot(path):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    colors = {"exact": "#222222", "current": "#c0504d", "candidate": "#2f6fb0", "valley": "#d69a2d",
              "valleyfix": "#3a9a5b", "nobubble": "#999999"}
    fig, ax = plt.subplots(1, 4, figsize=(17, 4.2), dpi=80)
    colors["candidate2"] = "#7b3fb0"
    for name in ["nobubble", "exact", "current", "candidate", "candidate2", "valley", "valleyfix"]:
        r, p = radial("closeup", name)
        ax[0].plot(r, p, color=colors[name], lw=2 if name in ("exact", "candidate", "candidate2", "current") else 1.2,
                   ls="--" if name == "nobubble" else "-", label=name)
        q, l = vertical("closeup", name)
        ax[1].plot(q, l, color=colors[name], lw=2 if name in ("exact", "candidate", "candidate2", "current") else 1.2,
                   ls="--" if name == "nobubble" else "-", label=name)
        r, p = radial("scene", name)
        ax[2].plot(r, p, color=colors[name], lw=2 if name in ("exact", "candidate", "candidate2", "current") else 1.2,
                   ls="--" if name == "nobubble" else "-", label=name)
        r, p = radial("scene", name, chroma=True)
        ax[3].plot(r, p, color=colors[name], lw=2 if name in ("exact", "candidate", "candidate2", "current") else 1.2,
                   ls="--" if name == "nobubble" else "-", label=name)
    ax[0].set_title("Close-up bubble (a=6 mm, 86 px): radial luminance")
    ax[0].set_xlabel("normalised radius rho")
    ax[1].set_title("Close-up: vertical diameter (+ = top)")
    ax[1].set_xlabel("q.y")
    ax[2].set_title("Scene, largest bubble (a=14 mm): radial luminance")
    ax[2].set_xlabel("normalised radius rho")
    ax[3].set_title("Scene, largest bubble: chroma G/R (water haze)")
    ax[3].set_xlabel("normalised radius rho")
    for a in ax:
        a.set_ylabel("G/R" if a is ax[3] else "linear luminance")
        a.grid(alpha=.3)
    ax[0].legend(fontsize=8)
    fig.tight_layout()
    fig.savefig(path)
    plt.close(fig)


def previews(dest):
    from PIL import Image
    os.makedirs(dest, exist_ok=True)
    for view, crop in (("scene", (190, 40, 500, 210)), ("closeup", None)):
        for name, tag in (("current", "before"), ("candidate", "after"), ("candidate2", "after2"), ("exact", "reference")):
            im = Image.open(os.path.join(OUT, f"{view}-{name}.png"))
            if crop:
                im = im.crop(crop)
            im.save(os.path.join(dest, f"bubble-{view}-{tag}.png"), optimize=True)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--skip-render", action="store_true")
    ap.add_argument("--threads", type=int, default=1)
    ap.add_argument("--no-evidence", action="store_true")
    a = ap.parse_args(argv)
    times = None if a.skip_render else render(a.threads)
    res = {"closeup": region_metrics("closeup"), "scene": region_metrics("scene"), "timing_cloud_cpu": times}
    print(json.dumps(res, indent=1))
    plots = os.path.join(HERE, "plots")
    os.makedirs(plots, exist_ok=True)
    plot(os.path.join(plots, "bubble-profiles.png"))
    previews(plots)
    sweep = os.path.join(ROOT, "Experiments", "realism", "out", "bubble2", "spread-sweep.json")
    if os.path.exists(sweep):
        res["candidate2_spread_sweep"] = {"note": "candidate2 core luminance ratio and in-bubble RMSE vs the wide "
                                          "stencil spread (screen fraction); .18 was chosen before the sweep",
                                          "values": json.load(open(sweep))}
    if not a.no_evidence:
        import evidence_util
        rel = "native/CloudResearch/Materials/bubble/plots/"
        sc, cu = res["scene"], res["closeup"]
        evidence_util.write(
            "realism-bubble-002", "Air bubble in water: exact optics vs current, round-one and round-two candidates",
            "measured",
            "Scene (5 bubbles): core luminance vs exact current %.3f, candidate %.3f, candidate2 %.3f; core G/R "
            "%.2f / %.2f / %.2f (exact %.2f); in-bubble RMSE %.3f / %.3f / %.3f. Close-up (one 6 mm bubble, narrow "
            "view): core luminance current %.3f, round-one candidate %.3f (a regression: darker than current), "
            "candidate2 %.3f; G/R %.2f / %.2f / %.2f (exact %.2f); in-bubble RMSE %.3f / %.3f / %.3f. Cause of the "
            "regression: the bubble is a diverging lens whose core is a minified wide view; 91%% of close-up core "
            "exit rays leave the screen and round one used the patch straight behind. candidate2 averages a wide "
            "stencil at the nearest on-screen point." % (
                sc["current"]["core_luma_ratio"], sc["candidate"]["core_luma_ratio"], sc["candidate2"]["core_luma_ratio"],
                sc["current"]["core_g_over_r"], sc["candidate"]["core_g_over_r"], sc["candidate2"]["core_g_over_r"],
                sc["exact_core_g_over_r"],
                sc["current"]["rmse_inside"], sc["candidate"]["rmse_inside"], sc["candidate2"]["rmse_inside"],
                cu["current"]["core_luma_ratio"], cu["candidate"]["core_luma_ratio"], cu["candidate2"]["core_luma_ratio"],
                cu["current"]["core_g_over_r"], cu["candidate"]["core_g_over_r"], cu["candidate2"]["core_g_over_r"],
                cu["exact_core_g_over_r"],
                cu["current"]["rmse_inside"], cu["candidate"]["rmse_inside"], cu["candidate2"]["rmse_inside"]),
            "python3 native/CloudResearch/Materials/bubble/analyze.py",
            res,
            images=[rel + "bubble-profiles.png", rel + "bubble-scene-before.png", rel + "bubble-scene-after.png",
                    rel + "bubble-scene-after2.png", rel + "bubble-scene-reference.png", rel + "bubble-closeup-before.png",
                    rel + "bubble-closeup-after.png", rel + "bubble-closeup-after2.png",
                    rel + "bubble-closeup-reference.png"],
            baseline="realism-bubble-001",
            notes="Supersedes the summary of realism-bubble-001, which reported the scene only and omitted the "
                  "close-up core regression (0.887 vs current 0.919, exact 1.0). Ring metrics: see ring_luma_ratio "
                  "(round-one candidate rings are closer to exact than current in both views). Fixture: clear "
                  "analytic pool, poolShade medium; the exact tracer is deterministic and sees off-screen geometry "
                  "(the close-up core also sees 1.7%% floor) that no screen-space shader can. candidate2 is "
                  "insensitive to the stencil spread between .12 and .32 (core 0.98-1.02); at .06 it overshoots "
                  "(1.07). Patch: Shaders/Look/bubble-lens-2.patch (supersedes bubble-lens.patch). Diagnostic: "
                  "Materials/bubble/tools/core_diag.cpp. Timing is cloud CPU for the whole study, not a shader "
                  "cost. Looks requires-apple-silicon: MacValidation/stages/realism/20-bubble-lens.sh.")
    return res


if __name__ == "__main__":
    main()
