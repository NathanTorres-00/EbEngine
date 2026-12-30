"""Tests for Lab/regress.py and run-all.sh --regress: append-only history, hardware-keyed
comparison, suite and metric regressions, absolute bounds, determinism-hash warnings."""
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "Lab"))
import regress  # noqa: E402

TH = {"metrics": [
    {"name": "probe.render_ms", "direction": "lower", "rel_tol": 0.2},
    {"name": "probe.psnr", "direction": "higher", "rel_tol": 0.01},
    {"name": "probe.hash", "equal": True},
    {"name": "probe.loo", "max": 20},
]}


def entry(hw="A", suites=None, **probes):
    return {"time": "t", "revision": {"sha": "abc", "dirty": False}, "hardware_key": hw,
            "suites": {k: {"result": v, "seconds": 1} for k, v in (suites or {}).items()},
            "probes": probes, "evidence": {"records": 5, "invalid": 0}, "tracked": {}}


class Regress(unittest.TestCase):
    def test_no_regression_within_tolerance(self):
        r = regress.check([entry(render_ms=100, psnr=40, hash="x", loo=15), entry(render_ms=115, psnr=39.8, hash="x", loo=15)], TH)
        self.assertEqual(r["status"], "ok", r)

    def test_timing_regression_only_on_same_hardware(self):
        es = [entry("A", render_ms=100), entry("B", render_ms=50), entry("A", render_ms=130)]
        r = regress.check(es, TH)
        self.assertEqual(r["status"], "regression")
        self.assertTrue(any("render_ms: 100 -> 130" in x for x in r["regressions"]), r["regressions"])
        # newest on hardware B compares with nothing (no earlier B entry): no timing comparison
        r = regress.check([entry("A", render_ms=100), entry("B", render_ms=500)], TH)
        self.assertEqual(r["status"], "ok")
        self.assertIsNone(r["compared_with"])

    def test_quality_direction_and_absolute_bound(self):
        r = regress.check([entry(psnr=40), entry(psnr=39)], TH)
        self.assertEqual(r["status"], "regression")
        r = regress.check([entry(psnr=40), entry(psnr=41)], TH)
        self.assertEqual(r["status"], "ok")
        r = regress.check([entry(loo=25)], TH)   # bound applies without history
        self.assertEqual(r["status"], "regression")

    def test_suite_pass_to_fail_and_hash_change(self):
        r = regress.check([entry(suites={"python:Lab": "PASS"}, hash="x"), entry(suites={"python:Lab": "FAIL", "npm:New": "FAIL"}, hash="y")], TH)
        self.assertIn("suite python:Lab: PASS -> FAIL", r["regressions"])
        self.assertTrue(any("new suite" in w for w in r["warnings"]))
        self.assertTrue(any("probe.hash changed" in w for w in r["warnings"]))

    def test_history_is_append_only(self):
        with tempfile.TemporaryDirectory() as t:
            h = Path(t) / "history.jsonl"
            regress.append(entry(render_ms=1), h)
            first = h.read_bytes()
            regress.append(entry(render_ms=2), h)
            self.assertTrue(h.read_bytes().startswith(first))
            self.assertEqual([e["probes"]["render_ms"] for e in regress.load(h)], [1, 2])

    def test_record_cli_and_run_all_regress(self):
        with tempfile.TemporaryDirectory() as t:
            root = Path(t) / "tree"
            (root / "A").mkdir(parents=True)
            (root / "A" / "test_ok.py").write_text("import unittest\nclass T(unittest.TestCase):\n def test(self): pass\n")
            hist = Path(t) / "h.jsonl"
            env = dict(os.environ, EB_TEST_ROOT=str(root), EB_REGRESS_HISTORY=str(hist), EB_REGRESS_NO_PROBES="1")
            runner = HERE / "run-all.sh"
            for _ in range(2):
                p = subprocess.run([str(runner), "--regress"], env=env, capture_output=True, text=True)
                self.assertEqual(p.returncode, 0, p.stdout + p.stderr)
                self.assertIn("regression check: ok", p.stdout)
            es = regress.load(hist)
            self.assertEqual(len(es), 2)
            self.assertEqual(es[1]["suites"], {"python:A": {"result": "PASS", "seconds": es[1]["suites"]["python:A"]["seconds"]}})
            self.assertEqual(es[0]["hardware_key"], es[1]["hardware_key"])
            # break the suite: the third run reports a regression and fails
            (root / "A" / "test_ok.py").write_text("import unittest\nclass T(unittest.TestCase):\n def test(self): self.fail()\n")
            p = subprocess.run([str(runner), "--regress"], env=env, capture_output=True, text=True)
            self.assertEqual(p.returncode, 2, p.stdout)
            self.assertIn("REGRESSION suite python:A: PASS -> FAIL", p.stdout)

    def test_probes_run_and_are_labelled(self):
        pr = regress.probe_metrics()
        self.assertGreater(pr["metrics_compare_256x144_ms"], 0)
        e = regress.make_entry(None, {"x_ms": 1.0}, {"metrics": []})
        self.assertEqual(e["probes"]["label"], "measured")
        self.assertEqual(len(e["hardware_key"]), 12)


if __name__ == "__main__":
    unittest.main()
