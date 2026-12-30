"""Re-renders the bubble scene fixture and checks the measured conclusions."""
import os, subprocess, sys, unittest
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)


class BubbleStudy(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        subprocess.run([os.path.join(HERE, "..", "..", "Reference", "build.sh")], check=True, capture_output=True)
        import analyze
        cls.A = analyze
        os.makedirs(analyze.OUT, exist_ok=True)
        subprocess.run([analyze.BIN, "scene", analyze.OUT, "2"], check=True, capture_output=True)
        subprocess.run([analyze.BIN, "closeup", analyze.OUT, "2"], check=True, capture_output=True)
        cls.m = analyze.region_metrics("scene")
        cls.c = analyze.region_metrics("closeup")

    def test_current_core_lacks_haze(self):
        self.assertLess(self.m["current"]["core_g_over_r"], 0.75 * self.m["exact_core_g_over_r"])

    def test_candidate_core_chroma(self):
        self.assertLess(abs(self.m["candidate"]["core_g_over_r"] / self.m["exact_core_g_over_r"] - 1), 0.03)

    def test_candidate_closer(self):
        for k in ("rmse_inside",):
            self.assertLess(self.m["candidate"][k], 0.7 * self.m["current"][k])
            self.assertLess(self.m["valleyfix"][k], 0.7 * self.m["valley"][k])


    def test_candidate2_core_both_views(self):
        # Round two: the wide off-screen exit estimate fixes the close-up core (round one 0.887x).
        for m in (self.m, self.c):
            self.assertLess(abs(m["candidate2"]["core_luma_ratio"] - 1), 0.05)
            self.assertLessEqual(m["candidate2"]["rmse_inside"], m["candidate"]["rmse_inside"] * 1.01)
        self.assertLess(self.c["candidate"]["core_luma_ratio"], 0.9)  # the documented regression


if __name__ == "__main__":
    unittest.main()
