#!/usr/bin/env python3
"""Cinematography audit of the Expedition camera (native/Phase6731/Lab/Expedition.swift, ported
line by line below): per-frame velocity, acceleration and jerk of the eye and of the view
direction, lens and focus rates, depth of field against thin-lens optics and the film's
aperture sampling, and what can be said about exposure across cuts. Writes plots and
Evidence/realism-camera-001.

Usage: python3 camera_audit.py [--no-evidence]
"""
import json
import math
import os
import subprocess
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "Experiments", "realism"))
OUT = os.path.join(ROOT, "Experiments", "realism", "out", "camera")
TERRAIN = os.path.join(ROOT, "Experiments", "realism", "out", "bin", "terrain")
ASSETS = os.path.join(ROOT, "Geometry", "out", "assets")
FPS = 24.0
CUTS = [0, 192, 384, 576, 768, 960, 1152, 1320, 1440]
TRAILS = ["Cloud", "Canopy", "Branches", "Dew", "River", "Dive", "Flight", "Sunset"]
# Historical film samples per shot (Evidence/lab-hist-filmstaya1 shot_spp): film passes = aperture samples.
SPP = [8, 8, 10, 44, 10, 10, 12, 9]


def ground_line(x, z0, dz, n):
    """groundY along a line of constant x, through the production Scene.cpp (terrain tool)."""
    os.makedirs(OUT, exist_ok=True)
    p = os.path.join(OUT, f"line-{x}-{z0}.f32")
    if not os.path.exists(TERRAIN):
        subprocess.run([os.path.join(ROOT, "Simulation", "terrain", "build.sh")], check=True, capture_output=True)
    subprocess.run([TERRAIN, "dump", p, str(x), str(z0), str(dz), "1", str(n), ASSETS], check=True, capture_output=True)
    return np.fromfile(p, dtype=np.float32).astype(np.float64)


def smooth(t):
    return t * t * (3 - 2 * t)


def length(shot):
    return CUTS[shot + 1] - CUTS[shot]


def expedition(shot, frame, insert=False, g=None, fix=False):
    """Port of expedition(); fix=True applies Simulation/camera/expedition-smooth.patch."""
    t = frame / (length(shot) - 1)
    lens, aperture, focus = 2.05, 0.0, 64.0
    V = lambda *a: np.array(a, dtype=np.float64)
    ss = (lambda x: x * x * x * (x * (6 * x - 15) + 10)) if fix else smooth
    if shot == 0:
        o, l = V(-19 + 11 * t, 46 - 24 * t, -35 + 16 * t), V(4, 6 + 9 * t, 39 + 4 * t)
    elif shot == 1:
        o, l = V(-8 - 4 * t, 19 - 8 * t, -15 + 19 * t), V(-5, 7, 29)
    elif shot == 2:
        o, l = V(-12 + .45 * math.sin(t * 3), 6.8 + .65 * t, 5 + 7 * t), V(-9, 6.3, 24 + 5 * t)
        lens, focus, aperture = 2.18, 11.0, .009
    elif shot == 3:
        y = g["shot3"]
        o, l = V(-6.14 + .28 * t, y + .39 + .09 * t, -.74 + .08 * t), V(-5.95 + .06 * t, y + .46, .07)
        lens, focus, aperture = 2.45, .57 + .34 * smooth(t), .008
    elif shot == 4:
        o, l = V(-.3 + 4.3 * t, .97 - .48 * t, .1 + 3.8 * t), V(4.5 + 1.6 * t, .03, 5 + 3.5 * t)
    elif shot == 5:
        a = min(1, max(0, (t - .46) * 3.7))
        y = 1.45 - 2.02 * ss(a)
        o, l = V(7.09 + .34 * t, y, 7.1 + 3.24 * t), V(7.1, y + .2 - .34 * t, 14)
        lens = 1.84
    elif shot == 6:
        o, l = V(-6 + 6 * t, 11.65 + 5 * t, -2 + 1.6 * t), V(-4.5 + 10 * t, 12.9 + 4.4 * t, 6)
        lens = 2.55
    else:
        o, l = V(-2 - 8 * t, 12 + 12 * t, -7 - 15 * t), V(4, 15, 47)
        lens = 2.2 - .35 * t
    if insert:
        if shot == 2:
            z = 11.5 + 2 * t
            ka, kb = ("ins2a_s", "ins2b_s") if fix else ("ins2a", "ins2b")
            o, l = V(-10, g[ka][frame] + .42, z), V(-9.5, g[kb][frame] + .28, z + 2)
            lens, focus = 1.65, 1.65
        elif shot == 3:
            lens = 4.0
            r = min(1, max(0, (t - .44) * 8.3))
            focus = .57 + .34 * (ss(r) if fix else r)
        elif shot == 4:
            o, l, lens = V(3.1 + t, .44, 3.94), V(3.98, .16, 5.25), 2.65
        elif shot == 5:
            if frame < 120:
                o, l, lens = V(6.6 + t, 1.45, 13.86), V(7.2, 1.0, 10.8), 1.35
            else:
                o, l, lens = V(7.1, -.49, 9.3 + t), V(7.7, -.45, 12), 2.5
    return o, l, lens, focus, aperture


def derivs(x):
    """Per-second derivatives by central differences at 24 fps (x: frames x dims)."""
    v = np.gradient(x, 1 / FPS, axis=0)
    a = np.gradient(v, 1 / FPS, axis=0)
    j = np.gradient(a, 1 / FPS, axis=0)
    return v, a, j


def audit(insert, g, fix=False):
    shots = []
    for s in range(8):
        n = length(s)
        rows = [expedition(s, f, insert, g, fix) for f in range(n)]
        o = np.array([r[0] for r in rows])
        fwd = np.array([(r[1] - r[0]) / np.linalg.norm(r[1] - r[0]) for r in rows])
        lens = np.array([r[2] for r in rows])
        focus = np.array([r[3] for r in rows])
        ap = rows[0][4]
        # EB_INSERT Dive switches setup at frame 120: an unlisted cut inside the shot. Differentiate
        # each setup separately so the jump is reported as a cut, not as motion.
        segs = [(0, 120), (120, n)] if (insert and s == 5) else [(0, n)]
        parts = [derivs(o[a0:b0]) for a0, b0 in segs]
        v, a, j = (np.concatenate([p[k] for p in parts]) for k in range(3))
        keep = np.zeros(n, dtype=bool)
        for a0, b0 in segs:
            keep[a0 + 2:b0 - 2] = True
        # Angular rate of the view direction (deg/s) and its derivative.
        ang = np.degrees(np.arccos(np.clip((fwd[1:] * fwd[:-1]).sum(1), -1, 1))) * FPS
        ang = np.concatenate([[ang[0]], ang])
        for a0, b0 in segs[1:]:
            ang[a0] = ang[a0 + 1]  # the in-shot cut is not a pan
        angacc = np.gradient(ang, 1 / FPS)
        fov = np.degrees(2 * np.arctan(1 / lens))
        sp = np.linalg.norm(v, axis=1)
        acc = np.linalg.norm(a, axis=1)
        jerk = np.linalg.norm(j, axis=1)
        inner = keep  # one-sided differences at the shot (setup) ends are not motion
        shots.append({
            "shot": s, "trail": TRAILS[s], "frames": n,
            "speed_m_s": {"mean": float(sp.mean()), "max": float(sp.max())},
            "accel_m_s2_max": float(acc[inner].max()), "jerk_m_s3_max": float(jerk[inner].max()),
            "jerk_m_s3_p99": float(np.percentile(jerk[inner], 99)),
            "jerk_peak_frame": int(np.argmax(jerk[inner]) + 2),
            "view_rate_deg_s": {"mean": float(ang.mean()), "max": float(ang.max())},
            "view_accel_deg_s2_max": float(np.abs(angacc[inner]).max()),
            "fov_deg": [float(fov.min()), float(fov.max())],
            "fov_rate_deg_s_max": float(np.abs(np.gradient(fov, 1 / FPS)).max()),
            "focus_m": [float(focus.min()), float(focus.max())],
            "focus_rate_dioptre_s_max": float(np.abs(np.gradient(1 / focus, 1 / FPS)).max()),
            "focus_accel_dioptre_s2_max": float(np.abs(np.gradient(np.gradient(1 / focus, 1 / FPS), 1 / FPS))[inner].max()),
            "in_shot_cuts_at_frame": [a0 for a0, _ in segs[1:]],
            "aperture_radius_m": ap, "_series": {"speed": sp, "acc": acc, "jerk": jerk, "ang": ang, "focus": focus,
                                                  "lens": lens, "o": o, "fwd": fwd}})
    cuts = []
    for s in range(7):
        a, b = shots[s]["_series"], shots[s + 1]["_series"]
        cuts.append({"cut": f"{TRAILS[s]}->{TRAILS[s + 1]}", "frame": CUTS[s + 1],
                     "speed_before_after_m_s": [float(a["speed"][-1]), float(b["speed"][0])],
                     "view_change_deg": float(np.degrees(np.arccos(np.clip(a["fwd"][-1] @ b["fwd"][0], -1, 1)))),
                     "eye_jump_m": float(np.linalg.norm(a["o"][-1] - b["o"][0]))})
    return shots, cuts


def dof(shots, insert):
    """Thin lens vs the engine's eye-shift/shear model, per shot with an aperture.
    Engine (Renderer.swift): blur radius in NDC half-height units = a * lens * |1/z - 1/s|. A thin lens of
    focal length f gives a * lens * |1/z - 1/s| * s / (s - f) on the same sensor; f follows from the FOV
    and an assumed sensor height (full frame 24 mm, Super 35 18.7 mm). Aperture samples: the film
    accumulates N eye positions (Vogel spiral), so a blur disc of diameter D px holds N discrete copies
    spaced ~ D / sqrt(N) px."""
    out = []
    for sh in shots:
        a = sh["aperture_radius_m"]
        if a <= 0:
            continue
        lens = float(sh["_series"]["lens"].mean())
        for s in (sh["focus_m"][0], sh["focus_m"][1]):
            row = {"shot": sh["trail"], "insert": insert, "lens": lens, "focus_m": s, "aperture_radius_m": a}
            for name, hs in (("full_frame", .024), ("super35", .0187)):
                f = hs / 2 * lens
                row[name] = {"focal_mm": 1e3 * f, "f_number": f / (2 * a),
                             "thin_lens_over_engine_blur": s / (s - f)}
            n = SPP[TRAILS.index(sh["trail"])]
            for zname, z in (("background_inf", float("inf")), ("2x_focus", 2 * s), ("half_focus", s / 2)):
                c = a * lens * abs((0 if math.isinf(z) else 1 / z) - 1 / s)  # NDC half-height units
                d = 2 * c * 1080  # diameter in pixels at 3840x2160
                row[zname] = {"blur_diameter_px_4k": d, "aperture_samples": n,
                              "sample_spacing_px": d / math.sqrt(n)}
            out.append(row)
    return out


def plot(prod, ins, fixed, path):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    fig, ax = plt.subplots(2, 2, figsize=(15, 8), dpi=80)
    for shots, ls, name in ((prod, "-", "production"), (ins, ":", "EB_INSERT")):
        off = 0
        for sh in shots:
            fr = np.arange(sh["frames"]) + CUTS[sh["shot"]]
            S = sh["_series"]
            ax[0, 0].plot(fr, S["speed"], ls, color="C%d" % sh["shot"])
            ax[0, 1].semilogy(fr[2:-2], np.maximum(S["jerk"][2:-2], 1e-3), ls, color="C%d" % sh["shot"])
            ax[1, 0].plot(fr, S["ang"], ls, color="C%d" % sh["shot"])
            ax[1, 1].plot(fr, 1 / S["focus"], ls, color="C%d" % sh["shot"])
    for sh in fixed:
        if sh["shot"] == 5:
            fr = np.arange(sh["frames"]) + CUTS[5]
            ax[0, 1].semilogy(fr[2:-2], np.maximum(sh["_series"]["jerk"][2:-2], 1e-3), "--", color="k",
                              label="shot 5 with smootherstep (patch)")
    for a, t, y in ((ax[0, 0], "Eye speed (solid: production, dotted: EB_INSERT)", "m/s"),
                    (ax[0, 1], "Eye jerk |d3x/dt3|", "m/s^3"), (ax[1, 0], "View direction rate", "deg/s"),
                    (ax[1, 1], "Focus (dioptres)", "1/m")):
        a.set_title(t)
        a.set_ylabel(y)
        a.set_xlabel("film frame (24 fps)")
        for c in CUTS[1:-1]:
            a.axvline(c, color="#999", lw=.6)
        a.grid(alpha=.3)
    ax[0, 1].legend(fontsize=8)
    fig.tight_layout()
    fig.savefig(path)
    plt.close(fig)


def strip(shots):
    return [{k: v for k, v in s.items() if k != "_series"} for s in shots]


def main(argv):
    n2 = length(2)
    g = {"shot3": float(ground_line(-6, 0, 1, 1)[0]),
         "ins2a": ground_line(-10, 11.5, 2 / (n2 - 1), n2), "ins2b": ground_line(-9.5, 13.5, 2 / (n2 - 1), n2)}
    # Candidate: a camera rig does not follow 1 m ground relief; average groundY over +-0.5 m along the path.
    offs = (-.5, -.25, 0, .25, .5)
    g["ins2a_s"] = np.mean([ground_line(-10, 11.5 + d, 2 / (n2 - 1), n2) for d in offs], axis=0)
    g["ins2b_s"] = np.mean([ground_line(-9.5, 13.5 + d, 2 / (n2 - 1), n2) for d in offs], axis=0)
    prod, pc = audit(False, g)
    ins, ic = audit(True, g)
    fixp, _ = audit(False, g, fix=True)
    fixi, _ = audit(True, g, fix=True)
    res = {"fps": FPS, "production": {"shots": strip(prod), "cuts": pc},
           "insert": {"shots": strip(ins), "cuts": ic},
           "candidate_fix": {"production_shot5": strip(fixp)[5], "insert_shot3": strip(fixi)[3],
                             "insert_shot2": strip(fixi)[2]},
           "dof": dof(prod, False) + dof(ins, True),
           "exposure": {"engine": "fixed EXPOSURE 2.1 for every shot (River.metal), vignette 1 - .42 |uv|^2, AgX "
                                  "(Study.metal); no per-shot exposure and no adaptation",
                        "measurable_here": False,
                        "reason": "no rendered frames of the 1,440-frame film are committed and Metal is unavailable; "
                                  "MacValidation/stages/realism/80-camera.sh renders the frames on both sides of each "
                                  "cut and measures log-average luminance jumps (requires-apple-silicon)"}}
    plot(prod, ins, fixp, os.path.join(HERE, "plots", "camera-motion.png"))
    print(json.dumps(res, indent=1, default=float))
    if "--no-evidence" not in argv:
        write(res)
    return res


def write(res):
    import evidence_util
    P = {s["trail"]: s for s in res["production"]["shots"]}
    I = {s["trail"]: s for s in res["insert"]["shots"]}
    fx = res["candidate_fix"]
    lup = [d for d in res["dof"] if d["shot"] == "Dew" and not d["insert"]][0]
    lupi = [d for d in res["dof"] if d["shot"] == "Dew" and d["insert"]][0]
    b2, b2f = I["Branches"], fx["insert_shot2"]
    summ = ("EB_INSERT Branches follows the ground 0.42 m up, so 1 m ground relief shakes it: jerk %.0f m/s^3, view "
            "acceleration %.0f deg/s^2; averaging groundY over +-0.5 m gives %.0f and %.0f. EB_INSERT Dive holds an "
            "unlisted cut at its frame 120. " % (b2["jerk_m_s3_max"], b2["view_accel_deg_s2_max"],
                                                    b2f["jerk_m_s3_max"], b2f["view_accel_deg_s2_max"]) +
            "Camera paths are linear in time within each shot except Branches (sine sway) and Dive (smoothstep "
            "descent). Dive's descent starts and stops with a jerk step of %.1f m/s^3 (p99 %.2f); smootherstep makes jerk "
            "continuous and lowers its peak to %.2f. EB_INSERT Dew racks focus with a linear ramp (a velocity step: "
            "%.0f dioptre/s^2 in one frame), %.0f with smootherstep. DOF: the eye-shift/shear model is a thin lens without the "
            "s/(s-f) term: at the 0.57 m lupine focus it under-blurs by %.1f%% (full-frame-equivalent f %.0f mm, "
            "f/%.1f), %.1f%% with the 4.0 insert lens. Lupine background blur is %.0f px wide at 4K with %d aperture "
            "samples: discrete copies %.0f px apart. Exposure across cuts is not measurable here (fixed exposure, no "
            "frames; stage 80)." % (
                P["Dive"]["jerk_m_s3_max"], P["Dive"]["jerk_m_s3_p99"], fx["production_shot5"]["jerk_m_s3_max"],
                I["Dew"]["focus_accel_dioptre_s2_max"], fx["insert_shot3"]["focus_accel_dioptre_s2_max"],
                100 * (lup["full_frame"]["thin_lens_over_engine_blur"] - 1), lup["full_frame"]["focal_mm"],
                lup["full_frame"]["f_number"], 100 * (lupi["full_frame"]["thin_lens_over_engine_blur"] - 1),
                lup["background_inf"]["blur_diameter_px_4k"], lup["background_inf"]["aperture_samples"],
                lup["background_inf"]["sample_spacing_px"]))
    evidence_util.write("realism-camera-001", "Cinematography audit: camera motion, depth of field, exposure",
                        "measured", summ, "python3 native/CloudResearch/Simulation/camera/camera_audit.py", res,
                        images=["native/CloudResearch/Simulation/camera/plots/camera-motion.png"],
                        notes="Port of Expedition.swift checked frame by frame in test_camera.py (only shot 3 and the "
                              "EB_INSERT shot 2 call groundY, taken from the production Scene.cpp). Derivatives are "
                              "central differences at 24 fps; the two frames at each end of a shot are excluded from "
                              "acceleration/jerk maxima. Sensor sizes are assumptions (the engine has no sensor); f "
                              "and N are equivalents. The Swift patch Simulation/camera/expedition-smooth.patch is "
                              "not compiled here (no Swift toolchain; requires-apple-silicon).")


if __name__ == "__main__":
    main(sys.argv[1:])
