"""Round two: the noise-corrected band shares used by sheet_study.restate() are unbiased where
round one's per-bin clipping was not (synthetic, deterministic, < 1 s)."""
import os, sys, unittest
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import sheet_study as S  # noqa: E402


class NoiseCorrection(unittest.TestCase):
    def test_band_sum_correction_recovers_zero_fine_power(self):
        rng = np.random.default_rng(3)
        x = np.arange(256)
        signal = 0.3 + 0.05 * np.sin(2 * np.pi * x / 40.0)  # all power at 40 px (>= 16 px band)
        sig = np.tile(signal, (144, 1))
        a = sig + rng.normal(0, 0.03, sig.shape)
        b = sig + rng.normal(0, 0.03, sig.shape)
        m, n = (a + b) / 2, (a - b) / 2
        pm, pn = S._bandpower(m), S._bandpower(n)
        clean = {k: max(pm[k] - pn[k], 0) for k in pm}
        share = clean["lt4px"] / sum(clean.values())
        self.assertLess(share, 0.02)  # unbiased: true share is 0
        # Round one's estimator: clip every (row, bin) difference before summing -> biased up.
        def rows(l):
            reg = l[S.Y0:S.Y1, S.X0:S.X1]
            reg = reg - reg.mean(axis=1, keepdims=True)
            return np.abs(np.fft.rfft(reg * np.hanning(reg.shape[1]), axis=1)) ** 2
        pr, pq = rows(m), rows(n)
        f = np.fft.rfftfreq(S.X1 - S.X0)
        wl = np.where(f > 0, 1 / np.maximum(f, 1e-9), np.inf)
        c = np.maximum(pr - pq, 0)
        biased = c[:, wl < 4].sum() / c[:, 1:].sum()
        self.assertGreater(biased, 3 * share + 0.02)

    def test_down2_preserves_mean(self):
        a = np.random.default_rng(1).random((8, 6, 3))
        self.assertAlmostEqual(float(S.down2(a).mean()), float(a.mean()), places=12)


if __name__ == "__main__":
    unittest.main()
