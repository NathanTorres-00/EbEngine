#!/usr/bin/env python3
"""Waterfall strand look: CPU port of the current look vs the aerated-sheet
candidate vs the volumetric reference (ebref). Measures structure (lateral
spectrum, gradient anisotropy), tone per height band, the lateral (ridge)
profile and linear error against the reference; writes plots, previews and
Evidence/realism-waterfall-sheet-001.

Usage: python3 sheet_study.py [--skip-render] [--spp 64]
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
sys.path.insert(0, os.path.join(ROOT, "Lab"))
sys.path.insert(0, os.path.join(ROOT, "Experiments", "realism"))
import metrics  # noqa: E402

OUT = os.path.join(ROOT, "Experiments", "realism", "out", "falls")
BIN = os.path.join(ROOT, "Experiments", "realism", "out", "bin")
LUMA = np.array([0.2126, 0.7152, 0.0722])
# Falls interior in the 256x144 comparison frame (inside the bank tapers, above
# the pool line). The ports render at 512x288 with 16 film samples and are box
# downsampled 2x2 (64 samples per comparison pixel); the reference renders at
# 256x144 with 256 samples per pixel, which keeps its Monte Carlo noise low.
X0, X1, Y0, Y1 = 75, 181, 14, 123


def run(cmd):
    t0 = time.perf_counter()
    r = subprocess.run(cmd, check=True, capture_output=True, text=True)
    return time.perf_counter() - t0, r.stdout


def down2(a):
    h, w = a.shape[0] // 2 * 2, a.shape[1] // 2 * 2
    return a[:h, :w].reshape(h // 2, 2, w // 2, 2, -1).mean(axis=(1, 3))


def render(spp, reuse_reference=False):
    os.makedirs(OUT, exist_ok=True)
    times = {}
    for name, exe, variant in (("current", "falls_port_current", "current"),
                               ("candidate", "falls_port_ridge", "candidate")):
        runs = [run(["taskset", "-c", "2", os.path.join(BIN, exe), variant, os.path.join(OUT, "port-" + name),
                     "1048", "1"])[0] for _ in range(5)]
        times["port_" + name] = {"median_s": statistics.median(runs), "min_s": min(runs), "max_s": max(runs),
                                 "runs": 5, "threads": 1}
    if reuse_reference and os.path.exists(os.path.join(OUT, "refhalf.log")):
        lines = [l for l in open(os.path.join(OUT, "refhalf.log")) if l.startswith("{")]
        info = json.loads(lines[-1])
        info["note"] = "from refhalf.log of the render reused here (single run)"
        times["reference"] = info
        return times
    wall, out = run(["taskset", "-c", "2,3", os.path.join(BIN, "falls_ref"), os.path.join(OUT, "refhalf"), str(spp), "2",
                     "256", "144"])
    info = json.loads(out.strip().splitlines()[-1])
    info["wall_s"] = wall
    with open(os.path.join(OUT, "refhalf.log"), "w") as f:
        f.write(out)
    times["reference"] = info
    return times


def load(name):
    img, _ = metrics.read_image(os.path.join(OUT, name + ".pfm"))
    return img.astype(np.float64)


def lateral_spectrum(lum):
    """Mean power of row-wise luminance variation in wavelength bands (pixels)."""
    reg = lum[Y0:Y1, X0:X1]
    reg = reg - reg.mean(axis=1, keepdims=True)
    p = np.abs(np.fft.rfft(reg * np.hanning(reg.shape[1]), axis=1)) ** 2
    f = np.fft.rfftfreq(reg.shape[1])  # cycles per pixel
    wl = np.where(f > 0, 1 / np.maximum(f, 1e-9), np.inf)
    tot = p[:, 1:].sum()
    bands = {"lt4px": (wl < 4), "4to16px": (wl >= 4) & (wl < 16), "ge16px": (wl >= 16) & np.isfinite(wl)}
    return {k: float(p[:, m].sum() / tot) for k, m in bands.items()}, f, p.mean(axis=0)


def lateral_spectrum_full(lum):
    reg = lum[2 * Y0:2 * Y1, 2 * X0:2 * X1]
    reg = reg - reg.mean(axis=1, keepdims=True)
    p = np.abs(np.fft.rfft(reg * np.hanning(reg.shape[1]), axis=1)) ** 2
    f = np.fft.rfftfreq(reg.shape[1])
    wl = np.where(f > 0, 1 / np.maximum(f, 1e-9), np.inf)
    tot = p[:, 1:].sum()
    bands = {"lt4px": (wl < 4), "4to16px": (wl >= 4) & (wl < 16), "ge16px": (wl >= 16) & np.isfinite(wl)}
    return {k: float(p[:, m].sum() / tot) for k, m in bands.items()}, f, p.mean(axis=0)


def blur(a, s=1.0):
    k = np.exp(-0.5 * (np.arange(-3, 4) / s) ** 2)
    k /= k.sum()
    a = np.apply_along_axis(lambda r: np.convolve(r, k, mode="same"), 1, a)
    return np.apply_along_axis(lambda c: np.convolve(c, k, mode="same"), 0, a)


def anisotropy(lum):
    """Horizontal over vertical gradient energy after a 1 px Gaussian (vertical
    streaks give large values; isotropic texture or noise gives ~1)."""
    b = blur(lum)[Y0:Y1, X0:X1]
    gx = np.diff(b, axis=1)[:-1, :]
    gy = np.diff(b, axis=0)[:, :-1]
    return float((gx ** 2).mean() / (gy ** 2).mean())


def bands(img):
    out = {}
    h = (Y1 - Y0) // 3
    for i, name in enumerate(("top", "middle", "bottom")):
        reg = img[Y0 + i * h:Y0 + (i + 1) * h, X0:X1]
        lum = reg @ LUMA
        out[name] = {"mean_luma": float(lum.mean()), "std_luma": float(lum.std()),
                     "b_over_r": float(reg[..., 2].mean() / reg[..., 0].mean())}
    return out


def column_ridge(lum):
    prof = lum[Y0:Y1, :].mean(axis=0)
    xs = np.arange(lum.shape[1])
    c = prof[(xs > 118) & (xs < 138)].mean()
    s = prof[((xs > 90) & (xs < 110)) | ((xs > 146) & (xs < 166))].mean()
    return float(c / s - 1), prof


def measure(spp):
    full = {"current": load("port-current"), "candidate": load("port-candidate")}
    imgs = {k: down2(v) for k, v in full.items()}
    imgs["reference"] = load("refhalf")
    res = {}
    ref = imgs["reference"]
    for k, img in imgs.items():
        lum = img @ LUMA
        spec, _, _ = lateral_spectrum(lum)
        reg = lum[Y0:Y1, X0:X1]
        hp = reg - blur(reg, 2.0)
        r = {"lateral_power_share": spec, "gradient_anisotropy": anisotropy(lum), "bands": bands(img),
             "fine_contrast": float(hp.std() / reg.mean()),
             "column_ridge_index": column_ridge(lum)[0]}
        if k != "reference":
            crop = (slice(Y0, Y1), slice(X0, X1))
            cmp = metrics.compare_images(img[crop].astype(np.float32), ref[crop].astype(np.float32), "linear")
            cmpf = metrics.compare_images(img.astype(np.float32), ref.astype(np.float32), "linear")
            r["vs_reference_falls"] = {"psnr_db": cmp["psnr_db"], "rmse_linear": cmp["rmse_linear"],
                                       "ssim_luma": cmp["ssim"]["luma"], "relative_error": cmp["relative_error"],
                                       "peak": cmp["peak"]}
            r["vs_reference_frame"] = {"psnr_db": cmpf["psnr_db"], "ssim_luma": cmpf["ssim"]["luma"]}
            fl = full[k] @ LUMA
            r["full_res_lateral_power_share"], _, _ = lateral_spectrum_full(fl)
        res[k] = r
    return res, imgs


def plot(imgs, path):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    colors = {"current": "#c0504d", "candidate": "#2f6fb0", "reference": "#222222"}
    fig, ax = plt.subplots(1, 3, figsize=(15, 4), dpi=80)
    for k, img in imgs.items():
        lum = img @ LUMA
        _, f, p = lateral_spectrum(lum)
        ax[0].loglog(f[1:], p[1:] / p[1:].sum(), color=colors[k], label=k)
        _, prof = column_ridge(lum)
        ax[1].plot(prof, color=colors[k], label=k)
        ys = np.arange(Y0, Y1)
        ax[2].plot(lum[Y0:Y1, X0:X1].mean(axis=1), ys, color=colors[k], label=k)
    ax[0].set_title("Lateral luminance spectrum in the falls (rows)")
    ax[0].set_xlabel("cycles per pixel (right = finer)")
    ax[0].axvline(1 / 4, color="#888", ls=":", lw=.8)
    ax[1].set_title("Column-mean luminance (central band = ridge)")
    ax[1].set_xlabel("pixel x")
    ax[2].set_title("Row-mean luminance vs height")
    ax[2].invert_yaxis()
    ax[2].set_ylabel("pixel y")
    for a in ax:
        a.legend(fontsize=8)
        a.grid(alpha=.3)
    fig.tight_layout()
    fig.savefig(path)
    plt.close(fig)


def previews(spp, dest):
    from PIL import Image
    for src, tag in (("port-current", "before"), ("port-candidate", "after")):
        im = Image.open(os.path.join(OUT, src + ".png")).crop((96, 0, 416, 288))
        im.save(os.path.join(dest, f"sheet-{tag}.png"), optimize=True)
    im = Image.open(os.path.join(OUT, "refhalf.png")).crop((48, 0, 208, 144)).resize((320, 288), Image.NEAREST)
    im.save(os.path.join(dest, "sheet-reference.png"), optimize=True)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--skip-render", action="store_true")
    ap.add_argument("--spp", type=int, default=256)
    ap.add_argument("--no-evidence", action="store_true")
    ap.add_argument("--reuse-reference", action="store_true", help="re-render the ports only")
    a = ap.parse_args(argv)
    times = None if a.skip_render else render(a.spp, a.reuse_reference)
    res, imgs = measure(a.spp)
    res["timing_cloud_cpu"] = times
    # Monte Carlo noise floor of the reference from an independent seed (if rendered):
    # removes noise from its fine contrast and its sub-4 px power share.
    second = os.path.join(OUT, "refhalf-seed99.pfm")
    if os.path.exists(second):
        b, _ = metrics.read_image(second)
        ra = imgs["reference"]
        la, lb = (ra @ LUMA)[Y0:Y1, X0:X1], (b.astype(np.float64) @ LUMA)[Y0:Y1, X0:X1]
        d = (la - lb) / np.sqrt(2)
        hp_noise = (d - blur(d, 2.0)).std() / la.mean()
        fc = res["reference"]["fine_contrast"]
        pn = np.abs(np.fft.rfft((d - d.mean(axis=1, keepdims=True)) * np.hanning(d.shape[1]), axis=1)) ** 2
        ref = la - la.mean(axis=1, keepdims=True)
        pr = np.abs(np.fft.rfft(ref * np.hanning(ref.shape[1]), axis=1)) ** 2
        f = np.fft.rfftfreq(d.shape[1])
        wl = np.where(f > 0, 1 / np.maximum(f, 1e-9), np.inf)
        m = wl < 4
        clean = np.maximum(pr - pn, 0)
        res["reference"]["noise_floor"] = {
            "fine_contrast_noise": float(hp_noise),
            "fine_contrast_denoised": float(np.sqrt(max(fc ** 2 - hp_noise ** 2, 0))),
            "lt4px_share_denoised": float(clean[:, m].sum() / clean[:, 1:].sum()),
            "seeds": [2027, 99]}
    print(json.dumps(res, indent=1))
    plots = os.path.join(HERE, "plots")
    os.makedirs(plots, exist_ok=True)
    plot(imgs, os.path.join(plots, "sheet-structure.png"))
    previews(a.spp, plots)
    if not a.no_evidence:
        import evidence_util
        rel = "native/CloudResearch/Simulation/waterfall/plots/"
        c, n, r = res["current"], res["candidate"], res["reference"]
        evidence_util.write(
            "realism-waterfall-sheet-001", "Waterfall strand look: current port vs aerated-sheet candidate vs volume reference",
            "measured",
            "Production falls geometry (Scene.cpp life(), unmodified, shim) rasterised with a CPU port of the "
            "Valley.metal cutout shading, against an ebref volumetric aerated sheet with breakup and spray. "
            "At 256x144, share of lateral luminance power below 4 px: current %.2f, candidate %.2f, reference %.2f "
            "(noise removed); "
            "fine contrast (high-pass std / mean) %.3f / %.3f / %.3f (reference noise removed with a second seed: "
            "%.3f). Falls-region linear RMSE vs reference: candidate %.3f, current %.3f; mean luminance of the "
            "middle band %.3f / %.3f / %.3f." % (
                c["lateral_power_share"]["lt4px"], n["lateral_power_share"]["lt4px"],
                r.get("noise_floor", {}).get("lt4px_share_denoised", r["lateral_power_share"]["lt4px"]),
                c["fine_contrast"], n["fine_contrast"], r["fine_contrast"],
                r.get("noise_floor", {}).get("fine_contrast_denoised", float("nan")),
                n["vs_reference_falls"]["rmse_linear"], c["vs_reference_falls"]["rmse_linear"],
                c["bands"]["middle"]["mean_luma"], n["bands"]["middle"]["mean_luma"], r["bands"]["middle"]["mean_luma"]),
            "python3 native/CloudResearch/Simulation/waterfall/sheet_study.py",
            res,
            images=[rel + "sheet-structure.png", rel + "sheet-before.png", rel + "sheet-after.png",
                    rel + "sheet-reference.png"],
            baseline="realism-waterfall-ridge-001",
            notes="The reference is a physically motivated model (sheet_model.h: hypothesized aeration law, bubble "
                  "radius, phase functions, breakup statistics), not ground truth or footage; it shows what a "
                  "volumetric aerated sheet looks like under the same sun, sky, cliff shadow and camera. Monte Carlo "
                  "noise in the reference lowers full-resolution PSNR for both ports equally; the half-resolution "
                  "numbers reduce it. The raster candidate cannot produce the spray halo or volumetric glow at the "
                  "edges (needs a volume pass). Port shading omits fuzz/wet lobes (unused by these ids), aerial fog "
                  "and resolve-stage effects; shadow visibility is the analytic cliff test. Timings are cloud CPU "
                  "for whole fixtures, never GPU cost. Look on the Mac requires-apple-silicon: "
                  "MacValidation/stages/realism/30-waterfall-sheet.sh.")
    return res


if __name__ == "__main__":
    main()
