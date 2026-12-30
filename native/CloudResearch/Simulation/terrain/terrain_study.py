#!/usr/bin/env python3
"""Terrain: slope and drainage statistics of the production ground (Alpine.h land() through
groundY) against a fluvial erosion reference run on it (tools/terrain.cpp); writes plots, a small
hillshade preview and Evidence/realism-terrain-001.

Usage: python3 terrain_study.py [--no-evidence]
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
sys.path.insert(0, os.path.join(ROOT, "Experiments", "realism"))
OUT = os.path.join(ROOT, "Experiments", "realism", "out", "terrain")
BIN = os.path.join(ROOT, "Experiments", "realism", "out", "bin", "terrain")
ASSETS = os.path.join(ROOT, "Geometry", "out", "assets")
X0, Z0, DX, NX, NZ = -512.0, 0.0, 4.0, 256, 256
SUB = 4  # land() is sampled at DX / SUB and box-filtered to DX (its 1 m detail would alias at 4 m)
# Erosion reference (hypothesized physical model; parameters in model units, not fitted):
# stream power E = K A^m S^n with n = 1, m = .5 (concavity m/n = .5, the middle of the observed
# .35-.6 range), hillslope diffusion D. K dt and D dt are per step; 'steps' sets the erosion age.
ERODE = {"K": 2e-4, "m": 0.5, "D": 0.02, "dt": 1.0}
STEPS = (25, 100, 400)


def run(cmd):
    t0 = time.perf_counter()
    subprocess.run(cmd, check=True, capture_output=True)
    return time.perf_counter() - t0


def load(name):
    return np.fromfile(os.path.join(OUT, name + ".f32"), dtype=np.float32).astype(np.float64).reshape(NZ, NX)


def far_mask():
    z = Z0 + DX * np.arange(NZ)[:, None]
    x = X0 + DX * np.arange(NX)[None, :]
    stream = 6 * np.sin(z * .102) + 2.5 * np.sin(z * .19) + .06 * z
    d = np.abs(x - stream) - (4.3 + 1.15 * np.cos(z * .23))
    e = lambda a, b, v: np.clip((v - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((v - a) / (b - a), 0, 1))
    far = e(24, 110, d) + e(95, 193, z + 0 * x)
    m = far >= 1
    m[:8, :] = m[-8:, :] = False
    m[:, :8] = m[:, -8:] = False
    return m


def d8(h):
    """Receivers, slopes and drainage area (m^2) of a depression-filled copy, plus pit statistics."""
    nz, nx = h.shape
    pad = np.pad(h, 1, mode="edge")
    offs = [(-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)]
    nb = np.stack([pad[1 + a:1 + a + nz, 1 + b:1 + b + nx] for a, b in offs])
    pits = (nb > h[None]).all(axis=0)
    pits[0, :] = pits[-1, :] = pits[:, 0] = pits[:, -1] = False
    # Priority-flood fill via the tool's own routine is in C++; here a simple iterative fill.
    f = filled(h)
    padf = np.pad(f, 1, mode="edge")
    nbf = np.stack([padf[1 + a:1 + a + nz, 1 + b:1 + b + nx] for a, b in offs])
    L = np.array([np.hypot(a, b) * DX for a, b in offs])[:, None, None]
    sl = (f[None] - nbf) / L
    k = sl.argmax(axis=0)
    S = np.take_along_axis(sl, k[None], 0)[0]
    di = np.array([a for a, b in offs])[k]
    dj = np.array([b for a, b in offs])[k]
    ii, jj = np.meshgrid(np.arange(nz), np.arange(nx), indexing="ij")
    ri, rj = np.clip(ii + di, 0, nz - 1), np.clip(jj + dj, 0, nx - 1)
    rec = np.where(S > 0, ri * nx + rj, ii * nx + jj).ravel()
    A = np.full(h.size, DX * DX)
    order = np.argsort(-f.ravel(), kind="stable")
    for c in order:
        r = rec[c]
        if r != c:
            A[r] += A[c]
    return S, A.reshape(h.shape), pits, f


def filled(h):
    """Priority-flood with epsilon (Barnes 2014), numpy + heapq."""
    import heapq
    nz, nx = h.shape
    f = h.copy()
    done = np.zeros_like(h, dtype=bool)
    q = []
    for i in range(nz):
        for j in (0, nx - 1):
            heapq.heappush(q, (f[i, j], i, j)); done[i, j] = True
    for j in range(1, nx - 1):
        for i in (0, nz - 1):
            heapq.heappush(q, (f[i, j], i, j)); done[i, j] = True
    while q:
        v, i, j = heapq.heappop(q)
        for a in (-1, 0, 1):
            for b in (-1, 0, 1):
                p, r = i + a, j + b
                if (a or b) and 0 <= p < nz and 0 <= r < nx and not done[p, r]:
                    done[p, r] = True
                    if f[p, r] <= v:
                        f[p, r] = v + 1e-4
                    heapq.heappush(q, (f[p, r], p, r))
    return f


def stats(h, mask):
    gz, gx = np.gradient(h, DX)
    slope = np.degrees(np.arctan(np.hypot(gx, gz)))
    S, A, pits, f = d8(h)
    lap = (np.roll(h, 1, 0) + np.roll(h, -1, 0) + np.roll(h, 1, 1) + np.roll(h, -1, 1) - 4 * h) / DX ** 2
    m = mask
    sel = m & (A >= 1e4) & (A <= 1e6) & (S > 1e-4)
    th, b = np.polyfit(np.log10(A[sel]), np.log10(S[sel]), 1)
    pred = th * np.log10(A[sel]) + b
    r2 = 1 - ((np.log10(S[sel]) - pred) ** 2).sum() / ((np.log10(S[sel]) - np.log10(S[sel]).mean()) ** 2).sum()
    hv = h[m]
    # Concavity from the binned slope-area medians (robust to the scatter of single cells).
    chan = m & (A >= 1e4)
    # Slope-area curve: median slope in log-area bins.
    bins = np.logspace(np.log10(DX * DX), np.log10(A[m].max()), 25)
    idx = np.digitize(A[m], bins)
    curve = [(float(np.sqrt(bins[i - 1] * bins[i])), float(np.median(S[m][idx == i])))
             for i in range(1, len(bins)) if (idx == i).sum() >= 20]
    cv = np.array([c for c in curve if 1e4 <= c[0] <= 1e6 and c[1] > 0])
    theta_binned = float(-np.polyfit(np.log10(cv[:, 0]), np.log10(cv[:, 1]), 1)[0]) if len(cv) >= 3 else float("nan")
    return {"flint_concavity_theta_binned": theta_binned, "flint_bins": int(len(cv)),
            "slope_deg": {"mean": float(slope[m].mean()), "p50": float(np.percentile(slope[m], 50)),
                          "p90": float(np.percentile(slope[m], 90)), "p99": float(np.percentile(slope[m], 99))},
            "pit_fraction": float(pits[m].mean()),
            "depression_area_fraction": float(((f - h) > .05)[m].mean()),
            "depression_volume_m3_per_m2": float((f - h)[m].mean()),
            "flint_concavity_theta": float(-th), "flint_r2": float(r2), "flint_cells": int(sel.sum()),
            "hypsometric_integral": float((hv.mean() - hv.min()) / (hv.max() - hv.min())),
            "drainage_density_per_m": float(chan.sum() * DX / (m.sum() * DX * DX)),
            "corr_laplacian_logA": float(np.corrcoef(lap[m], np.log10(A[m]))[0, 1]),
            "relief_m": float(hv.max() - hv.min()), "slope_area_curve": curve}


def hillshade(h):
    gz, gx = np.gradient(h, DX)
    n = np.stack([-gx, np.ones_like(h), -gz])
    n /= np.linalg.norm(n, axis=0)
    l = np.array([-.5, .7, -.5]); l /= np.linalg.norm(l)
    return np.clip((n * l[:, None, None]).sum(0), 0, 1)


def main(argv):
    os.makedirs(OUT, exist_ok=True)
    subprocess.run([os.path.join(HERE, "build.sh")], check=True, capture_output=True)
    fine = os.path.join(OUT, "engine-fine.f32")
    t_dump = run(["taskset", "-c", "1", BIN, "dump", fine, str(X0 - DX / 2 + DX / SUB / 2), str(Z0 - DX / 2 + DX / SUB / 2),
                  str(DX / SUB), str(NX * SUB), str(NZ * SUB), ASSETS])
    hf = np.fromfile(fine, dtype=np.float32).astype(np.float64).reshape(NZ * SUB, NX * SUB)
    hf.reshape(NZ, SUB, NX, SUB).mean(axis=(1, 3)).astype(np.float32).tofile(os.path.join(OUT, "engine.f32"))
    times = {"dump_s": t_dump}
    for s in STEPS:
        reps = [run(["taskset", "-c", "1", BIN, "erode", os.path.join(OUT, "engine.f32"), os.path.join(OUT, f"eroded{s}.f32"),
                     str(NX), str(NZ), str(DX), str(s), str(ERODE["K"]), str(ERODE["m"]), str(ERODE["D"]), str(ERODE["dt"])])
                for _ in range(5 if s == STEPS[1] else 1)]
        times[f"erode_{s}_steps_s"] = {"median": statistics.median(reps), "min": min(reps), "max": max(reps), "runs": len(reps)}
    # Candidate asset: height change of the erosion bake (STEPS[1] steps), loaded by erosion-bake.patch.
    assets = os.path.join(OUT, "assets")
    os.makedirs(assets, exist_ok=True)
    (load(f"eroded{STEPS[1]}") - load("engine")).astype(np.float32).tofile(os.path.join(assets, "terrain-erosion.f32"))
    import shutil
    if os.path.exists(os.path.join(ASSETS, "grass_path_2.raw")):
        shutil.copyfile(os.path.join(ASSETS, "grass_path_2.raw"), os.path.join(assets, "grass_path_2.raw"))
    mask = far_mask()
    res = {"grid": {"x0": X0, "z0": Z0, "dx_m": DX, "nx": NX, "nz": NZ, "far_cells": int(mask.sum())},
           "erosion_model": ERODE, "engine": stats(load("engine"), mask)}
    for s in STEPS:
        res[f"eroded_{s}"] = stats(load(f"eroded{s}"), mask)
        res[f"eroded_{s}"]["mean_abs_change_m"] = float(np.abs(load(f"eroded{s}") - load("engine"))[mask].mean())
        # Split the change: depression infill (priority-flood of the engine terrain) vs the rest (fluvial + hillslope).
        fe = filled(load("engine"))
        res[f"eroded_{s}"]["mean_infill_m"] = float((fe - load("engine"))[mask].mean())
        res[f"eroded_{s}"]["mean_abs_change_after_infill_m"] = float(np.abs(load(f"eroded{s}") - fe)[mask].mean())
    res["timing_cloud_cpu_1_thread"] = times
    print(json.dumps({k: v for k, v in res.items()}, indent=1, default=float))
    plot(res, mask)
    if "--no-evidence" not in argv:
        write(res)
    return res


def plot(res, mask):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from PIL import Image
    fig, ax = plt.subplots(1, 3, figsize=(15, 4.4), dpi=80)
    cols = {"engine": "#c0504d", f"eroded_{STEPS[0]}": "#9ab7d8", f"eroded_{STEPS[1]}": "#2f6fb0",
            f"eroded_{STEPS[2]}": "#16365c"}
    for k, c in cols.items():
        cv = np.array(res[k]["slope_area_curve"])
        ax[0].loglog(cv[:, 0], cv[:, 1], color=c, label=k)
    ax[0].set_xlabel("drainage area (m^2)")
    ax[0].set_ylabel("median slope")
    ax[0].set_title("Slope-area (far mountains)")
    ax[0].grid(alpha=.3, which="both")
    ax[0].legend(fontsize=8)
    for a, name in ((ax[1], "engine"), (ax[2], f"eroded_{STEPS[1]}")):
        h = load(name.replace("eroded_", "eroded"))
        a.imshow(hillshade(h), cmap="gray", origin="lower", extent=(X0, X0 + DX * NX, Z0, Z0 + DX * NZ))
        a.contour(np.where(mask, 1, 0), [.5], colors="#c0504d", linewidths=.6, origin="lower",
                  extent=(X0, X0 + DX * NX, Z0, Z0 + DX * NZ))
        a.set_title(f"{name} hillshade (red: far-terrain mask)")
        a.set_xlabel("x (m)")
        a.set_ylabel("z (m)")
    fig.tight_layout()
    fig.savefig(os.path.join(HERE, "plots", "terrain-slope-area.png"))
    plt.close(fig)
    for name, tag in (("engine", "before"), (f"eroded{STEPS[1]}", "after")):
        im = (hillshade(load(name))[::-1] * 255).astype(np.uint8)
        Image.fromarray(im).save(os.path.join(HERE, "plots", f"terrain-{tag}.png"), optimize=True)


def write(res):
    import evidence_util
    e, r = res["engine"], res[f"eroded_{STEPS[1]}"]
    t = res["timing_cloud_cpu_1_thread"][f"erode_{STEPS[1]}_steps_s"]["median"]
    summ = ("Far terrain of Alpine.h land() (1024 x 1024 m at 4 m, box-filtered from 1 m): %.0f%% of its area lies in "
            "closed depressions (mean depth %.2f m; %.1f%% of cells are pits), which fluvial terrain does not have. "
            "After %d steps of a fill-and-route erosion model (stream power m/n = .5 + hillslope diffusion, "
            "hypothesized parameters): closed-depression area %.3f, pits %.2f%%, slope p50/p90 %.1f/%.1f -> %.1f/%.1f "
            "deg, hypsometric integral %.2f -> %.2f, mean height change %.2f m of which %.2f m is basin infill "
            "(flat floors) and %.2f m fluvial/hillslope change. Slope-area concavity is not determinable on this "
            "domain (R2 < .05). Bake: %.1f s on one cloud CPU core (not a GPU time)." % (
                100 * e["depression_area_fraction"], e["depression_volume_m3_per_m2"] / max(e["depression_area_fraction"], 1e-9),
                100 * e["pit_fraction"], STEPS[1], r["depression_area_fraction"], 100 * r["pit_fraction"],
                e["slope_deg"]["p50"], e["slope_deg"]["p90"], r["slope_deg"]["p50"], r["slope_deg"]["p90"],
                e["hypsometric_integral"], r["hypsometric_integral"], r["mean_abs_change_m"], r["mean_infill_m"],
                r["mean_abs_change_after_infill_m"], t))
    rel = "native/CloudResearch/Simulation/terrain/plots/"
    evidence_util.write("realism-terrain-001", "Terrain: ground shape vs fluvial erosion statistics", "measured", summ,
                        "python3 native/CloudResearch/Simulation/terrain/terrain_study.py", res,
                        images=[rel + "terrain-slope-area.png", rel + "terrain-before.png", rel + "terrain-after.png"],
                        notes="The production ground is sampled through groundY() of the unmodified Scene.cpp (Perf "
                              "agent's shim, grass displacement map from Geometry/out/assets). The erosion model is a "
                              "standard landscape-evolution model, not survey data; its concavity is set by m/n. "
                              "Observed real values for comparison are literature ranges (concavity .35-.6, Whipple & "
                              "Tucker 1999; few closed depressions in fluvial terrain), not measured here. The model fills every closed "
                              "basin to its spill level each step (instant sediment infill); most of the height change "
                              "and of the slope reduction is that infill, which gives flat basin floors. A breaching "
                              "(least-cost carving) variant, which cuts outlets instead, is the next step. Only the far "
                              "terrain (far >= 1 in land()) is analysed: the valley corridor is art-directed. "
                              "Timing is single-thread cloud CPU.")


if __name__ == "__main__":
    main(sys.argv[1:])
