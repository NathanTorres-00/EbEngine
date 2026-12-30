"""Deterministic checks for Architecture/delivery_model.py (historical inputs only)."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import delivery_model as dm


def main():
    inp = dm.inputs()
    # Serial schedule reproduces the A4 record (rounding of recorded means only).
    serial = dm.schedule(dm.build(inp, frame_step=1))
    assert abs(serial - inp["total_s"]) < 0.1, serial
    assert abs(dm.schedule(dm.build(inp, frame_step=8)) - serial) < 1e-6
    res = dm.run()
    sc = res["scenarios"]
    savings = [v["saving_s"] for v in sc.values()]
    # Overlap never increases time and never beats the sum of everything that is not GPU frame time.
    assert all(x >= -1e-9 for x in savings)
    assert max(savings) <= res["overlap_ceiling_s"] + 1e-9
    # Pipelining frames hides (almost) the whole per-frame gap: 1440 x 5.46 ms.
    gap_total = inp["gap_ms"] * 1440 / 1000
    assert gap_total - 0.5 < sc["pipeline frames"]["saving_s"] <= gap_total + 1e-9
    # More overlap is never worse.
    assert sc["pipeline + prepare next shot (100%)"]["saving_s"] >= sc["pipeline + prepare next shot (50% of transitions)"]["saving_s"] - 1e-9
    assert dm.run() == res
    # The scheduler respects dependencies and resource exclusivity.
    tasks = dm.build(inp, pipeline_frames=True, prepare_next_shot=1.0, overlap_setup=True, frame_step=16)
    dm.schedule(tasks)
    by = {t.name: t for t in tasks}
    for t in tasks:
        assert all(by[d].end <= t.start + 1e-12 for d in t.deps), t.name
    for r in {t.resource for t in tasks}:
        lane = sorted((t for t in tasks if t.resource == r), key=lambda t: t.start)
        assert all(a.end <= b.start + 1e-12 for a, b in zip(lane, lane[1:])), r
    print("delivery model OK: upper bound %.1f s" % max(savings))


if __name__ == "__main__":
    main()
