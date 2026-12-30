"""Deterministic test for Sampling/lupine_fixture.cpp (quick mode, tiny reference).
Run: python3 native/CloudResearch/Sampling/test_fixture.py   (~1 minute on one core)"""
import json, subprocess, tempfile
from pathlib import Path
HERE = Path(__file__).resolve().parent

def run(tmp):
    r = subprocess.run([str(HERE / "out/lupine_fixture"), "--out", tmp, "--ref-spp", "16", "--threads", "1", "--quick"],
                       check=True, capture_output=True, text=True).stdout
    rows = [json.loads(l) for l in r.splitlines() if l.strip()]
    for row in rows:
        row.pop("cpu_s", None); row.pop("seconds", None)
    return rows

def main():
    subprocess.run(["bash", str(HERE / "build.sh")], check=True, capture_output=True)
    with tempfile.TemporaryDirectory() as a, tempfile.TemporaryDirectory() as b:
        x, y = run(a), run(b)
        assert x == y, "fixture not deterministic"
        assert (Path(a) / "reference.pfm").stat().st_size > 512 * 288 * 12
    res = {(r["method"], r["params"]): r for r in x if r["kind"] == "result"}
    eng = [res[("uniform-engine", n)]["rmse"] for n in ("8", "22", "44")]
    assert eng[0] > eng[2], eng
    ad = res[("adaptive", "n0=8,budget=22,nmax=64")]
    assert ad["effective_spp"] <= 22 + 1e-6 and ad["passes"] <= 64
    for r in res.values():
        assert r["rmse"] >= 0 and 0 <= r["max_tm"] <= 1
    print("fixture OK", eng)

if __name__ == "__main__":
    main()
