"""Deterministic checks of the volume-pass prototype (src/falls_volume.cpp), ~30 s."""
import os, subprocess, sys, unittest
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, "Lab"))
import metrics  # noqa: E402
BIN = os.path.join(ROOT, "Experiments", "realism", "out", "bin", "falls_volume")
OUT = os.path.join(ROOT, "Experiments", "realism", "out", "volume", "test")


def render(name, n, h, w, hh, env):
    os.makedirs(OUT, exist_ok=True)
    subprocess.run([BIN, os.path.join(OUT, name), str(n), str(h), str(w), str(hh), "1"], check=True,
                   capture_output=True, env={**os.environ, **env})
    return metrics.read_image(os.path.join(OUT, name + ".pfm"))[0].astype(np.float64)


class Volume(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        subprocess.run([os.path.join(ROOT, "Reference", "build.sh")], check=True, capture_output=True)

    def test_furnace_diffusion_conserves(self):
        for src in ("grid", "sample"):
            a = render("furnace-" + src, 1, .08, 64, 36, {"EB_VOL_FURNACE": "1", "EB_VOL_SOURCE": src})
            self.assertLess(np.abs(a - 1).max(), 1e-3)

    def test_furnace_octave_loses_energy(self):
        a = render("furnace-octave", 8, .08, 64, 36, {"EB_VOL_FURNACE": "1", "EB_VOL_MODEL": "octave"})
        self.assertLess(a.min(), 0.5)  # the documented failure of octaves in a thick conservative sheet

    def test_deterministic(self):
        a = render("det-a", 1, .08, 64, 36, {})
        b = render("det-b", 1, .08, 64, 36, {})
        self.assertEqual(np.abs(a - b).max(), 0.0)
        self.assertTrue(np.isfinite(a).all())

    def test_diffusion_brighter_than_octave_in_falls(self):
        d = render("fx-diff", 1, .08, 64, 36, {})
        o = render("fx-oct", 8, .08, 64, 36, {"EB_VOL_MODEL": "octave"})
        crop = (slice(4, 31), slice(19, 45))
        self.assertGreater((d[crop] @ [.2126, .7152, .0722]).mean(), 2 * (o[crop] @ [.2126, .7152, .0722]).mean())


if __name__ == "__main__":
    unittest.main()
