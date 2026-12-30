"""Compile Lab/metrics.hpp and check it agrees with metrics.py on the same data."""
import json
import math
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np

LAB = Path(__file__).resolve().parent.parent / "Lab"
sys.path.insert(0, str(LAB))
import metrics as m  # noqa: E402

SRC = r"""
#include "metrics.hpp"
#include <cstdio>
#include <vector>
int main() {
    // 4x3 RGB image, deterministic values
    std::vector<float> a(4 * 3 * 3), b(4 * 3 * 3);
    for (size_t i = 0; i < a.size(); ++i) { a[i] = float(i % 7) / 7.0f; b[i] = a[i]; }
    b[2 * 4 * 3 + 1 * 3 + 2] += 0.5f;   // y=2, x=1, c=2
    b[5] += 0.25f;
    auto e = eb::lab::max_abs_error(a.data(), b.data(), a.size(), 4, 3);
    double p = eb::lab::psnr(a.data(), b.data(), a.size(), 1.0);
    double same = eb::lab::psnr(a.data(), a.data(), a.size(), 1.0);
    std::printf("{\"psnr\": %.12f, \"value\": %.9f, \"y\": %zu, \"x\": %zu, \"c\": %zu, \"inf\": %d}\n",
                p, e.value, e.y, e.x, e.channel, same == std::numeric_limits<double>::infinity());
}
"""


@unittest.skipIf(shutil.which("g++") is None and shutil.which("clang++") is None, "no C++ compiler")
class MetricsHpp(unittest.TestCase):
    def test_matches_python(self):
        cxx = shutil.which("g++") or shutil.which("clang++")
        with tempfile.TemporaryDirectory() as t:
            src = Path(t) / "t.cpp"
            src.write_text(SRC)
            exe = Path(t) / "t"
            subprocess.run([cxx, "-std=c++17", "-O1", "-Wall", "-Werror", "-I", str(LAB), str(src), "-o", str(exe)],
                           check=True)
            r = json.loads(subprocess.check_output([str(exe)], text=True))
        a = (np.arange(36) % 7).astype(np.float32) / np.float32(7)
        b = a.copy()
        b[2 * 12 + 3 + 2] += np.float32(0.5)
        b[5] += np.float32(0.25)
        a, b = a.reshape(3, 4, 3), b.reshape(3, 4, 3)
        mx = m.max_error(a, b)
        self.assertEqual((r["y"], r["x"], r["c"]), (mx["y"], mx["x"], mx["channel"]))
        self.assertAlmostEqual(r["value"], mx["value"], places=6)
        self.assertAlmostEqual(r["psnr"], m.psnr(a.astype(np.float64), b.astype(np.float64)), places=6)
        self.assertEqual(r["inf"], 1)


if __name__ == "__main__":
    unittest.main()
