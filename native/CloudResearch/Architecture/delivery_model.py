"""Discrete-event model of the A4 delivery pipeline (estimated).

Stages, from native/Phase6731/Tools/job.py + Phase674/Speed/deliver.py:
  setup   water solve (cache miss in a delivery folder), SHA-256 of the 1.13 GB
          flow, APFS clone, check against the reference (A4: 7.63 s, historical)
  shots   8 shots in one resident worker; per frame the CPU encodes the command
          buffer (A4 mean gap 5.46 ms/frame over the GPU span) and the GPU renders
          (per-shot mean GPU ms, historical); the H.264 VideoToolbox encode runs on
          its own engine and is already hidden (wall - GPU = 5.46 ms only)
  transitions  per-shot time not in frames: shot setup, first frame without a
          prepared animation, mp4 finalize, ffprobe, SHA-256 of the shot video
          (A4: 11.55 s in total, historical-derived)
  finish  ffmpeg concat -c copy + faststart + colour-tag check (A4: 3.84 s)

The model is a list scheduler over three resources (CPU, GPU, IO). Each task has
a duration, a resource and dependencies; a task starts when its resource is free
and its dependencies are done. The serial schedule reproduces A4 (833.85 s) by
construction. Overlap scenarios change only the dependencies, never the
durations, so every saving is an upper bound on what overlap alone can buy.
Labels: inputs historical; every scenario estimated. Not a Mac measurement.

Run: python3 native/CloudResearch/Architecture/delivery_model.py [--evidence DIR]
"""
from __future__ import annotations

import argparse
import json
from dataclasses import dataclass, field
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
FRAMES = [192, 192, 192, 192, 192, 192, 168, 120]
NAMES = ["Valley", "Canopy", "Forest", "Lupine", "River", "Dive", "Flight", "Sunset"]


@dataclass
class Task:
    name: str
    resource: str
    duration: float
    deps: list = field(default_factory=list)
    start: float = 0.0
    end: float = 0.0


def schedule(tasks: list[Task]) -> float:
    """Tasks are given in a valid topological order (list scheduling, FIFO per resource)."""
    free: dict[str, float] = {}
    done: dict[str, float] = {}
    for t in tasks:
        ready = max((done[d] for d in t.deps), default=0.0)
        t.start = max(ready, free.get(t.resource, 0.0))
        t.end = t.start + t.duration
        free[t.resource] = t.end
        done[t.name] = t.end
    return max(t.end for t in tasks)


def inputs():
    a4 = json.loads((REPO / "native/Phase674/Speed/measurements.json").read_text())["filmStayA4"]["measured"]
    gap = a4["mean"]["ms"] - a4["mean"]["gpu"]
    shots = []
    for i, s in enumerate(a4["shots"]):
        frame_s = FRAMES[i] * (s["gpu"] + gap) / 1000
        shots.append({"name": NAMES[i], "frames": FRAMES[i], "gpu_ms": s["gpu"], "seconds": s["seconds"],
                      "transition_s": s["seconds"] - frame_s})
    # A4 shots sum to total - setup - finish; the per-shot gpu means and the global gap
    # reproduce the frame loop to within the rounding of the recorded means.
    return {"total_s": a4["seconds"], "setup_s": a4["setup"], "finish_s": a4["finish"], "gap_ms": gap, "shots": shots}


def build(inp, pipeline_frames=False, prepare_next_shot=0.0, overlap_setup=False, flow_needed_from_shot=0,
          incremental_join=0.0, frame_step=1):
    """Return the task list for one scenario.

    pipeline_frames       the CPU encodes frame N+1 while the GPU runs frame N (gap hidden)
    prepare_next_shot     fraction of each transition that is CPU/IO work able to run while
                          the previous shot's GPU frames run (0 = serial, 1 = all of it)
    overlap_setup         the water/setup chain runs concurrently with shots before
                          `flow_needed_from_shot` (0 = every shot needs the flow: no overlap)
    incremental_join      fraction of finish that can run as shots complete
    frame_step            group frames into blocks of this many for speed (exact for means)
    """
    tasks: list[Task] = []
    # The water solve and its hashing run on their own core ("WATER" lane).
    tasks.append(Task("setup", "WATER", inp["setup_s"]))
    prev_gpu = None
    shot_ends = []
    for i, s in enumerate(inp["shots"]):
        trans = s["transition_s"]
        pre, post = trans * prepare_next_shot, trans * (1 - prepare_next_shot)
        deps = [] if overlap_setup else ["setup"]
        # overlappable part of the transition (scene/AS/pipeline preparation, finalize, hashing):
        # CPU work that may run while the previous shot's GPU frames run
        tasks.append(Task(f"prep{i}", "CPU", pre, list(deps)))
        # serial part: blocks the GPU (first frame without prepared animation, finalize)
        tdeps = deps + [f"prep{i}"] + ([prev_gpu] if prev_gpu else [])
        tasks.append(Task(f"trans{i}", "GPU", post, tdeps))
        last = f"trans{i}"
        flow = ["setup"] if (overlap_setup and i >= flow_needed_from_shot) else []
        n = s["frames"]
        gap = inp["gap_ms"] / 1000
        gpu = s["gpu_ms"] / 1000
        for k in range(0, n, frame_step):
            m = min(frame_step, n - k)
            if pipeline_frames:
                # CPU encode runs ahead; GPU only waits for the first block's encode.
                c = Task(f"cpu{i}.{k}", "CPU", gap * m, ([last] + flow) if k == 0 else [f"cpu{i}.{k - frame_step}"])
                g = Task(f"gpu{i}.{k}", "GPU", gpu * m, [c.name, last])
            else:
                c = Task(f"cpu{i}.{k}", "CPU", gap * m, [last] + (flow if k == 0 else []))
                g = Task(f"gpu{i}.{k}", "GPU", gpu * m, [c.name])
            tasks += [c, g]
            last = g.name
        prev_gpu = last
        shot_ends.append(last)
    # finish: an incremental part can run on IO after each shot; the rest waits for the last shot
    inc = inp["finish_s"] * incremental_join
    for i, e in enumerate(shot_ends):
        tasks.append(Task(f"join{i}", "IO", inc / len(shot_ends), [e] + ([f"join{i - 1}"] if i else [])))
    tasks.append(Task("finish", "IO", inp["finish_s"] - inc, [shot_ends[-1], f"join{len(shot_ends) - 1}"]))
    return tasks


SCENARIOS = {
    "serial (A4 as run)": {},
    "pipeline frames": {"pipeline_frames": True},
    "pipeline + prepare next shot (50% of transitions)": {"pipeline_frames": True, "prepare_next_shot": 0.5},
    "pipeline + prepare next shot (100%)": {"pipeline_frames": True, "prepare_next_shot": 1.0},
    "pipeline + setup beside shot-0 cold start": {"pipeline_frames": True, "overlap_setup": True, "flow_needed_from_shot": 0},
    "all overlap, flow needed from shot 0": {"pipeline_frames": True, "prepare_next_shot": 1.0, "overlap_setup": True,
                                             "flow_needed_from_shot": 0, "incremental_join": 0.8},
    "all overlap, flow needed from shot 4 (upper bound)": {"pipeline_frames": True, "prepare_next_shot": 1.0,
                                                           "overlap_setup": True, "flow_needed_from_shot": 4,
                                                           "incremental_join": 0.8},
}


def run(frame_step=8):
    inp = inputs()
    out = {"inputs": {k: v for k, v in inp.items() if k != "shots"},
           "transitions_s": {s["name"]: s["transition_s"] for s in inp["shots"]},
           "transition_total_s": sum(s["transition_s"] for s in inp["shots"]), "scenarios": {}}
    base = None
    for name, kw in SCENARIOS.items():
        total = schedule(build(inp, frame_step=frame_step, **kw)) if True else None
        if base is None:
            base = total
        out["scenarios"][name] = {"total_s": total, "saving_s": base - total, "settings": kw}
    out["serial_error_vs_a4_s"] = base - inp["total_s"]
    out["overlap_ceiling_s"] = inp["setup_s"] + out["transition_total_s"] + inp["gap_ms"] * sum(FRAMES) / 1000 + inp["finish_s"]
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--evidence", default=str(REPO / "native/CloudResearch/Evidence/perf-delivery-model-001"))
    a = ap.parse_args()
    res = run()
    for k, v in res["scenarios"].items():
        print(f"{k:55s} {v['total_s']:8.2f} s  saving {v['saving_s']:6.2f} s")
    print("serial vs A4 record: %+.3f s; ceiling (setup + transitions + gaps + finish) %.2f s" % (
        res["serial_error_vs_a4_s"], res["overlap_ceiling_s"]))
    ev = Path(a.evidence)
    ev.mkdir(parents=True, exist_ok=True)
    sc = res["scenarios"]
    best = sc["all overlap, flow needed from shot 4 (upper bound)"]["saving_s"]
    rec = {
        "id": "perf-delivery-model-001", "title": "Delivery pipeline discrete-event model: what overlap of setup, frames, transitions and join can save at most",
        "owner": "perf", "date": "2026-12-30", "label": "estimated",
        "summary": ("A list-scheduling model over CPU, GPU and IO built from the A4 records reproduces 833.85 s serially. Hiding the per-frame CPU gap "
                    "saves %.1f s; also preparing each next shot during the previous one saves %.1f s (50%% of transitions) to %.1f s (100%%); "
                    "running the water setup (7.63 s) beside shot 0's 10.6 s cold start saves %.1f s with frame pipelining; everything overlapped "
                    "(also most of the join) gives at most %.1f s (%.1f%% of A4), the same whether or not shot 0 needs the flow, because setup is shorter "
                    "than the cold start. Shot 0's cold start itself and all GPU frame time stay serial. Overlap alone cannot reach 600 s.") % (
                        sc["pipeline frames"]["saving_s"], sc["pipeline + prepare next shot (50% of transitions)"]["saving_s"],
                        sc["pipeline + prepare next shot (100%)"]["saving_s"], sc["pipeline + setup beside shot-0 cold start"]["saving_s"],
                        best, 100 * best / res["inputs"]["total_s"]),
        "hardware": {"cpu": None, "cores": None, "os": "model on M1 Pro records", "gpu": "Apple M1 Pro (historical records only)"},
        "revision": "b4ec3b0a0baf703a337f4abc828e38904f281e2d",
        "command": "python3 native/CloudResearch/Architecture/delivery_model.py",
        "metrics": {"serial_total_s": sc["serial (A4 as run)"]["total_s"], "a4_record_s": res["inputs"]["total_s"],
                    **{("saving_s:" + k): v["saving_s"] for k, v in sc.items()},
                    "overlap_ceiling_s": res["overlap_ceiling_s"], "transition_total_s": res["transition_total_s"]},
        "baseline": "perf-model-historical-001", "images": [],
        "notes": ("Inputs are historical (Phase674/Speed/measurements.json filmStayA4); scenarios are estimated: durations are held fixed and only "
                  "dependencies change, so each saving is what overlap alone could buy, never more. Unknowns: which shots need the water flow "
                  "(EB_FLOW is passed to every shot), how much of each 1.4 s transition is CPU/IO work versus GPU warm-up, and whether faststart "
                  "can be avoided. Encode is already overlapped (VideoToolbox; wall - GPU = 5.46 ms/frame). Water OPT1 "
                  "(perf-water-solver-001) shortens setup but saves nothing once setup is overlapped or the cache hits. Requires Apple Silicon to confirm."),
        "details": res,
    }
    (ev / "result.json").write_text(json.dumps(rec, indent=1))
    print("wrote", ev / "result.json")


if __name__ == "__main__":
    main()
