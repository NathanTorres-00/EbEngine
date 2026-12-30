"""Quick deterministic checks of the waterfall look fixtures (needs Geometry/shim)."""
import json, os, subprocess, sys, unittest
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, "Lab"))


@unittest.skipUnless(os.path.isdir(os.path.join(ROOT, "Geometry", "shim")), "Geometry/shim (Perf agent) missing")
class Sheet(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        subprocess.run([os.path.join(HERE, "build.sh")], check=True, capture_output=True)
        subprocess.run([os.path.join(ROOT, "Reference", "build.sh")], check=True, capture_output=True)
        import sheet_study as S
        cls.S = S
        os.makedirs(S.OUT, exist_ok=True)
        for exe, var in (("falls_port_current", "current"), ("falls_port_ridge", "candidate")):
            subprocess.run([os.path.join(S.BIN, exe), var, os.path.join(S.OUT, "test-" + var), "1048", "2"],
                           check=True, capture_output=True)
        r = subprocess.run([os.path.join(S.BIN, "falls_ref"), os.path.join(S.OUT, "test-ref"), "1", "2", "64", "36"],
                           check=True, capture_output=True, text=True)
        cls.ref_info = json.loads(r.stdout.strip().splitlines()[-1])

    def load(self, name):
        import metrics
        return metrics.read_image(os.path.join(self.S.OUT, name + ".pfm"))[0].astype(np.float64)

    def test_ports_deterministic_and_finite(self):
        a = self.load("test-current")
        self.assertTrue(np.isfinite(a).all())
        subprocess.run([os.path.join(self.S.BIN, "falls_port_current"), "current",
                        os.path.join(self.S.OUT, "test-current-b"), "1048", "1"], check=True, capture_output=True)
        self.assertEqual(np.abs(a - self.load("test-current-b")).max(), 0.0)

    def test_candidate_removes_fine_strands(self):
        lc = self.load("test-current") @ self.S.LUMA
        lk = self.load("test-candidate") @ self.S.LUMA
        fc, _, _ = self.S.lateral_spectrum_full(lc)
        fk, _, _ = self.S.lateral_spectrum_full(lk)
        self.assertLess(fk["lt4px"], 0.5 * fc["lt4px"])

    def test_reference_majorants_hold(self):
        self.assertEqual(self.ref_info["majorant_violations"], 0)
        self.assertTrue(np.isfinite(self.load("test-ref")).all())


if __name__ == "__main__":
    unittest.main()
