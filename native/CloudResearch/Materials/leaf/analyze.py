#!/usr/bin/env python3
"""Leaf transmission/backlight: ebref lamina reference vs the engine's leaf rules (Valley raster and
Transport path tracer) and a candidate; writes a plot and Evidence/realism-leaf-001.

Usage: python3 analyze.py [--skip-render]
"""
import json
import os
import subprocess
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "Experiments", "realism"))
OUT = os.path.join(ROOT, "Experiments", "realism", "out", "leaf")
BIN = os.path.join(ROOT, "Experiments", "realism", "out", "bin", "leaf")
TAU_S = "7"  # chosen by a scan (4, 6, 7, 8, 16, 32) so that green R/T matches the target ratio 1.25


def render():
    os.makedirs(OUT, exist_ok=True)
    env = {**os.environ, "EB_LEAF_TAUS": TAU_S}
    t0 = time.perf_counter()
    subprocess.run(["taskset", "-c", "0,1", BIN, "calibrate", os.path.join(OUT, "calibrate.json"), "2"], check=True,
                   capture_output=True, env=env)
    t1 = time.perf_counter()
    cal = json.load(open(os.path.join(OUT, "calibrate.json")))
    sa = ",".join("%.6f" % x for x in cal["sigma_a_optical_thickness"])
    subprocess.run(["taskset", "-c", "0,1", BIN, "bsdf", sa, os.path.join(OUT, "bsdf.json"), "2", "20000"], check=True,
                   capture_output=True, env=env)
    return {"calibrate_s": t1 - t0, "bsdf_s": time.perf_counter() - t1, "threads": 2}


def model(a, mui, muo):
    G = a + 2 * (1 - a) / 3
    return (a + (1 - a) * mui) * (a + (1 - a) * muo) * mui / (np.pi * G)


def analyse():
    cal = json.load(open(os.path.join(OUT, "calibrate.json")))
    d = json.load(open(os.path.join(OUT, "bsdf.json")))
    rows = d["rows"]
    base, through = np.array(d["valley_base"]), np.array(d["valley_through"])
    back = [r for r in rows if r["lit"] == "back"]
    mui = np.array([np.cos(np.radians(r["theta_i"])) for r in back])
    muo = np.array([np.cos(np.radians(r["theta_o"])) for r in back])
    ref = np.array([r["ref"] for r in back])
    val = np.array([r["valley"] for r in back])
    tra = np.array([r["transport"] for r in back])
    # Candidate angular factor: fit a (shared) and T (per channel) on theta_i = 0 only; theta_i = 45, 70
    # are held out to test the reciprocal separable form.
    fit = mui > .99
    best = None
    for a in np.linspace(0.0, 1.0, 101):
        m = model(a, mui[fit], muo[fit])
        T = (ref[fit] * m[:, None]).sum(0) / (m[:, None] ** 2).sum(0)
        err = ((ref[fit] - m[:, None] * T) ** 2).sum()
        if best is None or err < best[0]:
            best = (err, a, T)
    _, a, Tfit = best
    cand = model(a, mui, muo)[:, None] * np.array(cal["T_hem"])  # candidate uses the reference's T_hem
    out = {"reference_model": {k: cal[k] for k in ("thickness_m", "ior", "tau_s", "g", "sigma_a_optical_thickness",
                                                    "sun_disc_deg")},
           "hemispherical": {
               "reference_T": cal["T_hem"], "reference_R": cal["R_hem"], "target_T": cal["target_T"],
               "target_R": cal["target_R"], "valley_T_through": through.tolist(), "valley_R_base": base.tolist(),
               "transport_T": (base * np.array([.54, .38, .12])).tolist(), "transport_R": (base * .68).tolist()},
           "candidate_angular_a": float(a), "candidate_fit_T_theta0": Tfit.tolist()}
    hem = out["hemispherical"]
    out["T_ratio_to_reference"] = {k: (np.array(hem[k]) / np.array(cal["T_hem"])).tolist()
                                   for k in ("valley_T_through", "transport_T")}
    out["valley_over_transport_T"] = (through / (base * np.array([.54, .38, .12]))).tolist()
    chroma = lambda c: [float(c[0] / c[1]), float(c[2] / c[1])]
    out["transmitted_chroma_R_over_G_B_over_G"] = {"reference": chroma(np.array(cal["T_hem"])), "valley": chroma(through),
                                                    "transport": chroma(base * np.array([.54, .38, .12]))}
    per = {}
    for ti in (0, 45, 70):
        sel = np.array([r["theta_i"] == ti for r in back])
        g = 1
        o = muo[sel]
        rr = ref[sel][:, g]
        shape = lambda x: float(x[np.argmin(np.abs(o - np.cos(np.radians(80))))] / x[o > .95].mean())
        per[str(ti)] = {
            "luma_rel_rmse": {k: float(np.sqrt((((v[sel] - ref[sel]) @ [.2126, .7152, .0722]) ** 2).mean()) /
                                       (ref[sel] @ [.2126, .7152, .0722]).mean())
                              for k, v in (("valley", val), ("transport", tra), ("candidate", cand))},
            "grazing_80_over_normal_G": {"reference": shape(rr), "valley": shape(val[sel][:, g]),
                                         "transport": shape(tra[sel][:, g]), "candidate": shape(cand[sel][:, g])},
            "mean_G": {"reference": float(rr.mean()), "valley": float(val[sel][:, g].mean()),
                       "transport": float(tra[sel][:, g].mean()), "candidate": float(cand[sel][:, g].mean())},
            "held_out": ti != 0}
    out["backlit"] = per
    # Front-lit diffuse reflection (mirror bins of the smooth cuticle excluded).
    fr = [r for r in rows if r["lit"] == "front" and abs(abs(r["theta_o"]) - r["theta_i"]) > 12]
    f_ref = np.array([r["ref"] for r in fr]) @ [.2126, .7152, .0722]
    f_val = np.array([r["valley"] for r in fr]) @ [.2126, .7152, .0722]
    out["frontlit_diffuse_mean_luma"] = {"reference": float(f_ref.mean()), "valley": float(f_val.mean()),
                                         "note": "mirror +-12 deg excluded; the reference cuticle is smooth, the "
                                                 "engine's is rough (GGX .47 + fuzz), so specular shapes differ by design"}
    return out, (back, mui, muo, ref, val, tra, cand)


def plot(data, path):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    back, mui, muo, ref, val, tra, cand = data
    th = np.array([r["theta_o"] for r in back])
    ti = np.array([r["theta_i"] for r in back])
    fig, ax = plt.subplots(1, 3, figsize=(15, 4), dpi=80)
    for k, t in enumerate((0, 45, 70)):
        s = ti == t
        for v, c, n in ((ref, "#222222", "reference (ebref lamina)"), (val, "#c0504d", "Valley raster"),
                        (tra, "#d69a2d", "Transport path tracer"), (cand, "#2f6fb0", "candidate")):
            ax[k].plot(th[s], v[s][:, 1], color=c, label=n, lw=2 if n.startswith("ref") or n == "candidate" else 1.2)
        ax[k].set_title(f"Backlit leaf, sun {t} deg behind: green radiance")
        ax[k].set_xlabel("view angle (deg, + = forward)")
        ax[k].set_ylabel("radiance per unit irradiance")
        ax[k].grid(alpha=.3)
    ax[0].legend(fontsize=8)
    fig.tight_layout()
    fig.savefig(path)
    plt.close(fig)


def main(argv):
    times = None if "--skip-render" in argv else render()
    res, data = analyse()
    res["timing_cloud_cpu"] = times
    print(json.dumps(res, indent=1))
    plot(data, os.path.join(HERE, "plots", "leaf-backlight.png"))
    if "--no-evidence" in argv:
        return res
    import evidence_util
    h = res["hemispherical"]
    b0 = res["backlit"]["0"]
    summ = ("Backlit leaf, ebref lamina (hypothesized: 0.25 mm, n 1.45, scattering thickness 7, g .7, absorption solved "
            "to typical leaf transmittance) vs engine rules: hemispherical green transmittance reference %.3f, Valley "
            "raster (through) %.3f (%.1fx), Transport path tracer (base*.38) %.3f (%.2fx): the two engine rules "
            "differ by %.1fx in green. Transmitted R/G reference %.2f, Valley %.2f, Transport %.2f. Grazing (80 deg) "
            "over normal exit radiance: reference %.2f, Valley %.2f, candidate %.2f. Candidate (reference T, "
            "separable reciprocal angular factor a=%.2f fitted at normal incidence) relative luma RMSE %.2f/%.2f/%.2f "
            "at sun 0/45/70 deg (45 and 70 held out); Valley %.2f/%.2f/%.2f." % (
                h["reference_T"][1], h["valley_T_through"][1], res["T_ratio_to_reference"]["valley_T_through"][1],
                h["transport_T"][1], res["T_ratio_to_reference"]["transport_T"][1], res["valley_over_transport_T"][1],
                res["transmitted_chroma_R_over_G_B_over_G"]["reference"][0],
                res["transmitted_chroma_R_over_G_B_over_G"]["valley"][0],
                res["transmitted_chroma_R_over_G_B_over_G"]["transport"][0],
                b0["grazing_80_over_normal_G"]["reference"], b0["grazing_80_over_normal_G"]["valley"],
                b0["grazing_80_over_normal_G"]["candidate"], res["candidate_angular_a"],
                *[res["backlit"][t]["luma_rel_rmse"]["candidate"] for t in ("0", "45", "70")],
                *[res["backlit"][t]["luma_rel_rmse"]["valley"] for t in ("0", "45", "70")]))
    evidence_util.write(
        "realism-leaf-001", "Leaf transmission and backlight: engine rules vs ebref lamina", "measured", summ,
        "python3 native/CloudResearch/Materials/leaf/analyze.py", res,
        images=["native/CloudResearch/Materials/leaf/plots/leaf-backlight.png"],
        notes="The lamina's optical properties are hypothesized: target RGB transmittance/reflectance integrated by "
              "hand from typical published fresh green leaf spectra (LOPEX/ANGERS-like ranges, not measured here), "
              "scattering thickness chosen by a coarse scan for the green R/T ratio. The engine's through values may "
              "be an art choice (Study C look); this measures their physical plausibility, and the internal mismatch "
              "between the raster and path-traced leaf rules, which needs no hypothesis. Smooth cuticle in the "
              "reference (rough in the engine): front-lit specular shapes are not compared. MC noise: 20000 samples "
              "per angle with an 8 deg sun disc (+-10-20% per bin). Patch: Shaders/Look/leaf-transmission.patch "
              "(not compiled, requires-apple-silicon). Stage: MacValidation/stages/realism/70-leaf.sh.")
    return res


if __name__ == "__main__":
    main(sys.argv[1:])
