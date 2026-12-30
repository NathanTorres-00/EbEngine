#!/usr/bin/env python3
"""Front-view opacity maps of the inner sheet (x across, fall age down) for the
current and proposed lateral profiles. Small before/after preview pair.
Measured (cloud): direct evaluation of the ported formulas, no rendering."""
import os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ridge

def maps(t=0.7, w=384, h=216):
    xs = np.linspace(4.95, 9.05, w)
    ages = np.linspace(0.12, 0.88, h)  # EB_VEIL spans age .126-.886
    X, A = np.meshgrid(xs, ages)
    cur = ridge.veil_cover_current(X, t, A)
    new = ridge.veil_cover_proposed(X, t, A)
    refl = ridge.veil_reflectance_proposed(X, t, A)
    return cur, new, refl

def save(a, path):
    v = (np.clip(a, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)
    Image.fromarray(v).save(path, optimize=True)

if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "plots")
    cur, new, refl = maps()
    save(cur, os.path.join(out, "veil-opacity-before.png"))
    save(new, os.path.join(out, "veil-opacity-after.png"))
    save(refl, os.path.join(out, "veil-reflectance-after.png"))
    print("written", out)
