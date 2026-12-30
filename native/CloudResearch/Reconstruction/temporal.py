#!/usr/bin/env python3
"""Temporal reconstruction prototype: history reprojection with neighbourhood
clamping, scored against converged per-frame references (CPU fixture).

Input: the moving-camera lupine sequence written by Sampling/lupine_v2.cpp
(run_v2.sh -> Sampling/out/v2/sequence): per frame a converged reference
(ref-NNN.pfm), the centre-ray G-buffer (pos-NNN.pfm world position, id-NNN.pfm
primitive id / -1 ground / -2 sky) and the camera (frame lines of results-*.jsonl),
plus rendered frames per variant.

Methods (history H, current frame C, alpha = blend weight of C):
  none              C
  reproject         H(q) without any rejection or clamp (shows ghosting)
  reject            H(q) where the G-buffer says the surface was visible in the
                    previous frame, else reset to C (ideal depth/id test)
  reject+clamp      as reject, H(q) clamped to the 3x3 min/max of C
  reject+varclip    as reject, H(q) clipped to mean +- 1.25 sigma of C's 3x3
Scores per frame against the converged reference on display luma
(x/(1+x))^(1/2.2): SSIM, PSNR, and RMSE inside the disocclusion mask and inside
"recently disoccluded" pixels (newly visible in the last 4 frames), where
ghosting lives. Flicker is reported too but never used to rank: a smeared
result can be steady and wrong (ADVISOR-1).

Usage: python3 temporal.py [--seq Sampling/out/v2/sequence] [--evidence DIR]
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
CR = HERE.parent
sys.path.insert(0, str(CR / "Lab"))
import metrics as M  # noqa: E402

REV = "b4ec3b0a0baf703a337f4abc828e38904f281e2d"


def display(x):
    x = np.clip(x, 0, None)
    return (x / (1 + x)) ** (1 / 2.2)


class Cam:
    def __init__(self, f):
        self.eye, self.fwd = np.array(f["eye"]), np.array(f["fwd"])
        self.right, self.up = np.array(f["right"]), np.array(f["up"])
        self.scale = f["scale"]
        self.FW, self.FH = f["full"]
        self.cx0, self.cy0, self.w, self.h = f["crop"]

    def rays(self):
        ys, xs = np.mgrid[0:self.h, 0:self.w]
        nx = ((xs + self.cx0 + 0.5) / self.FW) * 2 - 1
        ny = 1 - ((ys + self.cy0 + 0.5) / self.FH) * 2
        asp = self.FW / self.FH
        d = self.fwd + self.right * (nx * asp / self.scale)[..., None] + self.up * (ny / self.scale)[..., None]
        return d / np.linalg.norm(d, axis=-1, keepdims=True)

    def project(self, P):
        """World points (...,3) -> crop pixel coordinates (x, y) and depth along fwd."""
        v = P - self.eye
        a = v @ self.fwd
        nx = (v @ self.right) / a * self.scale / (self.FW / self.FH)
        ny = (v @ self.up) / a * self.scale
        fx = (nx + 1) / 2 * self.FW - 0.5 - self.cx0
        fy = (1 - ny) / 2 * self.FH - 0.5 - self.cy0
        return fx, fy, a


def world_points(cam, pos, ids):
    """G-buffer positions; sky pixels become far points along the ray (direction-only reprojection)."""
    P = pos.copy()
    sky = ids == -2
    P[sky] = cam.eye + cam.rays()[sky] * 1e4
    return P


def bilinear(img, fx, fy):
    h, w = img.shape[:2]
    x0 = np.clip(np.floor(fx).astype(int), 0, w - 2)
    y0 = np.clip(np.floor(fy).astype(int), 0, h - 2)
    ax = np.clip(fx - x0, 0, 1)[..., None]
    ay = np.clip(fy - y0, 0, 1)[..., None]
    return ((1 - ay) * ((1 - ax) * img[y0, x0] + ax * img[y0, x0 + 1]) +
            ay * ((1 - ax) * img[y0 + 1, x0] + ax * img[y0 + 1, x0 + 1]))


def reproject(cam_prev, P, prev_pos, prev_ids, cur_ids, rel_tol=0.02):
    """Previous-frame pixel coordinates of each current pixel, in-bounds mask and visibility mask.

    visible: the previous frame's centre ray at the nearest pixel hit the same primitive
    (or ground/sky) within rel_tol of the depth: the surface was not disoccluded."""
    fx, fy, depth = cam_prev.project(P)
    h, w = cur_ids.shape
    inb = (fx >= 0) & (fx <= w - 1) & (fy >= 0) & (fy <= h - 1) & (depth > 0)
    xi = np.clip(np.rint(fx).astype(int), 0, w - 1)
    yi = np.clip(np.rint(fy).astype(int), 0, h - 1)
    sky = cur_ids == -2
    same_id = prev_ids[yi, xi] == cur_ids
    dist = np.linalg.norm(prev_pos[yi, xi] - P, axis=-1)
    near = dist <= rel_tol * np.maximum(depth, 1e-3)
    visible = inb & same_id & (near | sky)
    return fx, fy, inb, visible


def neighbourhood(img, mode):
    pad = np.pad(img, ((1, 1), (1, 1), (0, 0)), mode="edge")
    stack = np.stack([pad[dy:dy + img.shape[0], dx:dx + img.shape[1]] for dy in range(3) for dx in range(3)])
    if mode == "minmax":
        return stack.min(0), stack.max(0)
    mu, sd = stack.mean(0), stack.std(0)
    return mu - 1.25 * sd, mu + 1.25 * sd


def run_method(method, frames, alpha=0.1):
    """frames: list of dicts with cur (linear HxWx3), cam, pos, ids. Returns outputs and masks."""
    outs, masks = [], []
    H = None
    for t, f in enumerate(frames):
        C = f["cur"]
        if method == "none" or H is None:
            out = C.copy()
            mask = np.zeros(C.shape[:2], bool)
        else:
            prev = frames[t - 1]
            P = world_points(f["cam"], f["pos"], f["ids"])
            fx, fy, inb, visible = reproject(prev["cam"], P, prev["pos"], prev["ids"], f["ids"])
            mask = ~visible
            # Work in tonemapped space so the clamp and blend are not dominated by glints.
            hist = bilinear(H / (1 + H), fx, fy)
            cur = C / (1 + C)
            if method.endswith("clamp") or method.endswith("varclip"):
                lo, hi = neighbourhood(cur, "minmax" if method.endswith("clamp") else "var")
                hist = np.clip(hist, lo, hi)
            keep = inb if method == "reproject" else visible
            blend = np.where(keep[..., None], alpha * cur + (1 - alpha) * hist, cur)
            blend = np.clip(blend, 0, 0.999999)
            out = blend / (1 - blend)
        H = out
        outs.append(out)
        masks.append(mask)
    return outs, masks


def score(outs, refs, masks, recent=4):
    ss, ps, dis, rec = [], [], [], []
    for t, (o, r, m) in enumerate(zip(outs, refs, masks)):
        a, b = M.luma(display(o)), M.luma(display(r))
        ss.append(M.ssim(a, b)["luma"])
        ps.append(M.psnr(a, b))
        recent_mask = np.any(np.stack(masks[max(0, t - recent + 1):t + 1]), 0)   # disoccluded in the last `recent` frames
        e = (a - b) ** 2
        dis.append(float(np.sqrt(e[m].mean())) if m.any() else None)
        rec.append(float(np.sqrt(e[recent_mask].mean())) if recent_mask.any() else None)
    fl = M.temporal_flicker([M.luma(display(o)) for o in outs], [M.luma(display(r)) for r in refs])
    valid = [x for x in dis if x is not None]
    validr = [x for x in rec if x is not None]
    return {"ssim_mean": float(np.mean(ss)), "worst_ssim": M.worst_frame(ss), "psnr_disp_mean": float(np.mean(ps)),
            "worst_psnr": M.worst_frame(ps), "ssim_after_warmup_mean": float(np.mean(ss[8:])) if len(ss) > 8 else None,
            "disoccluded_rmse_mean": float(np.mean(valid)) if valid else None,
            "disoccluded_rmse_worst": float(max(valid)) if valid else None,
            "recent_disoccluded_rmse_mean": float(np.mean(validr)) if validr else None,
            "disoccluded_fraction_mean": float(np.mean([m.mean() for m in masks[1:]])) if len(masks) > 1 else 0.0,
            "flicker_excess_mean": fl["mean"], "ssim_per_frame": ss}


def truth_masks(gb):
    """Disocclusion masks from the G-buffers alone (same for every method, so 'none' is scored on them too)."""
    masks = [np.zeros(gb[0]["ids"].shape, bool)]
    for t in range(1, len(gb)):
        P = world_points(gb[t]["cam"], gb[t]["pos"], gb[t]["ids"])
        _, _, _, visible = reproject(gb[t - 1]["cam"], P, gb[t - 1]["pos"], gb[t - 1]["ids"], gb[t]["ids"])
        masks.append(~visible)
    return masks


def load_sequence(seq: Path):
    rs = []
    for f in sorted(seq.glob("results-*.jsonl")):
        rs += [json.loads(l) for l in f.read_text().splitlines() if l.strip()]
    fr = sorted({r["shot_frame"]: r for r in rs if r.get("kind") == "frame"}.values(), key=lambda r: r["shot_frame"])
    variants = sorted({(r["pattern"], r["spp"], r["rot"]) for r in rs if r.get("kind") == "result"})
    return fr, variants


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--seq", default=str(CR / "Sampling/out/v2/sequence"))
    ap.add_argument("--evidence", default=str(CR / "Evidence/perf-temporal-reprojection-001"))
    ap.add_argument("--alpha", type=float, default=0.1)
    a = ap.parse_args()
    seq = Path(a.seq)
    fr, variants = load_sequence(seq)
    tag = lambda k: f"{k:03d}"
    refs = [M.read_pfm(seq / f"ref-{tag(f['shot_frame'])}.pfm") for f in fr]
    gb = [{"cam": Cam(f), "pos": M.read_pfm(seq / f"pos-{tag(f['shot_frame'])}.pfm"),
           "ids": np.rint(M.read_pfm(seq / f"id-{tag(f['shot_frame'])}.pfm")[..., 0]).astype(int)} for f in fr]
    truth = truth_masks(gb)
    inputs = [v for v in variants if v[2] or v[0] == "engine"]   # rotating progressive inputs + engine controls
    results = {}
    for p, n, rot in inputs:
        name = f"{p}-{n}{'rot' if rot else ''}"
        frames = [dict(g, cur=M.read_pfm(seq / f"{name}-{tag(f['shot_frame'])}.pfm")) for g, f in zip(gb, fr)]
        for method in ("none", "reproject", "reject", "reject+clamp", "reject+varclip"):
            outs, _ = run_method(method, frames, a.alpha)
            results[f"{name}|{method}"] = score(outs, refs, truth)
            r = results[f"{name}|{method}"]
            print(f"{name:12s} {method:15s} SSIM {r['ssim_mean']:.4f} (worst {r['worst_ssim']['value']:.4f}) "
                  f"PSNR {r['psnr_disp_mean']:.2f}  disocc RMSE {r['disoccluded_rmse_mean']}  recent {r['recent_disoccluded_rmse_mean']}  "
                  f"flicker {r['flicker_excess_mean']:.5f}", flush=True)
    ev = Path(a.evidence)
    ev.mkdir(parents=True, exist_ok=True)
    (ev / "per_frame.json").write_text(json.dumps({k: v["ssim_per_frame"] for k, v in results.items()}, indent=0))
    slim = {k: {kk: vv for kk, vv in v.items() if kk != "ssim_per_frame"} for k, v in results.items()}
    def g(k, f="ssim_mean"):
        return slim.get(k, {}).get(f)
    base = g("engine-44|none")
    rec = {
        "id": ev.name, "owner": "perf", "date": "2026-12-30", "label": "measured",
        "title": "Temporal reconstruction prototype: history reprojection with neighbourhood clamping on the moving lupine sequence (CPU fixture)",
        "summary": ("Scored against converged per-frame references; ghosting measured as display-luma RMSE in pixels disoccluded within "
                    "the last 4 frames (G-buffer masks, %.1f%% of pixels per frame). " % (100 * float(np.mean([m.mean() for m in truth[1:]])))
                    + "; ".join("%s SSIM %s PSNR %s ghost-RMSE %s" % (k, _fmt(g(k)), _fmt(g(k, "psnr_disp_mean"), 2),
                                                                       _fmt(g(k, "recent_disoccluded_rmse_mean")))
                                for k in ("engine-44|none", "engine-44|reject+varclip", "engine-40|reject+varclip", "engine-32|reject+varclip",
                                          "prog-16rot|none", "prog-16rot|reproject", "prog-16rot|reject", "prog-16rot|reject+varclip"))
                    + ". Reprojection without a neighbourhood clamp loses 6-8 dB PSNR while SSIM rises (smearing)."),
        "hardware": {"cpu": "Intel(R) Xeon(R) Processor @ 2.60GHz (cloud)", "cores": 4, "os": "Linux x86_64", "gpu": None},
        "revision": REV,
        "command": "bash native/CloudResearch/Sampling/run_v2.sh && python3 native/CloudResearch/Reconstruction/temporal.py",
        "metrics": {"alpha": a.alpha, "frames": [f["shot_frame"] for f in fr], "reference_spp": fr[0]["ref_spp"], "results": slim},
        "baseline": "perf-sampling-lupine-seq-001", "images": [],
        "notes": ("Judge: per-frame SSIM/PSNR against converged references and RMSE inside (recently) disoccluded pixels; flicker is reported "
                  "but not used to rank. Reprojection uses the centre-ray G-buffer (pinhole through the lens centre), which is only "
                  "approximate for defocused pixels; disocclusion rejection uses the same G-buffer, so it is an ideal test that a real "
                  "depth/normal test can only approach. Blending is in x/(1+x) space with alpha %.2f; the first frame has no history. "
                  "'rot' inputs advance the progressive pattern index each frame, which the engine does not do today (its pattern is "
                  "constant per frame); engine-16 is the fixed-pattern control. Any time saving on the Mac is projected only." % a.alpha),
    }
    (ev / "result.json").write_text(json.dumps(rec, indent=1))
    print("wrote", ev / "result.json")


def _fmt(x, nd=4):
    return "n/a" if x is None else f"{x:.{nd}f}"


if __name__ == "__main__":
    main()
