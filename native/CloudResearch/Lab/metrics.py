"""EB Engine CloudResearch image and film metrics.

Dependencies: numpy and Pillow only (ffmpeg on PATH for the film convention).

Two conventions live in this module and are never mixed:

1. Image metrics (``compare_images`` and the functions it uses) operate on
   float arrays.  Every result carries ``space``: ``"linear"`` for scene-linear
   radiance (PFM, or display images explicitly decoded with
   ``srgb_to_linear``) or ``"display"`` for values as stored (8/16-bit PNG,
   normalized to 0..1).  Linear-light RMSE and relative error are only
   reported for ``space="linear"``.

2. The film convention (``film_metrics``) reproduces
   native/Phase674/Speed/report.py ``motion()``: ffmpeg's ``ssim`` filter
   ("All" value, i.e. the Y/U/V pixel-count weighted SSIM on 8-bit YUV420
   decoded H.264) averaged over frames, and PSNR computed from the *mean of
   per-frame MSE* (``mse_avg``) as ``10*log10(255^2 / mean(mse))``.  Those
   numbers compare encoded video with encoded video and include encoder
   differences.  They are labelled ``convention="ffmpeg-yuv420-film"`` and
   must not be compared with linear-light numbers.

Images are numpy arrays shaped (H, W) or (H, W, C), float64 internally.
"""
from __future__ import annotations

import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np

__all__ = [
    "read_image", "read_png", "read_pfm", "write_pfm", "write_png",
    "srgb_to_linear", "linear_to_srgb", "luma",
    "mse", "psnr", "rmse", "relative_error", "relmse", "max_error",
    "ssim", "ssim_map", "error_percentiles", "error_histogram",
    "diff_heatmap", "compare_images",
    "temporal_flicker", "sequence_metrics", "worst_frame",
    "film_metrics", "parse_ffmpeg_stats", "FILM_CONVENTION",
]

FILM_CONVENTION = "ffmpeg-yuv420-film"
REC709 = np.array([0.2126, 0.7152, 0.0722])

# ---------------------------------------------------------------- readers


def read_png(path):
    """Read PNG/JPEG/any Pillow image as float64 in 0..1 (display encoded).

    8-bit images divide by 255, 16-bit by 65535.  Alpha is dropped.
    """
    from PIL import Image
    img = Image.open(path)
    if img.mode in ("I;16", "I;16B", "I;16L", "I"):
        arr = np.asarray(img, dtype=np.float64)
        scale = 65535.0 if img.mode.startswith("I;16") or arr.max() > 255 else 255.0
        return arr / scale
    if img.mode not in ("RGB", "L"):
        img = img.convert("RGB")
    return np.asarray(img, dtype=np.float64) / 255.0


def read_pfm(path):
    """Read a Portable Float Map (PF = RGB, Pf = grey). Returns linear float64, top row first."""
    with open(path, "rb") as f:
        header = f.readline().strip()
        if header not in (b"PF", b"Pf"):
            raise ValueError(f"{path}: not a PFM file")
        channels = 3 if header == b"PF" else 1
        dims = f.readline().split()
        while len(dims) < 2:
            dims += f.readline().split()
        width, height = int(dims[0]), int(dims[1])
        scale = float(f.readline().strip())
        endian = "<" if scale < 0 else ">"
        data = np.frombuffer(f.read(), dtype=endian + "f4")
    expected = width * height * channels
    if data.size < expected:
        raise ValueError(f"{path}: truncated PFM ({data.size} < {expected})")
    data = data[:expected].reshape(height, width, channels) if channels == 3 else data[:expected].reshape(height, width)
    return np.flipud(data).astype(np.float64)


def write_pfm(path, image):
    """Write float data as little-endian PFM (rows stored bottom first, per spec)."""
    arr = np.asarray(image, dtype="<f4")
    header = b"PF" if arr.ndim == 3 else b"Pf"
    if arr.ndim == 3 and arr.shape[2] != 3:
        raise ValueError("PFM supports 1 or 3 channels")
    h, w = arr.shape[:2]
    with open(path, "wb") as f:
        f.write(header + b"\n" + f"{w} {h}\n".encode() + b"-1.0\n")
        f.write(np.ascontiguousarray(np.flipud(arr)).tobytes())


def write_png(path, image, bits=8):
    """Write a 0..1 float image (clipped) as 8-bit PNG."""
    from PIL import Image
    arr = np.clip(np.asarray(image, dtype=np.float64), 0.0, 1.0)
    Image.fromarray(np.round(arr * 255.0).astype(np.uint8)).save(path)


def read_image(path):
    """Return (array, space). PFM -> 'linear'; everything else -> 'display'.

    EXR is not supported (it would need a new dependency); convert to PFM.
    """
    p = str(path).lower()
    if p.endswith(".pfm"):
        return read_pfm(path), "linear"
    if p.endswith(".exr"):
        raise NotImplementedError("EXR needs OpenEXR/imageio; convert to PFM (e.g. oiiotool in.exr -o out.pfm)")
    return read_png(path), "display"


# ---------------------------------------------------------------- colour


def srgb_to_linear(x):
    x = np.asarray(x, dtype=np.float64)
    return np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4)


def linear_to_srgb(x):
    x = np.clip(np.asarray(x, dtype=np.float64), 0.0, None)
    return np.where(x <= 0.0031308, 12.92 * x, 1.055 * np.power(x, 1 / 2.4) - 0.055)


def luma(img):
    """Rec.709 weighted sum of RGB (applied to whatever space the data is in)."""
    img = np.asarray(img, dtype=np.float64)
    if img.ndim == 2:
        return img
    return img[..., :3] @ REC709


def _pair(a, b):
    a = np.asarray(a, dtype=np.float64)
    b = np.asarray(b, dtype=np.float64)
    if a.shape != b.shape:
        raise ValueError(f"shape mismatch {a.shape} vs {b.shape}")
    return a, b


# ---------------------------------------------------------------- scalar errors


def mse(a, b):
    a, b = _pair(a, b)
    return float(np.mean((a - b) ** 2))


def psnr(a, b, peak=1.0):
    """PSNR in dB for a given peak (1.0 for normalized data, 255 for 8-bit). inf if identical."""
    m = mse(a, b)
    if m == 0.0:
        return math.inf
    return 10.0 * math.log10(peak * peak / m)


def rmse(a, b):
    return math.sqrt(mse(a, b))


def relative_error(a, b, eps=1e-3):
    """Mean |a-b| / (|b| + eps), b is the reference. Use on linear-light data."""
    a, b = _pair(a, b)
    return float(np.mean(np.abs(a - b) / (np.abs(b) + eps)))


def relmse(a, b, eps=1e-2):
    """Relative MSE mean((a-b)^2 / (b^2 + eps)), common in rendering literature."""
    a, b = _pair(a, b)
    return float(np.mean((a - b) ** 2 / (b * b + eps)))


def max_error(a, b):
    """Largest absolute difference and where it is: {'value', 'y', 'x', 'channel'}."""
    a, b = _pair(a, b)
    d = np.abs(a - b)
    idx = int(np.argmax(d))
    pos = np.unravel_index(idx, d.shape)
    return {
        "value": float(d.flat[idx]),
        "y": int(pos[0]),
        "x": int(pos[1]),
        "channel": int(pos[2]) if d.ndim == 3 else 0,
    }


def error_percentiles(a, b, qs=(50, 90, 95, 99, 99.9, 100)):
    a, b = _pair(a, b)
    d = np.abs(a - b).ravel()
    return {f"p{q:g}": float(v) for q, v in zip(qs, np.percentile(d, qs))}


def error_histogram(a, b, bins=32, max_value=None):
    """Histogram of absolute error. Returns {'edges': [...], 'counts': [...]}."""
    a, b = _pair(a, b)
    d = np.abs(a - b).ravel()
    top = float(max_value if max_value is not None else (d.max() if d.size and d.max() > 0 else 1.0))
    counts, edges = np.histogram(d, bins=bins, range=(0.0, top))
    return {"edges": [float(e) for e in edges], "counts": [int(c) for c in counts]}


# ---------------------------------------------------------------- SSIM


def _gaussian_kernel(size=11, sigma=1.5):
    x = np.arange(size, dtype=np.float64) - (size - 1) / 2.0
    k = np.exp(-(x * x) / (2.0 * sigma * sigma))
    return k / k.sum()


def _filter_valid(img, k):
    """Separable 'valid' correlation of a 2D array with 1D kernel k (both axes)."""
    n = k.size
    h, w = img.shape
    if h < n or w < n:
        raise ValueError(f"image {img.shape} smaller than SSIM window {n}")
    tmp = np.zeros((h, w - n + 1))
    for i in range(n):
        tmp += k[i] * img[:, i:i + w - n + 1]
    out = np.zeros((h - n + 1, w - n + 1))
    for i in range(n):
        out += k[i] * tmp[i:i + h - n + 1, :]
    return out


def ssim_map(a, b, data_range=1.0, size=11, sigma=1.5, k1=0.01, k2=0.03):
    """SSIM map of two 2D arrays (Wang et al. 2004, Gaussian window, 'valid' region)."""
    a, b = _pair(a, b)
    if a.ndim != 2:
        raise ValueError("ssim_map takes single-channel arrays")
    k = _gaussian_kernel(size, sigma)
    c1 = (k1 * data_range) ** 2
    c2 = (k2 * data_range) ** 2
    mu_a = _filter_valid(a, k)
    mu_b = _filter_valid(b, k)
    saa = _filter_valid(a * a, k) - mu_a * mu_a
    sbb = _filter_valid(b * b, k) - mu_b * mu_b
    sab = _filter_valid(a * b, k) - mu_a * mu_b
    num = (2 * mu_a * mu_b + c1) * (2 * sab + c2)
    den = (mu_a * mu_a + mu_b * mu_b + c1) * (saa + sbb + c2)
    return num / den


def ssim(a, b, data_range=1.0, **kw):
    """SSIM per channel, their mean, and on Rec.709 luma.

    Returns {'channels': [...], 'mean': m, 'luma': l} (for 2D input channels has one entry
    and luma equals it).  data_range is the value span of the data (1.0 normalized).
    For HDR linear data, clip or tone-map first; SSIM is not defined for unbounded radiance.
    """
    a, b = _pair(a, b)
    if a.ndim == 2:
        v = float(np.mean(ssim_map(a, b, data_range, **kw)))
        return {"channels": [v], "mean": v, "luma": v}
    chans = [float(np.mean(ssim_map(a[..., c], b[..., c], data_range, **kw))) for c in range(a.shape[2])]
    lv = float(np.mean(ssim_map(luma(a), luma(b), data_range, **kw))) if a.shape[2] >= 3 else chans[0]
    return {"channels": chans, "mean": float(np.mean(chans)), "luma": lv}


# ---------------------------------------------------------------- heatmaps


_HEAT = np.array([  # black -> deep red -> orange -> yellow -> white
    [0.0, 0.0, 0.0], [0.45, 0.02, 0.10], [0.85, 0.25, 0.05], [1.0, 0.75, 0.1], [1.0, 1.0, 1.0]])


def diff_heatmap(a, b, scale=None, path=None):
    """Colour-mapped |a-b| (max over channels). scale: error mapped to white (default: p99.9).

    Returns a uint8 RGB array; writes PNG when path is given.  The scale used is stored in
    the returned array's metadata via the tuple (image, scale).
    """
    a, b = _pair(a, b)
    d = np.abs(a - b)
    if d.ndim == 3:
        d = d.max(axis=2)
    if scale is None:
        scale = float(np.percentile(d, 99.9)) or float(d.max()) or 1.0
    t = np.clip(d / scale, 0.0, 1.0) * (len(_HEAT) - 1)
    lo = np.floor(t).astype(int)
    hi = np.minimum(lo + 1, len(_HEAT) - 1)
    f = (t - lo)[..., None]
    rgb = _HEAT[lo] * (1 - f) + _HEAT[hi] * f
    out = np.round(rgb * 255).astype(np.uint8)
    if path is not None:
        from PIL import Image
        Image.fromarray(out).save(path)
    return out, scale


# ---------------------------------------------------------------- one-call comparison


def compare_images(candidate, reference, space, data_range=None, peak=None):
    """All image metrics for one pair.  ``space`` must be 'linear' or 'display'.

    display: data normalized to 0..1 as stored; PSNR peak 1.0, SSIM on stored values.
    linear: scene-linear; adds linear RMSE, relative error and relMSE; PSNR/SSIM use
    peak = data_range = max(reference) unless given, on values clipped to [0, peak].
    """
    if space not in ("linear", "display"):
        raise ValueError("space must be 'linear' or 'display'")
    a, b = _pair(candidate, reference)
    out = {"space": space, "shape": list(a.shape)}
    if space == "display":
        pk = 1.0 if peak is None else peak
        dr = 1.0 if data_range is None else data_range
        sa, sb = a, b
    else:
        pk = float(peak if peak is not None else max(float(b.max()), 1e-12))
        dr = float(data_range if data_range is not None else pk)
        sa, sb = np.clip(a, 0, pk), np.clip(b, 0, pk)
        out["rmse_linear"] = rmse(a, b)
        out["relative_error"] = relative_error(a, b)
        out["relmse"] = relmse(a, b)
    out["peak"] = pk
    out["mse"] = mse(a, b)
    out["psnr_db"] = psnr(sa, sb, pk)
    if min(a.shape[:2]) >= 11:
        out["ssim"] = ssim(sa, sb, dr)
    out["max_error"] = max_error(a, b)
    out["percentiles"] = error_percentiles(a, b)
    return out


# ---------------------------------------------------------------- temporal


def temporal_flicker(frames, reference=None):
    """Temporal instability of a frame sequence (list/array of HxW[xC]).

    Without a reference: per-step RMS of luma(f[t]) - luma(f[t-1]) (includes real motion).
    With a reference sequence: per-step RMS of the *excess* change
    (f[t]-f[t-1]) - (r[t]-r[t-1]); zero when the candidate changes exactly like the
    reference.  Note: a smeared/over-blurred candidate can score low without a reference;
    judge temporal methods against a converged reference.
    Returns {'per_step': [...], 'mean': m, 'max': x, 'worst_step': i}  (step i is frame i -> i+1).
    """
    f = [luma(x) for x in frames]
    if len(f) < 2:
        return {"per_step": [], "mean": 0.0, "max": 0.0, "worst_step": None}
    r = [luma(x) for x in reference] if reference is not None else None
    if r is not None and len(r) != len(f):
        raise ValueError("reference sequence length differs")
    steps = []
    for t in range(1, len(f)):
        d = f[t] - f[t - 1]
        if r is not None:
            d = d - (r[t] - r[t - 1])
        steps.append(float(np.sqrt(np.mean(d * d))))
    i = int(np.argmax(steps))
    return {"per_step": steps, "mean": float(np.mean(steps)), "max": steps[i], "worst_step": i,
            "relative_to_reference": r is not None}


def worst_frame(values, higher_is_better=True):
    """Index and value of the worst entry of a per-frame metric list."""
    v = np.asarray(values, dtype=np.float64)
    if v.size == 0:
        return {"frame": None, "value": None}
    i = int(np.argmin(v) if higher_is_better else np.argmax(v))
    return {"frame": i, "value": float(v[i])}


def sequence_metrics(candidates, references, space, **kw):
    """Per-frame compare_images over two equal-length sequences, plus worst frames and flicker."""
    if len(candidates) != len(references):
        raise ValueError("sequence lengths differ")
    rows = [compare_images(c, r, space, **kw) for c, r in zip(candidates, references)]
    ps = [r["psnr_db"] for r in rows]
    finite = [p for p in ps if math.isfinite(p)]
    out = {
        "space": space,
        "frames": len(rows),
        "psnr_db_per_frame": ps,
        "psnr_db_mean": float(np.mean(finite)) if finite else math.inf,
        "worst_psnr": worst_frame([p if math.isfinite(p) else 1e9 for p in ps]),
        "flicker": temporal_flicker(candidates, references),
    }
    if all("ssim" in r for r in rows):
        s = [r["ssim"]["luma"] for r in rows]
        out["ssim_luma_per_frame"] = s
        out["ssim_luma_mean"] = float(np.mean(s))
        out["worst_ssim"] = worst_frame(s)
    return out


def flicker_map(frames, reference=None):
    """Per-pixel temporal instability (HxW): RMS over steps of luma(f[t]) - luma(f[t-1]), minus the
    reference's own change when a reference sequence is given (so real motion does not count)."""
    f = [luma(x) for x in frames]
    if len(f) < 2:
        return np.zeros_like(f[0]) if f else np.zeros((0, 0))
    r = [luma(x) for x in reference] if reference is not None else None
    if r is not None and len(r) != len(f):
        raise ValueError("reference sequence length differs")
    acc = np.zeros_like(f[0])
    for t in range(1, len(f)):
        d = f[t] - f[t - 1]
        if r is not None:
            d = d - (r[t] - r[t - 1])
        acc += d * d
    return np.sqrt(acc / (len(f) - 1))


def ghosting_map(candidates, references, min_change=None):
    """History retention per pixel: the least-squares alpha in c[t] - r[t] = alpha (r[t-1] - r[t]),
    i.e. how much of the previous reference frame the candidate still shows (0 = none, 1 = the
    whole previous frame; negative = overshoot).  Accumulated over steps where the reference
    changed by more than ``min_change`` (default: 5% of the reference range); pixels where it
    never did are NaN-free 0 with weight 0.  Returns (alpha map, weight map, per-step mean alpha)."""
    if len(candidates) != len(references):
        raise ValueError("sequence lengths differ")
    c = [luma(x) for x in candidates]
    r = [luma(x) for x in references]
    if len(r) < 2:
        z = np.zeros_like(r[0]) if r else np.zeros((0, 0))
        return z, z, []
    if min_change is None:
        rng = float(max(x.max() for x in r) - min(x.min() for x in r)) or 1.0
        min_change = 0.05 * rng
    num = np.zeros_like(r[0])
    den = np.zeros_like(r[0])
    steps = []
    for t in range(1, len(r)):
        g = r[t - 1] - r[t]
        m = np.abs(g) > min_change
        e = c[t] - r[t]
        num += np.where(m, e * g, 0.0)
        den += np.where(m, g * g, 0.0)
        steps.append(float((e * g)[m].sum() / (g * g)[m].sum()) if m.any() else 0.0)
    alpha = np.where(den > 0, num / np.maximum(den, 1e-30), 0.0)
    return alpha, den, steps


def scalar_heatmap(m, scale=None, path=None, signed=False):
    """Colour-map a scalar map (absolute value unless ``signed``) like diff_heatmap. Returns (rgb, scale)."""
    m = np.asarray(m, dtype=np.float64)
    z = np.zeros(m.shape + (1,))
    return diff_heatmap(np.abs(m)[..., None] if not signed else np.clip(m, 0, None)[..., None], z, scale=scale, path=path)


def sequence_report(candidates, references, space, heat_dir=None, stem="seq", **kw):
    """sequence_metrics plus flicker and ghosting maps, per-step ghosting and every worst frame.

    Worst-frame detection covers: lowest PSNR, lowest SSIM, largest excess flicker step and the
    step with the most history retention.  With ``heat_dir`` writes <stem>-flicker.png and
    <stem>-ghost.png heatmaps (the scales go in the report)."""
    out = sequence_metrics(candidates, references, space, **kw)
    fm = flicker_map(candidates, references)
    alpha, weight, gsteps = ghosting_map(candidates, references)
    w = weight > 0
    out["flicker_map_mean"] = float(fm.mean())
    out["flicker_map_p99"] = float(np.percentile(fm, 99))
    out["ghost_alpha_mean"] = float(alpha[w].mean()) if w.any() else 0.0
    out["ghost_alpha_p99"] = float(np.percentile(alpha[w], 99)) if w.any() else 0.0
    out["ghost_alpha_per_step"] = gsteps
    out["ghost_coverage"] = float(w.mean())
    fl = out["flicker"]
    out["worst"] = {
        "psnr": out["worst_psnr"],
        "ssim": out.get("worst_ssim"),
        "flicker_step": {"frame": None if fl["worst_step"] is None else fl["worst_step"] + 1, "value": fl["max"]},
        "ghost_step": worst_frame(gsteps, higher_is_better=False) if gsteps else {"frame": None, "value": None},
    }
    if out["worst"]["ghost_step"]["frame"] is not None:
        out["worst"]["ghost_step"]["frame"] += 1   # step i is frame i -> i+1; report the later frame
    if heat_dir is not None:
        heat_dir = Path(heat_dir)
        heat_dir.mkdir(parents=True, exist_ok=True)
        _, s1 = scalar_heatmap(fm, path=heat_dir / f"{stem}-flicker.png")
        _, s2 = scalar_heatmap(alpha, scale=1.0, path=heat_dir / f"{stem}-ghost.png", signed=True)
        out["heatmaps"] = {"flicker": f"{stem}-flicker.png", "flicker_white_at": s1, "ghost": f"{stem}-ghost.png", "ghost_white_at": s2}
    return out


# ---------------------------------------------------------------- film convention (ffmpeg)


def parse_ffmpeg_stats(text, key):
    """Pull ``key:value`` floats from an ffmpeg psnr/ssim stats file, one per frame."""
    vals = []
    for line in text.splitlines():
        m = re.search(re.escape(key) + r":(\S+)", line)
        if m:
            s = m.group(1)
            vals.append(math.inf if s == "inf" else float(s))
    return vals


def film_metrics(reference_video, candidate_video, expected_frames=None, ffmpeg="ffmpeg", threads=3):
    """Reproduce Phase674/Speed/report.py motion() for a video pair.

    Runs ``[0:v]split[a][b];[1:v]split[c][d];[a][c]psnr=stats_file=...;[b][d]ssim=stats_file=...``
    with the reference as input 0, exactly as report.py does, then
    psnr = 10*log10(65025 / mean(mse_avg)), ssim = mean(All), minimum = min(All),
    frame = argmin(All) (zero based).  Decoding happens in the stream's own pixel format
    (8-bit YUV420 for the A4 films); ffmpeg's ssim "All" weights Y, U and V by pixel count.
    """
    if shutil.which(ffmpeg) is None:
        raise RuntimeError("ffmpeg not found")
    with tempfile.TemporaryDirectory() as tmp:
        f = ("[0:v]split[a][b];[1:v]split[c][d];[a][c]psnr=stats_file=psnr.txt[p];"
             "[b][d]ssim=stats_file=ssim.txt[s]")
        subprocess.run([ffmpeg, "-v", "error", "-nostdin", "-xerror", "-filter_complex_threads", str(threads),
                        "-threads", str(threads), "-i", str(Path(reference_video).resolve()),
                        "-threads", str(threads), "-i", str(Path(candidate_video).resolve()),
                        "-filter_complex", f, "-map", "[p]", "-map", "[s]", "-f", "null", "-"],
                       cwd=tmp, check=True)
        mse_v = parse_ffmpeg_stats((Path(tmp) / "psnr.txt").read_text(), "mse_avg")
        ssim_v = parse_ffmpeg_stats((Path(tmp) / "ssim.txt").read_text(), "All")
    if expected_frames is not None and (len(mse_v) != expected_frames or len(ssim_v) != expected_frames):
        raise ValueError(f"expected {expected_frames} frames, got {len(mse_v)} / {len(ssim_v)}")
    mean_mse = float(np.mean(mse_v))
    worst = int(np.argmin(ssim_v))
    return {
        "convention": FILM_CONVENTION,
        "frames": len(ssim_v),
        "psnr": math.inf if mean_mse == 0 else 10 * math.log10(65025.0 / mean_mse),
        "ssim": float(np.mean(ssim_v)),
        "minimum": float(ssim_v[worst]),
        "frame": worst,
        "mse_per_frame": mse_v,
        "ssim_per_frame": ssim_v,
    }


# ---------------------------------------------------------------- CLI


def _jsonable(o):
    if isinstance(o, float) and not math.isfinite(o):
        return "inf" if o > 0 else "-inf"
    if isinstance(o, dict):
        return {k: _jsonable(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [_jsonable(v) for v in o]
    return o


def main(argv=None):
    import argparse
    ap = argparse.ArgumentParser(description="EB CloudResearch metrics")
    sub = ap.add_subparsers(dest="cmd", required=True)
    c = sub.add_parser("compare", help="compare two images (candidate, reference)")
    c.add_argument("candidate")
    c.add_argument("reference")
    c.add_argument("--space", choices=["auto", "linear", "display"], default="auto",
                   help="auto: PFM is linear, PNG is display")
    c.add_argument("--decode-srgb", action="store_true", help="decode display PNGs to linear before comparing")
    c.add_argument("--heatmap", help="write a difference heatmap PNG here")
    v = sub.add_parser("film", help="ffmpeg film convention for two videos (reference, candidate)")
    v.add_argument("reference")
    v.add_argument("candidate")
    v.add_argument("--frames", type=int)
    v.add_argument("--per-frame", action="store_true")
    q = sub.add_parser("sequence", help="per-frame, flicker and ghosting metrics for two frame folders (candidate, reference)")
    q.add_argument("candidate_dir")
    q.add_argument("reference_dir")
    q.add_argument("--glob", default="*.png")
    q.add_argument("--heatmaps", help="folder for <stem>-flicker.png / <stem>-ghost.png")
    q.add_argument("--stem", default="seq")
    args = ap.parse_args(argv)
    if args.cmd == "sequence":
        cs = sorted(Path(args.candidate_dir).glob(args.glob))
        rs = sorted(Path(args.reference_dir).glob(args.glob))
        if len(cs) != len(rs) or not cs:
            raise SystemExit(f"need equal, non-empty sequences ({len(cs)} vs {len(rs)})")
        ca = [read_image(p) for p in cs]
        ra = [read_image(p) for p in rs]
        res = sequence_report([x[0] for x in ca], [x[0] for x in ra], ca[0][1], args.heatmaps, args.stem)
        res["candidate_files"] = [p.name for p in cs]
        json.dump(_jsonable(res), sys.stdout, indent=2)
        sys.stdout.write("\n")
        return 0
    if args.cmd == "compare":
        a, sa = read_image(args.candidate)
        b, sb = read_image(args.reference)
        space = sa if args.space == "auto" else args.space
        if sa != sb and args.space == "auto":
            raise SystemExit("inputs are in different spaces; pass --space or --decode-srgb")
        if args.decode_srgb:
            a, b, space = srgb_to_linear(a) if sa == "display" else a, srgb_to_linear(b) if sb == "display" else b, "linear"
        res = compare_images(a, b, space)
        if args.heatmap:
            _, scale = diff_heatmap(a, b, path=args.heatmap)
            res["heatmap"] = {"path": args.heatmap, "white_at": scale}
    else:
        res = film_metrics(args.reference, args.candidate, args.frames)
        if not args.per_frame:
            res.pop("mse_per_frame")
            res.pop("ssim_per_frame")
    json.dump(_jsonable(res), sys.stdout, indent=2)
    sys.stdout.write("\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
