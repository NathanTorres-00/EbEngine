"""Temporal tools on synthetic sequences: flicker map, ghosting (history retention) map,
worst-frame detection and the sequence CLI."""
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "Lab"))
import metrics  # noqa: E402


def moving_square(n=10, h=48, w=64, size=12, speed=3):
    out = []
    for t in range(n):
        f = np.full((h, w, 3), 0.2)
        x = 4 + speed * t
        f[18:18 + size, x:x + size] = 0.9
        out.append(f)
    return out


def ema(frames, keep):
    out, acc = [], None
    for f in frames:
        acc = f.copy() if acc is None else keep * acc + (1 - keep) * f
        out.append(acc.copy())
    return out


class Temporal(unittest.TestCase):
    def test_exact_sequence_has_no_flicker_or_ghost(self):
        ref = moving_square()
        rep = metrics.sequence_report(ref, ref, "display")
        self.assertEqual(rep["flicker"]["max"], 0.0)
        self.assertEqual(rep["flicker_map_mean"], 0.0)
        self.assertAlmostEqual(rep["ghost_alpha_mean"], 0.0, places=12)
        self.assertGreater(rep["ghost_coverage"], 0)

    def test_history_accumulation_shows_as_ghosting_at_moving_edges(self):
        ref = moving_square()
        cand = ema(ref, keep=0.5)
        alpha, weight, steps = metrics.ghosting_map(cand, ref)
        self.assertTrue(all(s > 0.2 for s in steps[1:]), steps)
        # static background never changes: zero weight, zero alpha there
        self.assertEqual(weight[2, 2], 0.0)
        self.assertEqual(alpha[2, 2], 0.0)
        # the trailing edge of the square retains the previous frame
        self.assertGreater(alpha[24, 5], 0.3)
        rep = metrics.sequence_report(cand, ref, "display")
        self.assertGreater(rep["ghost_alpha_mean"], 0.3)
        lower = metrics.sequence_report(ema(ref, keep=0.2), ref, "display")
        self.assertLess(lower["ghost_alpha_mean"], rep["ghost_alpha_mean"], "less history, less ghosting")

    def test_noise_flickers_where_it_is_and_worst_frames_are_found(self):
        rng = np.random.default_rng(3)
        ref = [np.full((32, 40, 3), 0.5) for _ in range(12)]
        cand = [r.copy() for r in ref]
        for t, c in enumerate(cand):
            c[:, 20:] += rng.normal(0, 0.05, c[:, 20:].shape)   # right half is noisy every frame
        fm = metrics.flicker_map(cand, ref)
        self.assertEqual(fm[:, :20].max(), 0.0)
        self.assertGreater(fm[:, 20:].mean(), 0.05)
        cand[7] = cand[7] + 0.2                                  # one bad frame
        rep = metrics.sequence_report(cand, ref, "display")
        self.assertEqual(rep["worst"]["psnr"]["frame"], 7)
        self.assertIn(rep["worst"]["flicker_step"]["frame"], (7, 8))
        self.assertEqual(rep["worst_ssim"]["frame"], 7)

    def test_sequence_cli_writes_heatmaps(self):
        ref = moving_square(6)
        cand = ema(ref, 0.6)
        with tempfile.TemporaryDirectory() as t:
            t = Path(t)
            for name, seq in (("ref", ref), ("cand", cand)):
                (t / name).mkdir()
                for i, f in enumerate(seq):
                    metrics.write_png(t / name / f"f{i:03d}.png", f)
            p = subprocess.run([sys.executable, str(HERE.parent / "Lab" / "metrics.py"), "sequence", str(t / "cand"), str(t / "ref"),
                                "--heatmaps", str(t / "heat"), "--stem", "demo"], capture_output=True, text=True)
            self.assertEqual(p.returncode, 0, p.stderr)
            rep = json.loads(p.stdout)
            self.assertEqual(rep["frames"], 6)
            self.assertTrue((t / "heat" / "demo-flicker.png").exists())
            self.assertTrue((t / "heat" / "demo-ghost.png").exists())
            self.assertGreater(rep["ghost_alpha_mean"], 0.3)


if __name__ == "__main__":
    unittest.main()
