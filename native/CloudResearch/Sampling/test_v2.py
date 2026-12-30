"""Deterministic test for Sampling/lupine_v2.cpp and analyze_v2.py (tiny settings, ~30 s on a loaded host).
Run: python3 native/CloudResearch/Sampling/test_v2.py"""
import json, subprocess as sp, sys, tempfile
from pathlib import Path
HERE = Path(__file__).resolve().parent
BIN = HERE / "out/lupine_v2"


def tiny(root: Path):
    for cfg in ("lupine", "forest"):
        d = root / f"still-{cfg}-5"; d.mkdir(parents=True)
        pats = "engine,prog,engine-r2,engine-perm,engine-halton,prog-r2" if cfg == "lupine" else "engine,prog"
        r = sp.run([str(BIN), "still", "--config", cfg, "--seed", "5", "--ref-spp", "8", "--spps", "4",
                    "--patterns", pats, "--out", str(d), "--threads", "2"], check=True, capture_output=True, text=True).stdout
        (d / "results.jsonl").write_text(r)
    d = root / "sequence"; d.mkdir()
    r = sp.run([str(BIN), "sequence", "--first", "84", "--frames", "3", "--ref-spp", "4", "--variants", "engine:4,prog:4@rot",
                "--out", str(d), "--threads", "2"], check=True, capture_output=True, text=True).stdout
    (d / "results-84.jsonl").write_text(r)
    return r


def strip(text):
    out = []
    for l in text.splitlines():
        j = json.loads(l); j.pop("cpu_s", None); j.pop("ref_seconds", None); j.pop("seconds", None); out.append(j)
    return out


def main():
    sp.run(["bash", str(HERE / "build.sh")], check=True, capture_output=True)
    with tempfile.TemporaryDirectory() as a, tempfile.TemporaryDirectory() as b, tempfile.TemporaryDirectory() as ev:
        x, y = tiny(Path(a)), tiny(Path(b))
        assert strip(x) == strip(y), "sequence not deterministic"
        assert (Path(a) / "still-lupine-5/results.jsonl").read_text().count("result") == 6  # 6 patterns x 1 spp
        frames = [j for j in strip(x) if j["kind"] == "frame"]
        assert [f["shot_frame"] for f in frames] == [84, 85, 86]
        assert frames[0]["eye"] == [0, 0, 0] and frames[1]["eye"][0] > 0      # frame 84 is the v1 camera, then it moves
        sp.run([sys.executable, str(HERE / "analyze_v2.py"), "--v2", a, "--evidence-root", ev, "--quick"], check=True, capture_output=True)
        for eid in ("perf-sampling-lupine-002", "perf-sampling-forest-001", "perf-sampling-lupine-seq-001"):
            r = json.loads((Path(ev) / eid / "result.json").read_text())
            assert r["label"] == "measured" and "QUICK RUN" in r["notes"], eid
        lup = json.loads((Path(ev) / "perf-sampling-lupine-002/result.json").read_text())["metrics"]["table_mean_and_worst_over_seeds"]
        for k, v in lup.items():
            assert 0 < v["ssim"]["mean"] <= 1 and v["rmse"]["mean"] >= 0, k
        seq = json.loads((Path(ev) / "perf-sampling-lupine-seq-001/result.json").read_text())["metrics"]
        assert seq["engine-4"]["flicker_excess_mean"] >= 0 and seq["prog-4rot"]["rotating"]
    print("v2 OK")


if __name__ == "__main__":
    main()
