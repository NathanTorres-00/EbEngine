"""Measured self-check of the lab metrics (writes Evidence/lab-metrics-selfcheck-001/result.json).

  taskset -c 3 python3 native/CloudResearch/Lab/selfcheck.py

1. Film convention: encodes a deterministic 64x48 testsrc2 clip losslessly and at CRF 35, runs
   film_metrics() (ffmpeg stats files) and recomputes PSNR from decoded YUV420 samples in numpy.
2. Cost of compare_images() on a 512x288 RGB pair (PSNR, Gaussian SSIM x4, percentiles):
   median / min / max of 7 runs, wall clock, this Linux CPU (not an M1 Pro number).
"""
import json
import math
import shutil
import statistics
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import evidence  # noqa: E402
import metrics  # noqa: E402

RID = "lab-metrics-selfcheck-001"


def film_check():
    tmp = Path(tempfile.mkdtemp())
    try:
        run = lambda *a: subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-y", *a], check=True)
        ref, cand = tmp / "ref.mp4", tmp / "cand.mp4"
        run("-f", "lavfi", "-i", "testsrc2=size=64x48:rate=24:duration=1", "-c:v", "libx264", "-qp", "0", "-pix_fmt", "yuv420p", str(ref))
        run("-i", str(ref), "-c:v", "libx264", "-crf", "35", "-pix_fmt", "yuv420p", str(cand))
        r = metrics.film_metrics(ref, cand, expected_frames=24)
        dec = lambda p: np.frombuffer(subprocess.check_output(["ffmpeg", "-v", "error", "-i", str(p), "-f", "rawvideo", "-pix_fmt", "yuv420p", "-"]), np.uint8).astype(np.float64).reshape(24, -1)
        mse = ((dec(ref) - dec(cand)) ** 2).mean(axis=1)
        psnr_np = 10 * math.log10(65025 / mse.mean())
        return r, psnr_np
    finally:
        shutil.rmtree(tmp)


def timing():
    rng = np.random.default_rng(7)
    a = rng.random((288, 512, 3))
    b = np.clip(a + rng.normal(0, 0.02, a.shape), 0, 1)
    metrics.compare_images(b, a, "display")
    ts = []
    for _ in range(7):
        t = time.perf_counter()
        metrics.compare_images(b, a, "display")
        ts.append(time.perf_counter() - t)
    return ts


def main():
    r, psnr_np = film_check()
    ts = timing()
    rec = evidence.scaffold(RID, "lab", "measured", "Lab metrics self-check: ffmpeg film convention vs numpy, compare_images cost")
    rec.update(
        summary=f"film_metrics() PSNR {r['psnr']:.4f} dB vs numpy recompute {psnr_np:.4f} dB on a 24-frame CRF 35 clip; "
                f"compare_images() on 512x288 RGB takes {statistics.median(ts) * 1000:.1f} ms median (Linux CPU).",
        command="taskset -c 3 python3 native/CloudResearch/Lab/selfcheck.py",
        metrics={
            "film_psnr_db": round(r["psnr"], 4), "numpy_psnr_db": round(psnr_np, 4),
            "film_psnr_abs_diff_db": round(abs(r["psnr"] - psnr_np), 5),
            "film_ssim_mean": round(r["ssim"], 6), "film_ssim_min": r["minimum"], "film_ssim_min_frame": r["frame"],
            "compare_512x288_ms_median": round(statistics.median(ts) * 1000, 3),
            "compare_512x288_ms_min": round(min(ts) * 1000, 3), "compare_512x288_ms_max": round(max(ts) * 1000, 3),
            "runs": len(ts),
        },
        notes="Cloud CPU timing of a Python/numpy metric, not a renderer measurement and not an M1 Pro number. "
              "The PSNR difference comes from ffmpeg writing mse_avg with two decimals, which report.py also inherits. "
              "Synthetic testsrc2 content, libx264 at CRF 35; the A4 films used h264_videotoolbox.")
    rec["revision"] = rec["revision"] or "unknown"
    d = evidence.EVIDENCE / RID
    d.mkdir(parents=True, exist_ok=True)
    (d / "result.json").write_text(json.dumps(rec, indent=2) + "\n")
    print(json.dumps(rec["metrics"], indent=1))


if __name__ == "__main__":
    main()
