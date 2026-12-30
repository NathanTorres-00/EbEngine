#!/usr/bin/env python3
"""Exposure continuity across cuts, measured on a finished 1,440-frame film (any machine with ffmpeg;
the film itself requires-apple-silicon). For each cut, the log-average luminance (Reinhard key) of the
last N frames of the outgoing shot and the first N frames of the incoming shot, decoded as sRGB and
linearised, and the jump in stops. Also the largest frame-to-frame jump inside each shot.

Usage: python3 exposure_cuts.py <film.mp4> [--frames 6] [--out result.json]
"""
import argparse
import json
import subprocess
import sys

import numpy as np

CUTS = [0, 192, 384, 576, 768, 960, 1152, 1320, 1440]
TRAILS = ["Cloud", "Canopy", "Branches", "Dew", "River", "Dive", "Flight", "Sunset"]


def log_average(rgb8):
    x = rgb8.astype(np.float64) / 255.0
    lin = np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4)
    y = lin @ np.array([0.2126, 0.7152, 0.0722])
    return float(np.exp(np.log(y + 1e-4).mean()))


def frames(path, w=192, h=108):
    """Decode every frame, downscaled (area filter), as RGB24."""
    cmd = ["ffmpeg", "-v", "error", "-i", path, "-vf", f"scale={w}:{h}:flags=area", "-f", "rawvideo", "-pix_fmt",
           "rgb24", "-"]
    raw = subprocess.run(cmd, check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.uint8).reshape(-1, h, w, 3)


def analyse(keys, n=6):
    """keys: per-frame log-average luminance (len 1440)."""
    keys = np.asarray(keys)
    stops = np.log2(keys)
    cuts = []
    for i, c in enumerate(CUTS[1:-1]):
        before, after = stops[c - n:c].mean(), stops[c:c + n].mean()
        cuts.append({"cut": f"{TRAILS[i]}->{TRAILS[i + 1]}", "frame": c, "jump_stops": float(after - before),
                     "key_before": float(2 ** before), "key_after": float(2 ** after)})
    shots = []
    for i in range(8):
        s = stops[CUTS[i]:CUTS[i + 1]]
        shots.append({"shot": TRAILS[i], "key_mean": float(2 ** s.mean()),
                      "max_frame_step_stops": float(np.abs(np.diff(s)).max()), "range_stops": float(s.max() - s.min())})
    return {"cuts": cuts, "shots": shots,
            "max_abs_cut_jump_stops": float(max(abs(c["jump_stops"]) for c in cuts))}


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument("film")
    ap.add_argument("--frames", type=int, default=6)
    ap.add_argument("--out")
    a = ap.parse_args(argv)
    f = frames(a.film)
    if len(f) != CUTS[-1]:
        print(f"expected {CUTS[-1]} frames, got {len(f)}", file=sys.stderr)
        return 2
    res = analyse([log_average(x) for x in f], a.frames)
    print(json.dumps(res, indent=1))
    if a.out:
        json.dump(res, open(a.out, "w"), indent=1)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
