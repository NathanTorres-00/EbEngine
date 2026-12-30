"""Deterministic test for Reconstruction/disocclusion.cpp.
Run: python3 native/CloudResearch/Reconstruction/test_disocclusion.py"""
import json, subprocess
from pathlib import Path
HERE = Path(__file__).resolve().parent
def main():
    subprocess.run(["bash", str(HERE / "build.sh")], check=True, capture_output=True)
    run = lambda: json.loads(subprocess.run([str(HERE / "out/disocclusion"), "--frames", "2"], check=True, capture_output=True, text=True).stdout)
    a, b = run(), run()
    assert a == b, "not deterministic"
    for p in a["paths"]:
        fe, fn, dis = p["fresh_engine"], p["fresh_nbhd3"], p["disoccluded"]
        assert 0 <= fn <= fe <= 1, p                     # a 3x3 search can only find more matches
        # fresh = (fresh and hidden) + false fresh; hidden = (fresh and hidden) + missed
        assert abs((fe - p["false_fresh_engine"]) - (dis - p["missed_engine"])) < 1e-3, p
        assert abs((fn - p["false_fresh_nbhd3"]) - (dis - p["missed_nbhd3"])) < 1e-3, p
        assert abs(p["rays_per_cell_engine"] - 4 * (1 + 2 * fe)) < 2e-3
        assert p["valid_cells"] > 50000
    print("disocclusion OK", [round(p["fresh_engine"], 3) for p in a["paths"]])
if __name__ == "__main__":
    main()
