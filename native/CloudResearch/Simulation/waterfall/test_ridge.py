"""Deterministic tests for the waterfall ridge study (Linux, no GPU)."""
import os, shutil, subprocess, sys, tempfile, unittest
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
import ridge


class PortMatchesHeader(unittest.TestCase):
    def test_cascade_port(self):
        cxx = shutil.which("c++") or shutil.which("g++") or shutil.which("clang++")
        if not cxx:
            self.skipTest("no C++ compiler")
        with tempfile.TemporaryDirectory() as d:
            exe = os.path.join(d, "dump")
            subprocess.run([cxx, "-std=c++17", "-O0", os.path.join(HERE, "tools", "cascade_dump.cpp"), "-o", exe], check=True)
            rows = np.loadtxt(subprocess.run([exe], check=True, capture_output=True, text=True).stdout.splitlines())
        x, t = rows[:, 0], rows[:, 1]
        self.assertLess(np.abs(ridge.discharge_current(x, t) - rows[:, 2]).max(), 2e-5)
        self.assertLess(np.abs(ridge.lip(x) - rows[:, 3]).max(), 2e-5)
        self.assertLess(np.abs(ridge.speed(x, t) - rows[:, 4]).max(), 2e-5)
        self.assertLess(np.abs(ridge.crest_height_current(x, t) - rows[:, 5]).max(), 2e-5)


class Proposed(unittest.TestCase):
    def setUp(self):
        self.m = ridge.measure()

    def test_mass_conserved(self):
        d = self.m["total_discharge"]
        self.assertAlmostEqual(d["proposed"] / d["current"], 1.0, delta=1e-3)

    def test_envelope_ridge_removed(self):
        e = self.m["discharge_envelope"]
        self.assertGreater(e["ridge_index_current"], 0.5)
        self.assertLess(abs(e["ridge_index_proposed"]), 0.01)

    def test_veil_flat(self):
        for k in ("veil_cover_age0.40", "veil_cover_age0.80"):
            self.assertLess(abs(self.m[k]["ridge_index_proposed"]), 0.02)
        self.assertGreater(self.m["veil_cover_age0.80"]["ridge_index_current"], 0.4)

    def test_constants_in_patch(self):
        patch = open(os.path.join(HERE, "patches", "ridge-core.patch")).read()
        self.assertIn("kNorm=%sf" % ("%.5f" % ridge.K_NORM).lstrip("0"), patch)
        self.assertIn("kPlateau=%sf" % ("%.5f" % ridge.Q_PLATEAU).lstrip("0"), patch)

    def test_shader_formula_matches_port(self):
        # Valley.metal patch: mass = 1 - exp(-1000 * voids * thickness)
        x, t, age = np.linspace(5, 9, 101), 0.3, 0.55
        bank = ridge.smooth(5.08, 5.54, x) * (1 - ridge.smooth(8.48, 8.94, x))
        voids = .01 + .33 * (1 - np.exp(-age / (.15 + .20 * bank)))
        mass = 1 - np.exp(-1000 * voids * ridge.veil_thickness_proposed(x, t, age))
        self.assertLess(np.abs(mass - ridge.veil_cover_proposed(x, t, age)).max(), 1e-9)


class Patches(unittest.TestCase):
    def test_apply_and_compile(self):
        if not shutil.which("patch"):
            self.skipTest("no patch tool")
        shim = os.path.join(REPO, "native", "CloudResearch", "Geometry", "shim")
        with tempfile.TemporaryDirectory() as d:
            shutil.copytree(os.path.join(REPO, "native", "Phase6731", "Core"), os.path.join(d, "native", "Phase6731", "Core"))
            shutil.copytree(os.path.join(REPO, "native", "Phase6731", "Metal"), os.path.join(d, "native", "Phase6731", "Metal"))
            for p in (os.path.join(HERE, "patches", "ridge-core.patch"),
                      os.path.join(REPO, "native", "CloudResearch", "Shaders", "Look", "ridge-veil.patch")):
                subprocess.run(["patch", "-p1", "-s", "-i", p], cwd=d, check=True)
            cxx = shutil.which("clang++") or shutil.which("c++")
            if cxx and os.path.isdir(shim):
                subprocess.run([cxx, "-std=c++17", "-fsyntax-only", "-DEB_CREST", "-DEB_OPTICS", "-I", shim,
                                os.path.join(d, "native", "Phase6731", "Core", "Scene.cpp")], check=True)


if __name__ == "__main__":
    unittest.main()
