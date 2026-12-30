"""Deterministic test for Geometry/bvh_refit.cpp on synthetic blades (no assets needed).
Run: python3 native/CloudResearch/Geometry/test_bvh.py"""
import json, subprocess
from pathlib import Path
HERE = Path(__file__).resolve().parent
def main():
    out = HERE / "out"; out.mkdir(exist_ok=True)
    subprocess.run(["g++", "-std=c++17", "-O2", str(HERE / "bvh_refit.cpp"), "-o", str(out / "bvh_refit_test")], check=True)
    runs = [json.loads(subprocess.run([str(out / "bvh_refit_test"), "--synthetic", "20000", "--rays", "5000", "--times", "1,10"],
                                      check=True, capture_output=True, text=True).stdout) for _ in range(2)]
    a, b = runs
    assert a["total_mismatches"] == 0, "refit and rebuild disagree on closest hits"
    assert a["nodes"] == b["nodes"] and a["sah_t0"] == b["sah_t0"], "build not deterministic"
    for f in a["frames"]:
        assert f["sah_refit"] <= 1.05 * f["sah_rebuild"], f
        assert f["refit_nodes_per_ray"] <= 1.05 * f["rebuild_nodes_per_ray"], f
    print("bvh refit OK", a["triangles"], a["frames"][-1]["sah_refit"], a["frames"][-1]["sah_rebuild"])
if __name__ == "__main__":
    main()
