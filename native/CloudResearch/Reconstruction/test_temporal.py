"""Deterministic checks for Reconstruction/temporal.py on synthetic data (< 5 s)."""
import sys
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).resolve().parent))
import temporal as T

FRAME = {"eye": [0, 0, 0], "fwd": [0, 0, 1], "right": [1, 0, 0], "up": [0, 1, 0], "scale": 2.45,
         "full": [3840, 2160], "crop": [1536, 1000, 64, 36]}


def plane_gbuffer(cam, z=2.0):
    d = cam.rays()
    P = d * (z / d[..., 2:3])
    return P, np.zeros(P.shape[:2], int)


def main():
    cam = T.Cam(FRAME)
    # Round trip: centre rays hit a plane, projecting the hits gives back the pixel centres.
    P, ids = plane_gbuffer(cam)
    fx, fy, _ = cam.project(P)
    ys, xs = np.mgrid[0:36, 0:64]
    assert np.abs(fx - xs).max() < 1e-6 and np.abs(fy - ys).max() < 1e-6
    # Static camera, constant truth 0.5, independent noise per frame: accumulation must help.
    rng = np.random.default_rng(1)
    truth = np.full((36, 64, 3), 0.5)
    frames = [{"cam": cam, "pos": P, "ids": ids, "cur": np.clip(truth + rng.normal(0, 0.2, truth.shape), 0, None)} for _ in range(12)]
    refs = [truth] * 12
    o0, m0 = T.run_method("none", frames)
    o1, m1 = T.run_method("reject+clamp", frames)
    o2, m2 = T.run_method("reject", frames)
    e = lambda outs: np.mean([np.sqrt(np.mean((o[..., 0] - 0.5) ** 2)) for o in outs[6:]])
    assert e(o2) < 0.6 * e(o0), (e(o2), e(o0))
    assert e(o1) <= e(o0)
    assert not any(m.any() for m in m2[1:])          # nothing is disoccluded in a static scene
    # A primitive that changes id between frames is rejected (reset to the current frame).
    frames2 = [dict(f) for f in frames[:2]]
    ids2 = ids.copy(); ids2[:, :10] = 5
    frames2[1] = dict(frames2[1], ids=ids2, cur=np.full_like(truth, 2.0))
    o, m = T.run_method("reject", frames2)
    assert m[1][:, :10].all() and not m[1][:, 20:].any()
    assert np.allclose(o[1][:, :10], 2.0)            # reset: no ghost of frame 0
    o, _ = T.run_method("reproject", frames2)
    assert not np.allclose(o[1][:, :10], 2.0)        # without rejection the old value ghosts in
    s = T.score(o1, refs, m1)
    assert 0 < s["ssim_mean"] <= 1 and s["disoccluded_rmse_mean"] is None
    print("temporal OK")


if __name__ == "__main__":
    main()
