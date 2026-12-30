"""Camera audit checks (deterministic, ~10 s; needs the terrain tool for groundY)."""
import os, sys, unittest
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, HERE)
import camera_audit as C  # noqa: E402
import exposure_cuts as X  # noqa: E402


class Camera(unittest.TestCase):
    def test_port_endpoints(self):  # hand-checked against Expedition.swift
        o, l, lens, focus, ap = C.expedition(0, 0, False, {"shot3": 0.0})
        np.testing.assert_allclose(o, [-19, 46, -35])
        np.testing.assert_allclose(l, [4, 6, 39])
        o, l, lens, focus, ap = C.expedition(7, 119, False, {"shot3": 0.0})
        np.testing.assert_allclose(o, [-10, 24, -22])
        self.assertAlmostEqual(lens, 1.85)
        o, l, lens, focus, ap = C.expedition(3, 191, False, {"shot3": 0.0})
        self.assertAlmostEqual(focus, 0.91)
        self.assertEqual(ap, 0.008)

    def test_derivatives_of_a_cubic(self):
        t = np.arange(48) / C.FPS
        v, a, j = C.derivs((t ** 3)[:, None])
        np.testing.assert_allclose(j[3:-3, 0], 6.0, rtol=1e-9)

    def test_smootherstep_lowers_dive_jerk(self):
        g = {"shot3": 0.0}
        p, _ = C.audit(False, dict(g, ins2a=np.zeros(192), ins2b=np.zeros(192)))
        f, _ = C.audit(False, dict(g, ins2a=np.zeros(192), ins2b=np.zeros(192)), fix=True)
        self.assertLess(f[5]["jerk_m_s3_max"], 0.6 * p[5]["jerk_m_s3_max"])

    def test_thin_lens_ratio(self):
        rows = C.dof(C.audit(False, {"shot3": 0.0, "ins2a": np.zeros(192), "ins2b": np.zeros(192)})[0], False)
        r = [x for x in rows if x["shot"] == "Dew"][0]
        f = r["full_frame"]["focal_mm"] / 1e3
        self.assertAlmostEqual(r["full_frame"]["thin_lens_over_engine_blur"], r["focus_m"] / (r["focus_m"] - f))

    def test_exposure_analysis(self):
        keys = np.full(1440, 0.18)
        keys[768:960] = 0.36  # River one stop brighter
        res = X.analyse(keys)
        jumps = {c["cut"]: c["jump_stops"] for c in res["cuts"]}
        self.assertAlmostEqual(jumps["Dew->River"], 1.0)
        self.assertAlmostEqual(jumps["River->Dive"], -1.0)
        self.assertAlmostEqual(res["max_abs_cut_jump_stops"], 1.0)
        g = np.full((4, 4, 3), 118, np.uint8)  # sRGB 118 ~ 18% grey
        self.assertAlmostEqual(X.log_average(g), 0.18, delta=0.005)


if __name__ == "__main__":
    unittest.main()
