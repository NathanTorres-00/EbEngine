"""Terrain study checks (~30 s): the erosion-bake patch reproduces the baked heights through the
production groundY(), and the measured contrasts hold."""
import os, subprocess, sys, unittest
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, HERE)


@unittest.skipUnless(os.path.isdir(os.path.join(ROOT, "Geometry", "shim")), "Geometry/shim (Perf agent) missing")
class Terrain(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import terrain_study as T
        cls.T = T
        cls.res = T.main(["--no-evidence"])

    def test_closed_basins_removed(self):
        self.assertGreater(self.res["engine"]["depression_area_fraction"], 0.2)
        self.assertLess(self.res["eroded_100"]["depression_area_fraction"], 0.01)

    def test_patch_reproduces_bake(self):
        T = self.T
        out = os.path.join(T.OUT, "patched-nodes.f32")
        exe = os.path.join(os.path.dirname(T.BIN), "terrain_patched")
        subprocess.run([exe, "dump", out, str(T.X0), str(T.Z0), str(T.DX), str(T.NX), str(T.NZ),
                        os.path.join(T.OUT, "assets")], check=True, capture_output=True)
        plain = os.path.join(T.OUT, "plain-nodes.f32")
        subprocess.run([T.BIN, "dump", plain, str(T.X0), str(T.Z0), str(T.DX), str(T.NX), str(T.NZ), T.ASSETS],
                       check=True, capture_output=True)
        p = np.fromfile(out, dtype=np.float32).reshape(T.NZ, T.NX).astype(np.float64)
        q = np.fromfile(plain, dtype=np.float32).reshape(T.NZ, T.NX).astype(np.float64)
        delta = T.load("eroded100") - T.load("engine")
        m = T.far_mask()
        m[:, -2:] = m[-2:, :] = False
        self.assertLess(np.abs((p - q) - delta)[m].max(), 1e-3)


if __name__ == "__main__":
    unittest.main()
