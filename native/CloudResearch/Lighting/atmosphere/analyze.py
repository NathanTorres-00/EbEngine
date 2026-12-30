#!/usr/bin/env python3
"""Atmosphere study: validate the LUT sky/aerial perspective against brute
force and compare with the engine's sky and fog. Writes plots, previews and
Evidence/realism-atmosphere-001.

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
sys.path.insert(0, os.path.join(ROOT, "Experiments", "realism"))
OUT = os.path.join(ROOT, "Experiments", "realism", "out")
BIN = os.path.join(OUT, "bin", "atmos")
VAL = os.path.join(OUT, "atmos-validate.json")
LUMA = np.array([0.2126, 0.7152, 0.0722])


def render():
    runs = []
    for _ in range(5):
        t0 = time.perf_counter()
        subprocess.run(["taskset", "-c", "2,3", BIN, "validate", VAL, "2"], check=True, capture_output=True)
        runs.append(time.perf_counter() - t0)
    t0 = time.perf_counter()
    r = subprocess.run(["taskset", "-c", "2,3", BIN, "images", os.path.join(OUT, "atmos"), "2"], check=True,
                       capture_output=True, text=True)
    return {"validate": {"median_s": statistics.median(runs), "min_s": min(runs), "max_s": max(runs), "runs": 5,
                         "threads": 2},
            "images_s": time.perf_counter() - t0, "images": json.loads(r.stdout)}


def lum(v):
    return float(np.dot(LUMA, v))


def sky_errors(d):
    out = []
    for s in d["sky"]:
        rows = s["directions"]
        rel = lambda a, b: abs(lum(a) - lum(b)) / max(lum(b), 1e-12)
        e_lut_mc = [rel(r["lut"], r["mc"]) for r in rows]
        e_lut_direct = [rel(r["lut"], r["direct"]) for r in rows]
        e_direct_mc = [rel(r["direct"], r["mc"]) for r in rows]
        e_ss = [rel(r["single"], r["single_mc"]) for r in rows]
        chroma = [abs((r["lut"][2] / r["lut"][0]) / (r["mc"][2] / r["mc"][0]) - 1) for r in rows]
        out.append({"sun_elevation_deg": s["sun_elevation_deg"],
                    "lut_vs_mc_rel_luma": {"mean": float(np.mean(e_lut_mc)), "max": float(np.max(e_lut_mc)),
                                           "worst_direction": rows[int(np.argmax(e_lut_mc))]["elev"]},
                    "lut_vs_direct_rel_luma": {"mean": float(np.mean(e_lut_direct)), "max": float(np.max(e_lut_direct))},
                    "direct_vs_mc_rel_luma": {"mean": float(np.mean(e_direct_mc)), "max": float(np.max(e_direct_mc))},
                    "single_vs_single_mc_rel_luma": {"mean": float(np.mean(e_ss)), "max": float(np.max(e_ss))},
                    "lut_vs_mc_blue_over_red_rel": {"mean": float(np.mean(chroma)), "max": float(np.max(chroma))}})
    return out


def engine_vs_physical(d):
    """Sun at 22 deg (the scene's suns[0]). Physical sky scaled to the engine's zenith luminance."""
    s = [x for x in d["sky"] if abs(x["sun_elevation_deg"] - 22) < 1][0]["directions"]
    zen = [r for r in s if r["elev"] == 80 and r["azim"] == 90][0]
    k = lum(zen["engine"]) / lum(zen["mc"])
    def pick(e, a):
        return [r for r in s if r["elev"] == e and r["azim"] == a][0]
    out = {"scale_engine_per_physical": k}
    for e, a, name in ((2, 90, "horizon_side"), (2, 0, "horizon_sun"), (2, 180, "horizon_antisun"),
                       (35, 90, "mid_side"), (80, 90, "zenith")):
        r = pick(e, a)
        out[name] = {"engine": r["engine"], "physical_scaled": [x * k for x in r["mc"]],
                     "engine_b_over_r": r["engine"][2] / r["engine"][0], "physical_b_over_r": r["mc"][2] / r["mc"][0],
                     "luma_ratio_engine_over_physical": lum(r["engine"]) / (k * lum(r["mc"]))}
    return out


def fog_comparison():
    """Extinction per metre near the ground: physics vs the engine's two haze terms."""
    ray = np.array([5.802e-6, 13.558e-6, 33.1e-6])
    mie = 3.996e-6 + 4.40e-6
    phys = ray + mie
    valley = .00095 + .0020 * (.36 + .5)  # Valley.metal veil at y = 0 with mean noise
    river = .011                           # River.metal fog() away from the sun
    dist = np.array([100, 200, 1000, 10000])
    return {"physical_extinction_per_m_rgb": phys.tolist(), "valley_veil_per_m": valley, "river_fog_per_m": river,
            "distances_m": dist.tolist(),
            "physical_T_green": np.exp(-phys[1] * dist).tolist(),
            "valley_T": np.exp(-valley * np.maximum(dist - 4, 0)).tolist(),
            "river_T": np.exp(-river * np.maximum(dist - 1, 0)).tolist(),
            "distance_scale_valley_vs_physical_green": valley / phys[1]}


def aerial(d):
    out = []
    for a in d["aerial"]:
        out.append({"distance_m": a["distance_m"], "azim": a["azim"],
                    "L_rel_err": abs(lum(a["lut_L"]) - lum(a["mc_L"])) / max(lum(a["mc_L"]), 1e-12),
                    "T_abs_err": float(np.max(np.abs(np.array(a["lut_T"]) - np.array(a["exact_T"]))))})
    return out


def plot(d, path):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    fig, ax = plt.subplots(1, 4, figsize=(18, 4), dpi=80)
    for i, s in enumerate(d["sky"]):
        rows = s["directions"]
        for az, ls in ((0, "-"), (90, "--"), (180, ":")):
            rr = [r for r in rows if r["azim"] == az]
            el = [r["elev"] for r in rr]
            ax[i].plot(el, [lum(r["mc"]) for r in rr], "o" + ls, color="#222", ms=3, label=f"MC az {az}")
            ax[i].plot(el, [lum(r["lut"]) for r in rr], ls, color="#2f6fb0", label=f"LUT az {az}")
        ax[i].set_title(f"Sky luminance, sun {s['sun_elevation_deg']:.0f} deg")
        ax[i].set_xlabel("view elevation [deg]")
        ax[i].set_yscale("log")
        ax[i].legend(fontsize=7)
        ax[i].grid(alpha=.3)
    f = fog_comparison()
    dist = np.logspace(1, 4.5, 50)
    phys = np.array(f["physical_extinction_per_m_rgb"])
    ax[3].semilogx(dist, np.exp(-phys[1] * dist), color="#2f6fb0", label="physical clear air (green)")
    ax[3].semilogx(dist, np.exp(-f["valley_veil_per_m"] * np.maximum(dist - 4, 0)), color="#c0504d",
                   label="Valley.metal veil")
    ax[3].semilogx(dist, np.exp(-f["river_fog_per_m"] * np.maximum(dist - 1, 0)), color="#d69a2d", label="River.metal fog()")
    ax[3].set_title("Transmittance vs distance")
    ax[3].set_xlabel("distance [m]")
    ax[3].legend(fontsize=8)
    ax[3].grid(alpha=.3)
    fig.tight_layout()
    fig.savefig(path)
    plt.close(fig)


def previews(dest):
    from PIL import Image
    a = Image.open(os.path.join(OUT, "atmos-engine.png"))
    b = Image.open(os.path.join(OUT, "atmos-lut.png"))
    c = Image.open(os.path.join(OUT, "atmos-mc.png")).resize(a.size, Image.NEAREST)
    a.save(os.path.join(dest, "sky-before.png"), optimize=True)
    b.save(os.path.join(dest, "sky-after.png"), optimize=True)
    c.save(os.path.join(dest, "sky-reference.png"), optimize=True)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--skip-render", action="store_true")
    ap.add_argument("--no-evidence", action="store_true")
    a = ap.parse_args(argv)
    times = None if a.skip_render else render()
    d = json.load(open(VAL))
    res = {"transmittance_lut": d["transmittance_lut"], "sky": sky_errors(d), "aerial": aerial(d),
           "engine_vs_physical_sun22": engine_vs_physical(d), "fog": fog_comparison(), "timing_cloud_cpu": times}
    print(json.dumps(res, indent=1))
    plots = os.path.join(HERE, "plots")
    os.makedirs(plots, exist_ok=True)
    plot(d, os.path.join(plots, "atmosphere-validation.png"))
    previews(plots)
    if not a.no_evidence:
        import evidence_util
        rel = "native/CloudResearch/Lighting/atmosphere/plots/"
        s22 = [s for s in res["sky"] if abs(s["sun_elevation_deg"] - 22) < 1][0]
        ap_err = max(x["L_rel_err"] for x in res["aerial"])
        evidence_util.write(
            "realism-atmosphere-001", "LUT atmosphere (Hillaire 2020) vs brute force, and the engine's sky and haze",
            "measured",
            "CPU LUT sky (transmittance 256x64, multi-scattering 32x32, sky-view 192x108) vs analog Monte Carlo: "
            "sun 22 deg mean/max relative luminance error %.1f%%/%.1f%%; transmittance LUT max abs error %.1e; "
            "aerial perspective in-scatter max error %.1f%% up to 30 km. The engine's valley haze is %.0fx denser "
            "than clear air (scale proxy for a ~200 m set), and its sky is %.2fx more blue/red at the zenith." % (
                100 * s22["lut_vs_mc_rel_luma"]["mean"], 100 * s22["lut_vs_mc_rel_luma"]["max"],
                res["transmittance_lut"]["max_abs_error"], 100 * ap_err,
                res["fog"]["distance_scale_valley_vs_physical_green"],
                res["engine_vs_physical_sun22"]["zenith"]["engine_b_over_r"] /
                res["engine_vs_physical_sun22"]["zenith"]["physical_b_over_r"]),
            "python3 native/CloudResearch/Lighting/atmosphere/analyze.py",
            res,
            images=[rel + "atmosphere-validation.png", rel + "sky-before.png", rel + "sky-after.png",
                    rel + "sky-reference.png"],
            notes="Earth parameters from Hillaire 2020 / Bruneton 2017, camera at 500 m, sun illuminance 1. The MC "
                  "reference uses a hard planet shadow; the LUT a soft one over the sun's diameter (only matters "
                  "below ~1 deg sun elevation). Engine comparison uses the cloud-free part of River.metal sky() and "
                  "scales the physical sky to the engine's zenith luminance; it compares shape and colour, not "
                  "absolute exposure. Metal candidate Lighting/atmosphere/atmosphere.metal is not compiled here "
                  "(requires-apple-silicon: MacValidation/stages/realism/50-atmosphere.sh) and not wired in.")
    return res


if __name__ == "__main__":
    main()
