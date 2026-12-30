"""Dashboard/build.py aggregates evidence, pairs images and quotes historical data."""
import json
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np

CR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(CR / "Dashboard"))
sys.path.insert(0, str(CR / "Lab"))
import build  # noqa: E402
import metrics  # noqa: E402


class DashboardBuild(unittest.TestCase):
    def test_pair_detection(self):
        p = build.find_pairs(["a-reference.png", "a-candidate.png", "b_ref.png", "c-cand.png", "x.png"])
        self.assertEqual(p, [{"stem": "a", "reference": "a-reference.png", "candidate": "a-candidate.png"}])

    def test_implicit_pairs(self):
        p = build.find_pairs(["plots/scene-reference.png", "plots/scene-before.png", "plots/scene-after.png",
                              "plots/profiles.png", "plots/close-reference.png", "plots/close-after.png"])
        got = sorted((x["reference"], x["candidate"]) for x in p)
        self.assertEqual(got, [("plots/close-reference.png", "plots/close-after.png"),
                               ("plots/scene-reference.png", "plots/scene-after.png"),
                               ("plots/scene-reference.png", "plots/scene-before.png")])
        p = build.find_pairs(["reference.png", "uniform-44.png", "adaptive-8-22.png", "adaptive-8-22-samples.png"])
        self.assertEqual(sorted(x["candidate"] for x in p), ["adaptive-8-22.png", "uniform-44.png"])

    def test_build_from_temp_evidence(self):
        tmp = Path(tempfile.mkdtemp())
        try:
            d = tmp / "Evidence" / "lab-x"
            d.mkdir(parents=True)
            img = np.full((16, 16, 3), 0.5)
            metrics.write_png(d / "v-reference.png", img)
            metrics.write_png(d / "v-candidate.png", img + 0.1)
            rec = {"id": "lab-x", "title": "t", "owner": "lab", "date": "2026-12-30", "label": "measured",
                   "summary": "s", "hardware": {"cpu": "c", "cores": 1, "os": "Linux", "gpu": None}, "revision": "r",
                   "command": "c", "metrics": {"wall_s": 1}, "baseline": None,
                   "images": ["v-reference.png", "v-candidate.png"], "notes": ""}
            (d / "result.json").write_text(json.dumps(rec))
            (tmp / "Evidence" / "lab-broken").mkdir()
            data = build.build(tmp / "Evidence", tmp / "heat")
            recs = {r["id"]: r for r in data["records"]}
            self.assertEqual(recs["lab-x"]["invalid"], [])
            pair = recs["lab-x"]["pairs"][0]
            self.assertAlmostEqual(pair["metrics"]["psnr_db"], 20.0, delta=0.2)   # 8-bit rounding
            self.assertTrue((tmp / "heat" / "lab-x--v.png").exists())
            self.assertIn("lab-broken", recs)
            self.assertEqual(data["historical"]["label"], "historical")
            json.dumps(data, allow_nan=False)   # data.js must be strict JSON
        finally:
            shutil.rmtree(tmp)

    def test_historical_tables_quote_measurements(self):
        h = build.historical_tables()
        if h is None:
            self.skipTest("measurements.json absent")
        a4 = h["films"][0]
        self.assertEqual(a4["run"], "filmStayA4")
        self.assertAlmostEqual(a4["seconds"], 833.854, places=2)
        self.assertEqual(a4["worst_frame"], 479)
        self.assertEqual([p["pilot"] for p in h["pilots"]], ["StayPilotA", "StayPilotC", "ControlPilot1", "TilePilot1"])

    def test_seeded_history_is_current(self):
        import subprocess
        r = subprocess.run([sys.executable, str(CR / "Lab" / "seed_historical.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout)


if __name__ == "__main__":
    unittest.main()
