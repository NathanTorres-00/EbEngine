"""Leaf fixture: deterministic selftest (clear lamina Fresnel transmission, engine port) and the
measured conclusions when the study outputs exist (~1 s)."""
import os, subprocess, sys, unittest
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import analyze  # noqa: E402


class Leaf(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        subprocess.run([os.path.join(HERE, "..", "..", "Reference", "build.sh")], check=True, capture_output=True)

    def test_selftest(self):
        r = subprocess.run([analyze.BIN, "selftest"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout)

    @unittest.skipUnless(os.path.exists(os.path.join(analyze.OUT, "bsdf.json")), "run analyze.py first")
    def test_conclusions(self):
        res, _ = analyze.analyse()
        self.assertGreater(res["T_ratio_to_reference"]["valley_T_through"][1], 2.0)
        self.assertGreater(res["valley_over_transport_T"][1], 3.0)
        for t in ("0", "45", "70"):
            r = res["backlit"][t]["luma_rel_rmse"]
            self.assertLess(r["candidate"], 0.5 * r["valley"])

    def test_model_normalisation(self):
        import numpy as np
        mu = (np.arange(2000) + .5) / 2000
        for a in (0.0, .29, 1.0):  # hemispherical transmittance at normal incidence = 1
            self.assertAlmostEqual(float((analyze.model(a, 1.0, mu) * 2 * np.pi * mu).mean()), 1.0, places=5)


if __name__ == "__main__":
    unittest.main()
