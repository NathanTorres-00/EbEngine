"""Tests for Lab/sweep.py: grid expansion, one record per point, Pareto front, budget pick and
pruning, and graceful handling of a changed CLI, changed output and a rebuilt binary."""
import json
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "Lab"))
import evidence as ev  # noqa: E402
import sweep  # noqa: E402

FAKE = HERE / "fixtures" / "fake_sweep_target.py"


def spec(**over):
    s = {
        "id_prefix": "lab-sweep-test", "title": "fake sweep", "binary": "", "args": ["still", "--spps", "{spp}", "--patterns", "{pattern}", "--out", "{workdir}"],
        "grid": {"pattern": ["a", "b", "c"], "spp": [1, 2, 4, 8]}, "batch": {"spp": ","},
        "parse": {"select": {"kind": "result"}, "match": {"pattern": "pattern", "spp": "spp"}},
        "context": {"select": {"kind": "reference"}, "keep": ["halves_psnr_tm"]},
        "quality": {"metric": "psnr_tm", "goal": "max"}, "cost": {"metric": "cpu_s", "goal": "min"},
        "metrics": ["rmse"], "cost_model": "spp", "timeout_s": 30,
    }
    s.update(over)
    return s


class SweepTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.ev = self.tmp / "Evidence"
        self.bin = self.tmp / "fake.py"
        shutil.copy(FAKE, self.bin)
        self.bin.chmod(0o755)

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def run_sweep(self, budget=None, **over):
        s = spec(**{"binary": str(self.bin), **over})
        return sweep.Sweep(s, "inline", self.ev, budget=budget, log=lambda *_: None).run()

    def test_one_valid_record_per_point_and_summary(self):
        out = self.run_sweep()
        self.assertEqual(out["points"], 12)
        self.assertEqual(out["ok"], 12)
        recs = {r["id"]: r for _, r, e in ev.load_all(self.ev) if not e}
        self.assertEqual(len(recs), 13)
        for folder, rec, err in ev.load_all(self.ev):
            errors, _ = ev.validate_record(rec, folder)
            self.assertEqual(errors, [], folder.name)
        p = recs["lab-sweep-test-b-4"]
        self.assertEqual(p["label"], "measured")
        self.assertEqual(p["metrics"]["param_pattern"], "b")
        self.assertEqual(p["metrics"]["psnr_tm"], 27.521)
        self.assertEqual(p["metrics"]["context_halves_psnr_tm"], 30.0)
        self.assertIn("sha256", p["notes"])

    def test_pareto_front_and_budget_pick(self):
        out = self.run_sweep()
        front = [(r["pattern"], r["spp"]) for r in out["pareto"]]
        # c is dominated by a everywhere; b costs 20% more but is 1.5 dB better, so a and b both appear
        self.assertNotIn("c", {f[0] for f in front})
        self.assertIn(("b", 8), front)
        self.assertIn(("a", 1), front)
        self.assertIsNone(out["best_under_budget"])
        # budget 0.5 s: b@4 costs 0.48 and beats a@4 (0.4)
        self.assertEqual(sweep.best_under_budget(sweep.load_points("lab-sweep-test", self.ev), ("psnr_tm", "max"), ("cpu_s", "min"), 0.5)["id"], "lab-sweep-test-b-4")
        out = self.run_sweep(budget=0.5)
        self.assertEqual(out["best_under_budget"]["id"], "lab-sweep-test-b-4")
        pts = sweep.load_points("lab-sweep-test", self.ev)
        self.assertEqual(len(pts), 12)
        best = sweep.best_under_budget(pts, ("psnr_tm", "max"), ("cpu_s", "min"), 0.45)
        self.assertEqual(best["id"], "lab-sweep-test-a-4")

    def test_budget_prunes_points_predicted_over_budget(self):
        out = self.run_sweep(budget=0.25)
        pruned = [e for e in out["events"] if e["event"] == "pruned"]
        # the first invocation (pattern a) measures every spp; later ones drop spp 4 and 8 (0.4-0.96 s predicted)
        self.assertTrue(pruned)
        self.assertTrue(all(float(e["params"]["spp"]) >= 4 for e in pruned))
        self.assertLess(out["points"], 12)

    def test_cli_change_is_recorded_and_stops(self):
        out = self.run_sweep(args=["still", "--break-cli"])
        self.assertTrue(out["stopped"])
        self.assertEqual(out["ok"], 0)
        self.assertEqual(out["points"], 4, "only the first invocation's points are recorded")
        rec = json.loads((self.ev / "lab-sweep-test-a-1" / "result.json").read_text())
        self.assertEqual(rec["metrics"]["status"], "cli_mismatch")
        self.assertIn("unknown option", rec["metrics"]["error"])
        summ = json.loads((self.ev / "lab-sweep-test-summary" / "result.json").read_text())
        self.assertIn("STOPPED", summ["notes"])
        self.assertEqual(sweep.main(["run", str(self._write_spec(args=["still", "--break-cli"])), "--evidence", str(self.tmp / "E2")]), 1)

    def _write_spec(self, **over):
        p = self.tmp / "spec.json"
        p.write_text(json.dumps(spec(binary=str(self.bin), **over)))
        return p

    def test_output_format_change_is_a_failed_point_not_a_crash(self):
        out = self.run_sweep(args=["still", "--spps", "{spp}", "--patterns", "{pattern}", "--no-cost"])
        self.assertEqual(out["ok"], 0)
        self.assertFalse(out["stopped"])
        rec = json.loads((self.ev / "lab-sweep-test-a-2" / "result.json").read_text())
        self.assertEqual(rec["metrics"]["status"], "output_format_changed")

    def test_rebuilt_binary_is_reported(self):
        out = self.run_sweep(args=["still", "--spps", "{spp}", "--patterns", "{pattern}", "--mutate-self"], grid={"pattern": ["a", "b"], "spp": [1]})
        self.assertTrue(any(e["event"] == "binary_changed" for e in out["events"]))
        summ = json.loads((self.ev / "lab-sweep-test-summary" / "result.json").read_text())
        self.assertIn("Binary changed during the sweep", summ["notes"])

    def test_repeats_take_median_cost(self):
        out = self.run_sweep(repeat=3, grid={"pattern": ["a"], "spp": [2]})
        rec = json.loads((self.ev / "lab-sweep-test-a-2" / "result.json").read_text())
        self.assertEqual(rec["metrics"]["repeats"], 3)
        self.assertEqual(rec["metrics"]["quality_deterministic"], "yes")
        self.assertEqual(out["ok"], 1)

    def test_missing_binary_falls_back_or_reports(self):
        out = self.run_sweep(binary=str(self.tmp / "nope"))
        self.assertEqual(out["points"], 0)
        self.assertEqual(out["events"][0]["event"], "binary_missing")
        out = self.run_sweep(binary=str(self.tmp / "nope"), fallback={"binary": str(self.bin)})
        self.assertEqual(out["ok"], 12)

    def test_pareto_helpers(self):
        P = lambda i, q, c: {"id": i, "params": {}, "metrics": {"q": q, "c": c}}  # noqa: E731
        pts = [P("x", 10, 1), P("y", 12, 2), P("z", 11, 3), P("w", 12, 2.5)]
        self.assertEqual([p["id"] for p in sweep.pareto_front(pts, ("q", "max"), ("c", "min"))], ["x", "y"])
        self.assertIsNone(sweep.best_under_budget(pts, ("q", "max"), ("c", "min"), 0.5))
        a, b = sweep.fit_linear([1, 2, 4], [0.1, 0.2, 0.4])
        self.assertAlmostEqual(a, 0.0, places=9)
        self.assertAlmostEqual(b, 0.1, places=9)


if __name__ == "__main__":
    unittest.main()
