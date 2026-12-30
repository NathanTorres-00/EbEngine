"""Known-answer tests for native/CloudResearch/Lab/metrics.py."""
import math
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "Lab"))
import metrics as m  # noqa: E402


class ScalarErrors(unittest.TestCase):
    def test_psnr_constant_offset(self):
        a = np.full((32, 32, 3), 0.5)
        b = a + 0.1                       # mse = 0.01 -> 20 dB at peak 1
        self.assertAlmostEqual(m.psnr(b, a), 20.0, places=9)
        self.assertAlmostEqual(m.psnr(b * 255, a * 255, peak=255), 20.0, places=9)

    def test_psnr_identical_is_inf(self):
        a = np.random.default_rng(1).random((8, 8))
        self.assertEqual(m.psnr(a, a), math.inf)

    def test_rmse_and_relative(self):
        ref = np.full((4, 4), 2.0)
        cand = np.full((4, 4), 2.5)
        self.assertAlmostEqual(m.rmse(cand, ref), 0.5)
        self.assertAlmostEqual(m.relative_error(cand, ref, eps=0.0), 0.25)
        self.assertAlmostEqual(m.relmse(cand, ref, eps=0.0), 0.0625)

    def test_max_error_location(self):
        a = np.zeros((10, 20, 3))
        b = a.copy()
        b[7, 13, 2] = 0.4
        b[2, 3, 0] = 0.1
        r = m.max_error(b, a)
        self.assertEqual((r["y"], r["x"], r["channel"]), (7, 13, 2))
        self.assertAlmostEqual(r["value"], 0.4)

    def test_shape_mismatch(self):
        with self.assertRaises(ValueError):
            m.mse(np.zeros((2, 2)), np.zeros((2, 3)))

    def test_percentiles_and_histogram(self):
        a = np.zeros(100)
        b = (np.arange(100) + 0.5) / 100.0   # bin centres, no edge ties
        p = m.error_percentiles(b, a, qs=(50, 100))
        self.assertAlmostEqual(p["p100"], 0.995)
        self.assertAlmostEqual(p["p50"], 0.5)
        h = m.error_histogram(b, a, bins=10, max_value=1.0)
        self.assertEqual(sum(h["counts"]), 100)
        self.assertEqual(h["counts"], [10] * 10)


class SSIM(unittest.TestCase):
    def test_identical_is_one(self):
        a = np.random.default_rng(2).random((40, 50, 3))
        s = m.ssim(a, a)
        self.assertEqual(s["mean"], 1.0)
        self.assertEqual(s["luma"], 1.0)
        self.assertEqual(len(s["channels"]), 3)

    def test_constant_images_closed_form(self):
        # sigma terms vanish: SSIM = (2 mu_a mu_b + c1) / (mu_a^2 + mu_b^2 + c1)
        a = np.full((20, 20), 0.5)
        b = np.full((20, 20), 0.6)
        c1 = 0.01 ** 2
        expect = (2 * 0.5 * 0.6 + c1) / (0.25 + 0.36 + c1)
        self.assertAlmostEqual(m.ssim(a, b)["mean"], expect, places=10)

    def test_noise_lowers_and_symmetric(self):
        rng = np.random.default_rng(3)
        a = rng.random((48, 48))
        b = np.clip(a + rng.normal(0, 0.1, a.shape), 0, 1)
        s1, s2 = m.ssim(a, b)["mean"], m.ssim(b, a)["mean"]
        self.assertLess(s1, 0.99)
        self.assertGreater(s1, 0.0)
        self.assertAlmostEqual(s1, s2, places=12)

    def test_map_is_valid_region(self):
        a = np.zeros((30, 40))
        self.assertEqual(m.ssim_map(a, a).shape, (20, 30))

    def test_gaussian_kernel(self):
        k = m._gaussian_kernel()
        self.assertAlmostEqual(k.sum(), 1.0)
        self.assertEqual(k.size, 11)
        self.assertAlmostEqual(k[0], k[-1])


class IO(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()

    def tearDown(self):
        shutil.rmtree(self.tmp)

    def test_pfm_roundtrip_rgb_orientation(self):
        img = np.zeros((3, 5, 3), dtype=np.float32)
        img[0, 0] = [1.5, 2.0, 100.0]       # top-left stays top-left
        img[2, 4] = [-1.0, 0.25, 3.0]
        p = os.path.join(self.tmp, "x.pfm")
        m.write_pfm(p, img)
        back, space = m.read_image(p)
        self.assertEqual(space, "linear")
        np.testing.assert_array_equal(back, img)

    def test_pfm_grey_and_big_endian(self):
        img = np.arange(12, dtype=np.float32).reshape(3, 4)
        p = os.path.join(self.tmp, "g.pfm")
        m.write_pfm(p, img)
        np.testing.assert_array_equal(m.read_pfm(p), img)
        # hand-written big endian file, rows stored bottom first
        q = os.path.join(self.tmp, "be.pfm")
        with open(q, "wb") as f:
            f.write(b"Pf\n2 2\n1.0\n")
            f.write(np.array([[3, 4], [1, 2]], dtype=">f4").tobytes())
        np.testing.assert_array_equal(m.read_pfm(q), [[1, 2], [3, 4]])

    def test_png_8_and_16_bit(self):
        from PIL import Image
        p8 = os.path.join(self.tmp, "a.png")
        Image.fromarray(np.array([[0, 255], [51, 102]], dtype=np.uint8)).save(p8)
        a, space = m.read_image(p8)
        self.assertEqual(space, "display")
        np.testing.assert_allclose(a, [[0, 1], [0.2, 0.4]])
        p16 = os.path.join(self.tmp, "b.png")
        Image.fromarray(np.array([[0, 65535]], dtype=np.uint16)).save(p16)
        b = m.read_png(p16)
        np.testing.assert_allclose(b, [[0, 1]])

    def test_exr_rejected_clearly(self):
        with self.assertRaises(NotImplementedError):
            m.read_image("x.exr")

    def test_srgb_roundtrip(self):
        x = np.linspace(0, 1, 101)
        np.testing.assert_allclose(m.linear_to_srgb(m.srgb_to_linear(x)), x, atol=1e-12)
        self.assertAlmostEqual(float(m.srgb_to_linear(0.5)), 0.21404114, places=7)

    def test_heatmap(self):
        a = np.zeros((4, 4, 3))
        b = a.copy()
        b[1, 2] = 0.5
        img, scale = m.diff_heatmap(b, a, scale=0.5, path=os.path.join(self.tmp, "h.png"))
        self.assertEqual(img.shape, (4, 4, 3))
        self.assertEqual(img[0, 0].tolist(), [0, 0, 0])
        self.assertEqual(img[1, 2].tolist(), [255, 255, 255])
        self.assertTrue(os.path.exists(os.path.join(self.tmp, "h.png")))


class CompareAndSequences(unittest.TestCase):
    def test_compare_display_has_no_linear_fields(self):
        a = np.full((16, 16, 3), 0.5)
        r = m.compare_images(a + 0.1, a, "display")
        self.assertNotIn("rmse_linear", r)
        self.assertAlmostEqual(r["psnr_db"], 20.0)
        self.assertEqual(r["space"], "display")

    def test_compare_linear(self):
        ref = np.full((16, 16, 3), 4.0)
        r = m.compare_images(ref * 1.1, ref, "linear")
        self.assertAlmostEqual(r["rmse_linear"], 0.4)
        self.assertAlmostEqual(r["relative_error"], 0.4 / (4.0 + 1e-3))
        self.assertEqual(r["peak"], 4.0)

    def test_compare_requires_space(self):
        with self.assertRaises(ValueError):
            m.compare_images(np.zeros((2, 2)), np.zeros((2, 2)), "srgb")

    def test_flicker_zero_when_matching_reference(self):
        rng = np.random.default_rng(4)
        ref = [rng.random((8, 8)) for _ in range(5)]
        self.assertEqual(m.temporal_flicker(ref, ref)["mean"], 0.0)

    def test_flicker_known_value(self):
        ref = [np.full((8, 8), 0.5)] * 4
        cand = [np.full((8, 8), 0.5 + (0.02 if t % 2 else 0.0)) for t in range(4)]
        f = m.temporal_flicker(cand, ref)
        np.testing.assert_allclose(f["per_step"], [0.02, 0.02, 0.02])
        self.assertTrue(f["relative_to_reference"])
        # no reference: same for static ref
        self.assertAlmostEqual(m.temporal_flicker(cand)["mean"], 0.02)

    def test_worst_frame(self):
        self.assertEqual(m.worst_frame([0.99, 0.97, 0.98])["frame"], 1)
        self.assertEqual(m.worst_frame([1.0, 3.0, 2.0], higher_is_better=False)["frame"], 1)

    def test_sequence_metrics(self):
        ref = [np.full((16, 16), 0.5) for _ in range(3)]
        cand = [ref[0], ref[1] + 0.1, ref[2]]
        s = m.sequence_metrics(cand, ref, "display")
        self.assertEqual(s["worst_psnr"]["frame"], 1)
        self.assertEqual(s["worst_ssim"]["frame"], 1)
        self.assertAlmostEqual(s["psnr_db_per_frame"][1], 20.0)


@unittest.skipIf(shutil.which("ffmpeg") is None, "ffmpeg not installed")
class FilmConvention(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp()
        cls.ref = os.path.join(cls.tmp, "ref.mp4")
        cls.cand = os.path.join(cls.tmp, "cand.mp4")
        run = lambda *a: subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-y", *a], check=True)
        run("-f", "lavfi", "-i", "testsrc2=size=64x48:rate=24:duration=0.5", "-c:v", "libx264",
            "-qp", "0", "-pix_fmt", "yuv420p", cls.ref)
        run("-i", cls.ref, "-c:v", "libx264", "-crf", "35", "-pix_fmt", "yuv420p", cls.cand)

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp)

    def _decode(self, path):
        raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", path, "-f", "rawvideo",
                                       "-pix_fmt", "yuv420p", "-"])
        return np.frombuffer(raw, dtype=np.uint8).astype(np.float64).reshape(-1, 64 * 48 * 3 // 2)

    def test_identical_video(self):
        r = m.film_metrics(self.ref, self.ref, expected_frames=12)
        self.assertEqual(r["convention"], m.FILM_CONVENTION)
        self.assertEqual(r["ssim"], 1.0)
        self.assertEqual(r["psnr"], math.inf)

    def test_psnr_from_mean_mse_matches_numpy(self):
        r = m.film_metrics(self.ref, self.cand, expected_frames=12)
        a, b = self._decode(self.ref), self._decode(self.cand)
        # mse_avg is the pixel-count weighted mean over Y, U and V = mean over all samples
        per_frame = ((a - b) ** 2).mean(axis=1)
        np.testing.assert_allclose(r["mse_per_frame"], per_frame, atol=0.006)  # stats file has 2 decimals
        expect = 10 * math.log10(65025 / per_frame.mean())
        self.assertAlmostEqual(r["psnr"], expect, delta=0.01)
        # PSNR from mean MSE differs from the mean of per-frame PSNRs in general
        self.assertLess(r["ssim"], 1.0)
        self.assertEqual(r["frame"], int(np.argmin(r["ssim_per_frame"])))
        self.assertEqual(r["minimum"], min(r["ssim_per_frame"]))

    def test_frame_count_check(self):
        with self.assertRaises(ValueError):
            m.film_metrics(self.ref, self.cand, expected_frames=13)

    def test_parse_stats(self):
        txt = "n:1 mse_avg:0.42 mse_y:1\nn:2 mse_avg:inf\n"
        self.assertEqual(m.parse_ffmpeg_stats(txt, "mse_avg"), [0.42, math.inf])


class CLI(unittest.TestCase):
    def test_compare_cli(self):
        from PIL import Image
        with tempfile.TemporaryDirectory() as t:
            a = np.full((16, 16, 3), 128, np.uint8)
            Image.fromarray(a).save(os.path.join(t, "a.png"))
            Image.fromarray(a + 10).save(os.path.join(t, "b.png"))
            out = subprocess.check_output([sys.executable, str(Path(m.__file__)), "compare",
                                           os.path.join(t, "b.png"), os.path.join(t, "a.png"),
                                           "--heatmap", os.path.join(t, "h.png")], text=True)
            import json
            r = json.loads(out)
            self.assertAlmostEqual(r["psnr_db"], 20 * math.log10(255 / 10), places=6)
            self.assertTrue(os.path.exists(os.path.join(t, "h.png")))


if __name__ == "__main__":
    unittest.main()
