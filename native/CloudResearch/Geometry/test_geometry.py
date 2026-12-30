"""Deterministic test for the simd shim and geometry statistics.

Builds Core/Scene.cpp unmodified (Geometry/build.sh), runs geomstats twice and
checks: identical digests across runs, the Mac-recorded triangle counts
(9,511,188 Release E; 9,669,620 Study C, Phase674/ACCEPTANCE.md R20-R23) when
the host has FMA, and internal consistency of the per-shot statistics.
Run: python3 native/CloudResearch/Geometry/test_geometry.py
"""
import json, os, subprocess, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
STUDY_C = dict(EB_BOTANY="1", EB_SCAN="1", EB_SETTLE="1", EB_VEIL="1", EB_LENS="1")

def run(env_extra, quick=True):
    env = {k: v for k, v in os.environ.items() if not k.startswith("EB_")}
    env.update(env_extra)
    args = [str(HERE / "out/geomstats"), str(HERE / "out/assets")] + (["--quick"] if quick else [])
    return json.loads(subprocess.run(args, env=env, check=True, capture_output=True, text=True).stdout)

def main():
    subprocess.run(["bash", str(HERE / "build.sh")], check=True, capture_output=True)
    fma = "fma" in Path("/proc/cpuinfo").read_text().split() if Path("/proc/cpuinfo").exists() else False
    a, b = run({}), run({})
    assert a["digestFNV1a"] == b["digestFNV1a"], "scene build not deterministic"
    c = run(STUDY_C)
    for d, expected in ((a, 9511188), (c, 9669620)):
        assert d["staticBytes"] == d["staticVertices"] * 32
        assert d["staticTriangles"] * 3 == d["staticVertices"]
        assert sum(d["staticTrianglesById"].values()) == d["staticTriangles"]
        if fma:
            assert d["staticTriangles"] == expected, (d["staticTriangles"], expected)
        else:
            assert abs(d["staticTriangles"] - expected) <= 1000, d["staticTriangles"]
        assert len(d["shots"]) == 8
        for s in d["shots"]:
            assert s["livingTriangles"] * 3 == s["livingVertices"]
            assert s["living"]["inFrustum"] <= s["livingTriangles"]
    print("geometry shim OK", a["staticTriangles"], c["staticTriangles"], "fma" if fma else "no-fma")

if __name__ == "__main__":
    sys.exit(main())
