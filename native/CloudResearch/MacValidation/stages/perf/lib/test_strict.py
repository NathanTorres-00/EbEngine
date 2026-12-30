"""Strict reference mode checks (Linux, < 1 s)."""
import json, sys, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import strict


class StrictTest(unittest.TestCase):
    def test_selftest(self):
        r = strict.selftest()
        self.assertTrue(r["a4"]["comparable"])
        self.assertFalse(r["studyC"]["comparable"])

    def test_committed_spec_matches_records(self):
        committed = json.loads(strict.DEFAULT_SPEC.read_text())
        if committed["settings"]["status"] == "verified":
            self.skipTest("spec rebuilt from the Mac's FieldC spec.json")
        self.assertEqual(committed, strict.build_spec())

    def test_missing_settings_not_comparable(self):
        a4, spec = strict.a4_as_run()
        del a4["settings"]
        r = strict.check(a4, spec)
        self.assertFalse(r["comparable"])
        self.assertIn("run records no EB_ settings", r["reasons"])

    def test_path_variables_ignored(self):
        a4, spec = strict.a4_as_run()
        a4["settings"]["EB_FLOW"] = "/tmp/elsewhere/flow.bin"
        self.assertTrue(strict.check(a4, spec)["comparable"])


if __name__ == "__main__":
    unittest.main()
