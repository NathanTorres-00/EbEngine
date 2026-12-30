"""Reference set: the cheap references re-render bit-identically and every present reference meets
its convergence criterion (~30 s; the falls chunks are checked only if present)."""
import json, os, subprocess, sys, unittest
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import make_refs  # noqa: E402


class Refs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        subprocess.run([os.path.join(HERE, "..", "build.sh")], check=True, capture_output=True)
        cls.man = json.load(open(make_refs.MANIFEST))

    def test_criterion_recorded_and_met(self):
        for name, r in self.man["references"].items():
            m = r["measured"]
            self.assertTrue(m["converged"], name)
            self.assertGreaterEqual(m["psnr_half_vs_half_db"], r["criterion"]["threshold_db"], name)
            self.assertAlmostEqual(m["estimated_reference_psnr_db"] - m["psnr_half_vs_half_db"], 6.0206, places=3)

    def test_cheap_references_regenerate_identically(self):
        for name in ("bubble-closeup", "lupine-petal"):
            self.assertEqual(make_refs.main(["--verify-render", name]), 0, name)

    def test_check_present(self):
        names = [n for n, r in self.man["references"].items()
                 if all(os.path.exists(make_refs.chunk_path(n, h, s)) for h in ("A", "B") for s in r["seeds"][h])]
        if not names:
            self.skipTest("no reference chunks rendered (run make_refs.py)")
        self.assertEqual(make_refs.main(["--check"] + names), 0)

    def test_previews_small(self):
        for name in self.man["references"]:
            self.assertLess(os.path.getsize(os.path.join(HERE, name + ".png")), 400_000)


if __name__ == "__main__":
    unittest.main()
