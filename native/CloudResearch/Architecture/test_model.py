"""Deterministic checks for Architecture/model.py (historical inputs only).
Run: python3 native/CloudResearch/Architecture/test_model.py
"""
import math, sys, tempfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import model

ALLOWED = {"historical", "historical-derived", "estimated", "estimated (low confidence)", "projected", "hypothesized"}

def close(a, b, tol):
    assert abs(a - b) <= tol, (a, b, tol)

def main():
    m = model.build(fixture_path=None)
    bd = m["a4"]
    # The decomposition reconstructs the measured 833.854 s.
    close(bd["setup_s"] + bd["shots_sum_s"] + bd["finish_s"] + bd["unaccounted_s"], 833.854, 1e-3)
    close(bd["total_s"], 833.8543737, 1e-6)
    assert abs(bd["unaccounted_s"]) < 0.1
    close(sum(s["share"] for s in bd["per_shot"]) + (bd["setup_s"] + bd["finish_s"] + bd["unaccounted_s"]) / bd["total_s"], 1.0, 1e-9)
    assert sum(s["frames"] for s in bd["per_shot"]) == 1440
    assert [s["spp"] for s in bd["per_shot"]] == model.SPP
    # Lupine is the largest shot, 25.4% of A4 (ADVISOR-1).
    lup = bd["per_shot"][3]
    close(lup["share"], 0.2543, 5e-4)
    # Lupine per-sample cost ~20.8 ms, base ~115-130 ms.
    fit = m["lupine_fit"]
    close(fit["per_sample_ms_two_point_22_44"]["value"], 20.76, 0.01)
    assert 20.0 < fit["per_sample_ms"]["value"] < 21.5
    assert 100 < fit["base_ms"]["value"] < 140
    # Corrected profile shares: indirect falls once the 8 cold rounds are removed.
    for row in m["profile"]:
        raw_ind = row["raw_shares"]["indirect"]
        assert row["corrected"]["f=0.3"]["indirect_share"] < raw_ind
        for k, v in row["corrected"].items():
            assert 0 < v["per_sample_share"] < 1
    # Per-shot sample model reproduces each shot's GPU span.
    for sm, s in zip(m["per_shot_sample_model"], bd["per_shot"]):
        close(sm["base_ms"]["value"] + sm["spp"] * sm["per_sample_ms"]["value"], s["gpu_ms_per_frame"], 1e-6)
        assert sm["base_ms"]["value"] > 0
    cat = m["film_seconds_by_category"]
    close(cat["per_sample_gpu_s"]["value"] + cat["per_frame_gpu_s"]["value"], bd["gpu_span_s"], 1e-6)
    # Repeatability: StayCA films 17.4% range, Release E films ~1.0%.
    rep = m["repeatability"]
    close(rep["stayCA_full_films_s"]["value"]["range_pct_of_min"], 17.36, 0.01)
    assert rep["releaseE_full_films_s"]["value"]["range_pct_of_min"] < 1.1
    # Attribution adds up.
    at = m["attribution"]
    close(at["cpu_gpu_overlap_s"]["value"] + at["gpu_span_reduction_s"]["value"] + at["other_s"]["value"], at["saved_s"]["value"], 1e-6)
    # Every candidate is labelled and ordered low <= mid <= high.
    for c in m["candidates"]:
        assert c["label"] in ALLOWED, c["label"]
        s = c["saving_s"]
        assert 0 <= s["low"] <= s["mid"] <= s["high"], c["id"]
        assert c["label"] != "historical"
    close(m["targets"]["600"]["required_pct"], 28.045, 0.01)
    # Deterministic output.
    assert model.build(None) == m
    print("model OK: per-sample %.1f s of %.1f s GPU span" % (cat["per_sample_gpu_s"]["value"], bd["gpu_span_s"]))

if __name__ == "__main__":
    main()
