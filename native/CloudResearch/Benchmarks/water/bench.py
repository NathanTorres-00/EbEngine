#!/usr/bin/env python3
"""Water solver on Linux: cross-platform determinism check and bit-exact optimizations.

1. Builds native/Phase6731/Tools/water.cpp UNMODIFIED (build.sh) with and without
   FMA contraction, runs it, and compares the flow.bin SHA-256 with the hash the
   M1 Pro recorded for A4 (Phase674/Speed/measurements.json filmStayA4.flow.sha).
2. Times the unmodified build and water_opt.cpp (OPT1 serial, OPT2 two threads),
   pinned with taskset, and checks every run's output hash against the unmodified
   Linux build (bit-exact requirement).
Outputs (~1.1 GB each) go to out/ and are deleted at the end.

Usage: python3 bench.py [--runs 5] [--evidence DIR]
"""
from __future__ import annotations

import argparse, hashlib, json, os, platform, shutil, statistics as st, subprocess as sp, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[3]
OUT = HERE / "out"
FLOW_BYTES = 1440 * 192 * 256 * 16


def sha(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 22), b""):
            h.update(block)
    return h.hexdigest()


def run(binary: str, cores: str, out_name: str, threads: int | None = None) -> dict:
    env = dict(os.environ)
    env.pop("EB_WATER_THREADS", None)
    if threads:
        env["EB_WATER_THREADS"] = str(threads)
    dest = OUT / out_name
    t = time.perf_counter()
    p = sp.run(["taskset", "-c", cores, str(OUT / binary), str(OUT / "cache"), str(dest)],
               capture_output=True, text=True, env=env)
    wall = time.perf_counter() - t
    if p.returncode != 0:
        raise RuntimeError(f"{binary} failed: {p.returncode} {p.stderr[:400]}")
    solver = json.loads(p.stdout)
    assert dest.stat().st_size == FLOW_BYTES
    return {"wall_s": wall, "grid_s": solver["gridSeconds"], "sha": sha(dest), "solver": solver}


def summary(xs):
    return {"median": st.median(xs), "min": min(xs), "max": max(xs), "n": len(xs)}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--runs", type=int, default=5)
    ap.add_argument("--evidence", default=str(REPO / "native/CloudResearch/Evidence/perf-water-solver-001"))
    a = ap.parse_args()
    free = shutil.disk_usage(HERE).free / 2**30
    if free < 5:
        print(f"only {free:.1f} GiB free; need 5", file=sys.stderr)
        return 2
    sp.run(["bash", str(HERE / "build.sh")], check=True, stdout=sp.DEVNULL)
    m = json.loads((REPO / "native/Phase674/Speed/measurements.json").read_text())
    mac = m["filmStayA4"]["measured"]["flow"]
    inputs_match = sha(OUT / "cache/grass_path_2.raw") == mac["key"][1]
    fma = run("water-fma", "1", "flow-fma.bin")
    nofma = run("water-nofma", "1", "flow-nofma.bin")
    (OUT / "flow-nofma.bin").unlink()
    ref = fma["sha"]
    variants = [("unmodified-fma", "water-fma", "1", None), ("opt1-serial", "water-opt", "1", 1),
                ("opt2-2threads", "water-opt", "0,1", 2)]
    times = {v[0]: [] for v in variants}
    exact = {v[0]: True for v in variants}
    for r in range(a.runs):  # interleaved so drift in machine load hits every variant
        for name, binary, cores, threads in variants:
            res = run(binary, cores, "flow-bench.bin", threads)
            times[name].append(res)
            exact[name] &= res["sha"] == ref
            print(f"run {r} {name}: {res['wall_s']:.2f} s wall, grid {res['grid_s']:.2f} s, exact={res['sha'] == ref}", flush=True)
    for f in OUT.glob("flow-*.bin"):
        f.unlink()
    base = st.median([x["wall_s"] for x in times["unmodified-fma"]])
    result = {
        "mac_a4_flow_sha": mac["sha"], "linux_fma_sha": ref, "linux_nofma_sha": nofma["sha"],
        "input_grass_sha_matches_mac_key": inputs_match,
        "cross_platform_match": ref == mac["sha"], "nofma_matches_mac": nofma["sha"] == mac["sha"],
        "solver_fma": fma["solver"], "solver_nofma": nofma["solver"],
        "timing": {k: {"wall_s": summary([x["wall_s"] for x in v]), "grid_s": summary([x["grid_s"] for x in v]),
                       "bit_exact_vs_unmodified": exact[k],
                       "wall_saving_pct": 100 * (1 - st.median([x["wall_s"] for x in v]) / base)}
                   for k, v in times.items()},
        "hardware": platform.processor() or platform.machine(), "free_gib_before": round(free, 1),
    }
    ev = Path(a.evidence)
    ev.mkdir(parents=True, exist_ok=True)
    (ev / "bench.json").write_text(json.dumps(result, indent=1))
    print(json.dumps({k: result[k] for k in ("cross_platform_match", "nofma_matches_mac", "linux_fma_sha")}, indent=1))
    for k, v in result["timing"].items():
        print(k, round(v["wall_s"]["median"], 2), "s", "exact" if v["bit_exact_vs_unmodified"] else "NOT EXACT",
              f"{v['wall_saving_pct']:.1f}%")
    return 0 if all(exact.values()) else 1


if __name__ == "__main__":
    sys.exit(main())
