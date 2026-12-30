"""Tests for native/CloudResearch/Lab/evidence.py (validator, baselines, comparison)."""
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

LAB = Path(__file__).resolve().parent.parent / "Lab"
sys.path.insert(0, str(LAB))
import evidence as ev  # noqa: E402


def good(rid="lab-test-001", **over):
    rec = {
        "id": rid, "title": "t", "owner": "lab", "date": "2026-12-30", "label": "measured",
        "summary": "s", "hardware": {"cpu": "x86", "cores": 4, "os": "Linux", "gpu": None},
        "revision": "abc", "command": "python3 x.py", "metrics": {"wall_s": 1.0, "psnr_db": 40.0},
        "baseline": None, "images": [], "notes": "",
    }
    rec.update(over)
    return rec


class Validate(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())

    def tearDown(self):
        shutil.rmtree(self.tmp)

    def write(self, rec, name=None):
        d = self.tmp / (name or rec["id"])
        d.mkdir(parents=True, exist_ok=True)
        (d / "result.json").write_text(json.dumps(rec))
        return d

    def test_good_record(self):
        d = self.write(good())
        e, w = ev.validate_record(good(), d)
        self.assertEqual(e, [])
        self.assertEqual(w, [])

    def test_missing_and_bad_fields(self):
        rec = good(label="fast", owner="bob", date="30/12/2026")
        del rec["notes"]
        e, _ = ev.validate_record(rec)
        joined = " ".join(e)
        self.assertIn("missing field 'notes'", joined)
        self.assertIn("label 'fast'", joined)
        self.assertIn("owner 'bob'", joined)
        self.assertIn("date", joined)

    def test_id_folder_mismatch_and_prefix(self):
        d = self.write(good(), name="other")
        e, _ = ev.validate_record(good(), d)
        self.assertTrue(any("differs from folder" in x for x in e))
        _, w = ev.validate_record(good(rid="x-1"))
        self.assertTrue(any("owner prefix" in x for x in w))

    def test_hardware_keys_and_metric_types(self):
        rec = good(hardware={"cpu": "x"}, metrics={"ok": 1, "bad": True})
        e, _ = ev.validate_record(rec)
        self.assertTrue(any("hardware missing 'gpu'" in x for x in e))
        self.assertTrue(any("metric 'bad'" in x for x in e))

    def test_measured_needs_command(self):
        e, _ = ev.validate_record(good(command=" "))
        self.assertTrue(any("reproduction command" in x for x in e))
        e, _ = ev.validate_record(good(command="", label="hypothesized"))
        self.assertEqual(e, [])

    def test_images_checked(self):
        rec = good(images=["missing.png"])
        d = self.write(rec)
        e, _ = ev.validate_record(rec, d)
        self.assertTrue(any("not found" in x for x in e))

    def test_validate_all_reports_bad_json(self):
        (self.tmp / "lab-broken").mkdir()
        (self.tmp / "lab-broken" / "result.json").write_text("{nope")
        self.write(good())
        rep = {r["id"]: r for r in ev.validate_all(self.tmp)}
        self.assertTrue(rep["lab-broken"]["errors"])
        self.assertFalse(rep["lab-test-001"]["errors"])

    def test_cli_exit_codes(self):
        self.write(good())
        cmd = [sys.executable, str(LAB / "evidence.py"), "--evidence", str(self.tmp), "validate"]
        self.assertEqual(subprocess.run(cmd, capture_output=True).returncode, 0)
        self.write(good(rid="lab-bad", label="nope"))
        self.assertEqual(subprocess.run(cmd, capture_output=True).returncode, 1)


class Baselines(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.ev = self.tmp / "Evidence"
        self.bl = self.tmp / "baselines.json"
        for rec in (good("lab-base"), good("lab-run", metrics={"wall_s": 1.5, "psnr_db": 41.0}),
                    good("lab-hist", label="historical", hardware={"cpu": "Apple M1 Pro", "cores": 10,
                                                                    "os": "macOS", "gpu": "M1 Pro"})):
            d = self.ev / rec["id"]
            d.mkdir(parents=True)
            (d / "result.json").write_text(json.dumps(rec))

    def tearDown(self):
        shutil.rmtree(self.tmp)

    def test_register_and_compare(self):
        ev.register_baseline("main", "lab-base", self.ev, self.bl)
        with self.assertRaises(ValueError):
            ev.register_baseline("main", "lab-base", self.ev, self.bl)
        rep = ev.compare("lab-run", "main", (), self.ev, self.bl)
        self.assertTrue(rep["comparable"])
        self.assertEqual(rep["regressions"], ["wall_s"])
        self.assertEqual(rep["improvements"], ["psnr_db"])
        self.assertIn("host", rep)
        self.assertIn("host_git", rep)

    def test_rules_and_tolerance(self):
        ev.register_baseline("main", "lab-base", self.ev, self.bl)
        rules = [ev.parse_rule("wall_s:lower:0.6"), ev.parse_rule("psnr_db:higher:2:abs")]
        rep = ev.compare("lab-run", "main", rules, self.ev, self.bl)
        self.assertEqual(rep["regressions"], [])
        self.assertEqual(rep["improvements"], [])

    def test_cross_hardware_not_comparable(self):
        ev.register_baseline("mac", "lab-hist", self.ev, self.bl)
        rep = ev.compare("lab-run", "mac", (), self.ev, self.bl)
        self.assertFalse(rep["comparable"])
        self.assertEqual(rep["regressions"], [])
        self.assertTrue(all(r["status"] in ("not-comparable", "missing", "non-numeric", "unranked")
                            for r in rep["rows"]))
        cmd = [sys.executable, str(LAB / "evidence.py"), "--evidence", str(self.ev), "--baselines", str(self.bl),
               "compare", "lab-run", "--baseline", "mac"]
        self.assertEqual(subprocess.run(cmd, capture_output=True).returncode, 3)

    def test_directions(self):
        self.assertEqual(ev.default_direction("psnr_db"), "higher")
        self.assertEqual(ev.default_direction("ssim"), "higher")
        self.assertEqual(ev.default_direction("wall_s"), "lower")
        self.assertEqual(ev.default_direction("max_error"), "lower")
        self.assertIsNone(ev.default_direction("spp"))
        with self.assertRaises(ValueError):
            ev.parse_rule("x:up:1")

    def test_scaffold_validates_once_filled(self):
        rec = ev.scaffold("lab-new", "lab", "measured", "title")
        rec.update(summary="s", command="c", metrics={"a": 1})
        if not rec["revision"]:
            rec["revision"] = "unknown"
        e, _ = ev.validate_record(rec)
        self.assertEqual(e, [])


class RealEvidence(unittest.TestCase):
    def test_repository_evidence_validates(self):
        """Every committed Evidence/*/result.json must pass (warnings allowed)."""
        bad = [r for r in ev.validate_all() if r["errors"]]
        self.assertEqual(bad, [], json.dumps(bad, indent=1))


if __name__ == "__main__":
    unittest.main()
