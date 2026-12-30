#!/usr/bin/env python3
"""Volumetric falls and spray: CPU prototype (src/falls_volume.cpp) against the converged ebref
reference (Reference/refs: falls), with its CPU cost and operation counts. Writes plots, small
previews and Evidence/realism-falls-volume-001.

Usage: python3 volume_study.py [--quick]
"""
import json
import os
import statistics
import subprocess
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, "Lab"))
sys.path.insert(0, os.path.join(ROOT, "Experiments", "realism"))
import metrics  # noqa: E402
import sheet_study as S  # noqa: E402

BIN = os.path.join(ROOT, "Experiments", "realism", "out", "bin", "falls_volume")
OUT = os.path.join(ROOT, "Experiments", "realism", "out", "volume")
REFS = os.path.join(ROOT, "Experiments", "realism", "out", "refs", "falls")
MANIFEST = os.path.join(ROOT, "Reference", "refs", "manifest.json")
# name: (octaves, voxel, env)
VARIANTS = {
    "octave-1": (1, .04, {"EB_VOL_MODEL": "octave", "EB_VOL_DIRS": "26"}),
    "octave-4": (4, .04, {"EB_VOL_MODEL": "octave", "EB_VOL_DIRS": "26"}),
    "octave-8": (8, .04, {"EB_VOL_MODEL": "octave", "EB_VOL_DIRS": "26"}),
    "octave-4-axis6": (4, .04, {"EB_VOL_MODEL": "octave", "EB_VOL_DIRS": "6"}),
    "diffusion-sample-4cm": (1, .04, {"EB_VOL_SOURCE": "sample"}),
    "diffusion-grid-2cm": (1, .02, {}),
    "diffusion-grid-4cm": (1, .04, {}),
    "diffusion-grid-8cm": (1, .08, {}),
}
MAIN = "diffusion-grid-4cm"


def run(name, runs=1):
    n, h, env = VARIANTS[name]
    ts, info = [], None
    for _ in range(runs):
        t0 = time.perf_counter()
        r = subprocess.run(["taskset", "-c", "1", BIN, os.path.join(OUT, name), str(n), str(h), "256", "144", "2"],
                           check=True, capture_output=True, text=True, env={**os.environ, **env})
        ts.append(time.perf_counter() - t0)
        info = json.loads(r.stdout.strip().splitlines()[-1])
    info["wall_s"] = {"median": statistics.median(ts), "min": min(ts), "max": max(ts), "runs": runs}
    return info


def reference():
    man = json.load(open(MANIFEST))["references"]["falls"]
    halves = {}
    for h in ("A", "B"):
        ims = [metrics.read_image(os.path.join(REFS, f"{h}-seed{s}.pfm"))[0].astype(np.float64)
               for s in man["seeds"][h] if os.path.exists(os.path.join(REFS, f"{h}-seed{s}.pfm"))]
        halves[h] = (sum(ims) / len(ims), len(ims))
    (A, na), (B, nb) = halves["A"], halves["B"]
    n = min(na, nb)
    if na != nb:  # use equal sample counts in both halves
        A = sum(metrics.read_image(os.path.join(REFS, f"A-seed{s}.pfm"))[0].astype(np.float64)
                for s in man["seeds"]["A"][:n]) / n
        B = sum(metrics.read_image(os.path.join(REFS, f"B-seed{s}.pfm"))[0].astype(np.float64)
                for s in man["seeds"]["B"][:n]) / n
    return A, B, 2 * n * man["spp_per_chunk"]


def measure(img, M, noise):
    crop = (slice(S.Y0, S.Y1), slice(S.X0, S.X1))
    s = S._structure(img)[0]
    c = metrics.compare_images(img[crop].astype(np.float32), M[crop].astype(np.float32), "linear")
    f = metrics.compare_images(img.astype(np.float32), M.astype(np.float32), "linear")
    s.update({"falls_rmse": c["rmse_linear"], "falls_rmse_noise_corrected": float(np.sqrt(max(c["rmse_linear"] ** 2 - noise ** 2, 0))),
              "falls_psnr_db": c["psnr_db"], "falls_ssim_luma": c["ssim"]["luma"],
              "falls_relative_error": c["relative_error"], "frame_psnr_db": f["psnr_db"], "frame_ssim_luma": f["ssim"]["luma"]})
    return s


def main(argv):
    quick = "--quick" in argv
    os.makedirs(OUT, exist_ok=True)
    infos = {}
    for name in VARIANTS:
        if quick and name not in (MAIN, "octave-4"):
            continue
        infos[name] = run(name, 5 if (name == MAIN and not quick) else 1)
    A, B, spp = reference()
    M = (A + B) / 2
    crop = (slice(S.Y0, S.Y1), slice(S.X0, S.X1))
    noise = float(np.sqrt(((A - B)[crop] ** 2).mean()) / 2)
    res = {"reference_spp": spp, "reference_noise_rms_falls": noise,
           "reference_half_psnr_db": metrics.compare_images(A.astype(np.float32), B.astype(np.float32), "linear")["psnr_db"],
           "reference": S._structure(M)[0], "variants": {}}
    for name, info in infos.items():
        img = metrics.read_image(os.path.join(OUT, name + ".pfm"))[0].astype(np.float64)
        res["variants"][name] = {"metrics": measure(img, M, noise), "cost_cloud_cpu_1_thread": info}
    for name, src in (("raster-current", "port-current"), ("raster-candidate", "port-candidate")):
        res["variants"][name] = {"metrics": measure(S.down2(S.load(src)), M, noise)}
    # Closer than the raster candidate on which metrics?
    ref = res["reference"]
    mv, rc = res["variants"][MAIN]["metrics"], res["variants"]["raster-candidate"]["metrics"]
    res["main_vs_raster_candidate"] = {k: ("volume" if abs(mv[k] - ref[k]) < abs(rc[k] - ref[k]) else "raster")
                                      for k in ref}
    # Operation counts of the engine form (estimated GPU work per frame, not a timing).
    info = infos[MAIN]
    dims = [int(np.ceil((hi - lo) / (2 * info["voxel_m"]))) + 1 for lo, hi in ((4.85, 9.15), (-.02, 3.9), (11.3, 14.44))]
    coarse = int(np.prod(dims))
    res["engine_form_op_counts_estimated"] = {
        "fine_cells": info["cells"], "coarse_cells": coarse,
        "directional_tau_density_fetches": coarse * info["dir_steps_per_coarse_cell"],
        "sun_tau_density_fetches": info["cells"] * info["sun_steps_per_cell"],
        "source_build_tau_fetches": info["cells"] * 26,
        "march_fetches_per_ray": info["march_steps_per_ray"] * 2,
        "note": "density and RGB source can share one RGBA16F 3D texture (1 fetch per step). Counts for this "
                "fixture's 4.3 x 3.9 x 3.1 m box; per frame for a moving sheet."}
    print(json.dumps(res, indent=1))
    plot(res)
    previews()
    if not quick:
        write(res)
    return res


def plot(res):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    A, B, _ = reference()
    M = (A + B) / 2
    fig, ax = plt.subplots(1, 2, figsize=(12, 4), dpi=80)
    colors = {"reference": "#222222", MAIN: "#2f6fb0", "octave-8": "#d69a2d", "raster-candidate": "#7b3fb0",
              "raster-current": "#c0504d"}
    imgs = {"reference": M}
    for k in (MAIN, "octave-8"):
        p = os.path.join(OUT, k + ".pfm")
        if os.path.exists(p):
            imgs[k] = metrics.read_image(p)[0].astype(np.float64)
    imgs["raster-candidate"] = S.down2(S.load("port-candidate"))
    imgs["raster-current"] = S.down2(S.load("port-current"))
    for k, im in imgs.items():
        lum = im @ S.LUMA
        ax[0].plot(lum[S.Y0:S.Y1, S.X0:S.X1].mean(axis=1), np.arange(S.Y0, S.Y1), color=colors[k], label=k)
        _, prof = S.column_ridge(lum)
        ax[1].plot(prof, color=colors[k], label=k)
    ax[0].invert_yaxis()
    ax[0].set_title("Row-mean luminance in the falls (reference %d spp)" % res["reference_spp"])
    ax[0].set_xlabel("linear luminance")
    ax[1].set_title("Column-mean luminance")
    for a in ax:
        a.grid(alpha=.3)
        a.legend(fontsize=8)
    fig.tight_layout()
    fig.savefig(os.path.join(HERE, "plots", "volume-profiles.png"))
    plt.close(fig)


def previews():
    from PIL import Image
    for name, tag in ((MAIN, "volume-diffusion"), ("octave-8", "volume-octave8")):
        p = os.path.join(OUT, name + ".png")
        if os.path.exists(p):
            Image.open(p).crop((48, 0, 208, 144)).resize((320, 288), Image.NEAREST).save(
                os.path.join(HERE, "plots", f"{tag}.png"), optimize=True)


def write(res):
    import evidence_util
    v = res["variants"]
    m, o, rc, cu = (v[MAIN]["metrics"], v["octave-8"]["metrics"], v["raster-candidate"]["metrics"],
                    v["raster-current"]["metrics"])
    ref = res["reference"]
    worse = [k for k, w in res["main_vs_raster_candidate"].items() if w == "raster"]
    t = v[MAIN]["cost_cloud_cpu_1_thread"]
    summ = ("Volume pass prototype (normalised-diffusion multiple scattering + exact unscattered term, 26-direction "
            "optical depth, 4 cm source grid) vs the %d spp ebref reference (a hypothesized model): falls RMSE %.3f "
            "(raster candidate %.3f, current %.3f; Wrenninge octaves N=8 %.3f), band means top/middle/bottom "
            "%.3f/%.3f/%.3f vs reference %.3f/%.3f/%.3f, gradient anisotropy %.2f (ref %.2f). Farther than the raster "
            "candidate on: %s. Cost on one cloud CPU core: %.1f s per 256x144 frame (median of 5), not a GPU time." % (
                res["reference_spp"], m["falls_rmse"], rc["falls_rmse"], cu["falls_rmse"], o["falls_rmse"],
                m["top_mean_luma"], m["middle_mean_luma"], m["bottom_mean_luma"], ref["top_mean_luma"],
                ref["middle_mean_luma"], ref["bottom_mean_luma"], m["gradient_anisotropy"], ref["gradient_anisotropy"],
                ", ".join(worse) or "none", t["wall_s"]["median"]))
    rel = "native/CloudResearch/Simulation/waterfall/plots/"
    evidence_util.write(
        "realism-falls-volume-001", "Volumetric falls and spray: real-time-style volume pass vs reference", "measured",
        summ, "python3 native/CloudResearch/Simulation/waterfall/volume_study.py", res,
        images=[rel + "volume-profiles.png", rel + "volume-diffusion.png", rel + "volume-octave8.png",
                rel + "sheet-reference.png"],
        baseline="realism-waterfall-sheet-002",
        notes="The prototype uses the same density field as the reference (sheet_model.h through falls_field.h), so "
              "this measures the lighting approximation only; an engine version must build the density from the "
              "Cascade/Life flow (hypothesized to match ridge-core.patch). Wrenninge-style octaves (a=b=c=1/2, as "
              "published) are kept as a failed variant: the sheet is optically thick (tau ~ 20-45) and almost "
              "conservative (albedo 0.9996) with g=.85, so single and octave scattering lose most of the light "
              "(falls ~5-25%% of the reference brightness). The diffusion weights D=1/(2/3+(1-g)tau) per direction, "
              "normalised, reproduce the two-stream linear interior profile of a conservative slab with the standard "
              "2/3 extrapolation distance; nothing was fitted to the reference. Absorption inside the field is "
              "ignored (albedo 0.9996). The sun is behind the cliff for most of the sheet. Timing: single-thread "
              "cloud CPU, whole frame including per-frame grid builds; GPU cost requires-apple-silicon "
              "(MacValidation/stages/realism/60-falls-volume.sh).")


if __name__ == "__main__":
    main(sys.argv[1:])
