"""Run Tests/run-all.sh against a synthetic tree (EB_TEST_ROOT) and check discovery and exit codes."""
import json
import os
import subprocess
import tempfile
import unittest
from pathlib import Path

RUNNER = Path(__file__).resolve().parent / "run-all.sh"


class RunAll(unittest.TestCase):
    def test_discovery_and_summary(self):
        with tempfile.TemporaryDirectory() as t:
            root = Path(t)
            (root / "A").mkdir()
            (root / "A" / "test_ok.py").write_text("import unittest\nclass T(unittest.TestCase):\n def test(self): pass\n")
            (root / "B").mkdir()
            (root / "B" / "test_bad.py").write_text("import unittest\nclass T(unittest.TestCase):\n def test(self): self.fail('x')\n")
            (root / "E").mkdir()
            (root / "E" / "test_script.py").write_text("assert 1 + 1 == 2\nprint('ok')\n")
            (root / "C" / "tests").mkdir(parents=True)
            sh = root / "C" / "tests" / "run.sh"
            sh.write_text("#!/bin/sh\nexit 0\n")
            sh.chmod(0o755)
            (root / "D" / "node_modules").mkdir(parents=True)
            (root / "D" / "node_modules" / "test_hidden.py").write_text("raise SystemExit(1)\n")
            report = root / "r.json"
            env = dict(os.environ, EB_TEST_ROOT=str(root))
            p = subprocess.run([str(RUNNER), "--json", str(report)], env=env, capture_output=True, text=True)
            self.assertEqual(p.returncode, 1, p.stdout + p.stderr)
            r = json.loads(report.read_text())
            names = {s["name"]: s["result"] for s in r["suites"]}
            self.assertEqual(names, {"python:A": "PASS", "python:B": "FAIL", "python:E": "PASS",
                                     "script:C/tests/run.sh": "PASS"})
            self.assertIn("suites: 4  pass: 3  fail: 1", p.stdout)
            p = subprocess.run([str(RUNNER), "--filter", "python:A"], env=env, capture_output=True, text=True)
            self.assertEqual(p.returncode, 0)


if __name__ == "__main__":
    unittest.main()
