"""Re-runs the atmosphere validation (~25 s on 2 cores) and checks its conclusions."""
import json, os, subprocess, sys, tempfile, unittest
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)


class Atmosphere(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import analyze
        subprocess.run([os.path.join(HERE, "..", "..", "Reference", "build.sh")], check=True, capture_output=True)
        cls.tmp = tempfile.mkdtemp()
        out = os.path.join(cls.tmp, "v.json")
        subprocess.run([analyze.BIN, "validate", out, "2"], check=True, capture_output=True)
        cls.d = json.load(open(out))
        cls.sky = analyze.sky_errors(cls.d)

    def test_transmittance_lut(self):
        self.assertLess(self.d["transmittance_lut"]["max_abs_error"], 0.02)

    def test_skyview_interpolation(self):
        for s in self.sky:
            self.assertLess(s["lut_vs_direct_rel_luma"]["max"], 0.01)

    def test_single_scattering_integrator(self):
        for s in self.sky:
            self.assertLess(s["single_vs_single_mc_rel_luma"]["mean"], 0.03)

    def test_full_model_vs_mc(self):
        s22 = [s for s in self.sky if abs(s["sun_elevation_deg"] - 22) < 1][0]
        self.assertLess(s22["lut_vs_mc_rel_luma"]["mean"], 0.08)


if __name__ == "__main__":
    unittest.main()
