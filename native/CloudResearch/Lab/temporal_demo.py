"""Temporal tools demo on real rendered frames (writes Evidence/lab-temporal-demo-001).

  taskset -c 3 python3 native/CloudResearch/Lab/temporal_demo.py

1. Renders 8 frames of the River Valley "Boulder orbit" shot (frames 192-220, every 4th) with the
   Workspace CPU preview renderer at 128x72: a 16-spp reference and a 1-spp candidate.
2. Builds a third sequence by naive temporal accumulation of the 1-spp frames (exponential
   moving average in linear light, keep 0.7, no reprojection) — the textbook way to trade noise
   for ghosting.
3. Runs metrics.sequence_report() on both candidates: per-frame PSNR/SSIM, excess flicker vs the
   reference, history retention (ghosting) maps and the worst frames; writes heatmaps and small
   frame PNGs for the dashboard's sequence viewer.
Everything is computed on the cloud CPU (label measured); none of it is an EB Engine result.
"""
from __future__ import annotations

import datetime as dt
import json
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import evidence as ev  # noqa: E402
import metrics  # noqa: E402

RID = "lab-temporal-demo-001"
ROOT = ev.ROOT
OUT = HERE / "out" / "temporal"
TOOL = ROOT / "Workspace" / "Tools" / "render-frames.mjs"
W, H, FRAMES, STEP = 128, 72, "192-220", 4


def render(spp, out):
    if out.exists():
        shutil.rmtree(out)
    subprocess.run(["node", str(TOOL), "--width", str(W), "--height", str(H), "--spp", str(spp), "--frames", FRAMES,
                    "--step", str(STEP), "--out", str(out)], check=True, capture_output=True, text=True)
    man = json.loads((out / "manifest.json").read_text())
    frames = [metrics.read_image(out / r["file"])[0] for r in man["frames"]]
    return frames, man


def main():
    ref, mref = render(16, OUT / "ref")
    raw, mraw = render(1, OUT / "raw")
    lin = [metrics.srgb_to_linear(f) for f in raw]
    acc, keep, prev = [], 0.7, None
    for f in lin:
        prev = f if prev is None else keep * prev + (1 - keep) * f
        acc.append(metrics.linear_to_srgb(prev))
    d = ev.EVIDENCE / RID
    d.mkdir(parents=True, exist_ok=True)
    for old in d.glob("*.png"):
        old.unlink()
    images = []
    for name, seq in (("reference", ref), ("raw1spp", raw), ("ema70", acc)):
        for i, f in enumerate(seq):
            p = f"orbit-{name}-{i:03d}.png"
            metrics.write_png(d / p, f)
            images.append(p)
    reps = {}
    for name, seq in (("raw1spp", raw), ("ema70", acc)):
        r = metrics.sequence_report(seq, ref, "display", heat_dir=d, stem=f"orbit-{name}")
        images += [r["heatmaps"]["flicker"], r["heatmaps"]["ghost"]]
        reps[name] = r
    frames = [r["frame"] for r in mref["frames"]]
    m = {}
    for name, r in reps.items():
        m[f"{name}_psnr_mean_db"] = round(r["psnr_db_mean"], 3)
        m[f"{name}_ssim_luma_mean"] = round(r["ssim_luma_mean"], 5)
        m[f"{name}_flicker_mean"] = round(r["flicker"]["mean"], 5)
        m[f"{name}_ghost_alpha_mean"] = round(r["ghost_alpha_mean"], 4)
        m[f"{name}_worst_psnr_frame"] = frames[r["worst"]["psnr"]["frame"]]
        m[f"{name}_worst_flicker_frame"] = frames[r["worst"]["flicker_step"]["frame"]]
        m[f"{name}_worst_ghost_frame"] = frames[r["worst"]["ghost_step"]["frame"]] if r["worst"]["ghost_step"]["frame"] is not None else None
    m["sequence"] = {
        "stem": "orbit", "reference": "reference", "variants": ["raw1spp", "ema70"], "frames": frames,
        "per_frame": {name: {"psnr_db": [round(x, 3) for x in r["psnr_db_per_frame"]],
                             "ssim_luma": [round(x, 5) for x in r["ssim_luma_per_frame"]],
                             "flicker_step": [None] + [round(x, 5) for x in r["flicker"]["per_step"]],
                             "ghost_step": [None] + [round(x, 4) for x in r["ghost_alpha_per_step"]]} for name, r in reps.items()},
        "heatmaps": {name: r["heatmaps"] for name, r in reps.items()},
    }
    ms = lambda man: sorted(f["ms_median"] for f in man["frames"])  # noqa: E731
    m["render_ref_ms_median"] = round(ms(mref)[len(ms(mref)) // 2], 1)
    m["render_raw_ms_median"] = round(ms(mraw)[len(ms(mraw)) // 2], 1)
    rec = ev.scaffold(RID, "lab", "measured", "Temporal tools on CPU-rendered frames: flicker, ghosting and worst frames (orbit shot)")
    rec.update({
        "summary": (f"1-spp frames flicker {m['raw1spp_flicker_mean']:.4f} (excess RMS luma step) with no ghosting "
                    f"(alpha {m['raw1spp_ghost_alpha_mean']:.3f}); a naive 0.7 moving average cuts flicker to "
                    f"{m['ema70_flicker_mean']:.4f} but retains {m['ema70_ghost_alpha_mean']:.2f} of the previous frame at moving edges "
                    f"(worst ghost frame {m['ema70_worst_ghost_frame']})."),
        "command": "taskset -c 3 python3 native/CloudResearch/Lab/temporal_demo.py",
        "metrics": m, "images": images,
        "notes": ("Frames from the Workspace CPU preview renderer (Workspace/src/core/cpu-render.ts) at 128x72, 8-bit sRGB; "
                  "reference is 16 spp, so it is itself noisy and flicker/ghost values are relative to it. Frames 192-220 every 4th "
                  "frame of the 'Boulder orbit' shot (orbit ~2 degrees per step). The moving average has no reprojection: it is a "
                  "deliberately naive candidate that should ghost, used to check that the tools see it. Ghost alpha is the "
                  "least-squares share of the previous reference frame in the candidate's error, over pixels where the reference "
                  "changed by >5% of its range. Not an EB Engine result."),
    })
    (d / "result.json").write_text(json.dumps(metrics._jsonable(rec), indent=2) + "\n")
    print(json.dumps({k: v for k, v in m.items() if k != "sequence"}, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
