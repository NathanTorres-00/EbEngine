"""Regression tracking: an append-only history keyed by git revision and hardware.

  python3 native/CloudResearch/Lab/regress.py record [--suites run-all.json] [--no-probes] [--check]
         [--history Lab/history.jsonl] [--thresholds Lab/regress-thresholds.json] [--note "..."]
  python3 native/CloudResearch/Lab/regress.py check [--history ...]      # newest entry vs its predecessor
  python3 native/CloudResearch/Lab/regress.py show [--last 10]
  native/CloudResearch/Tests/run-all.sh --regress                        # run-all + record + check

Each entry holds: revision (sha, dirty), hardware (cpu, cores, os, gpu) and its fingerprint,
suite results from run-all's JSON, live probes (small timed workloads, median of >= 5 runs,
pinned with taskset when available; label measured) and tracked evidence metrics (whatever label
the record carries).  ``check`` compares the newest entry with the most recent earlier entry
on the same hardware fingerprint:
  * a suite that passed before and fails now is a regression;
  * a metric outside its absolute bound (min/max) is a regression on any hardware;
  * a metric that moved the wrong way by more than its relative tolerance is a regression, but
    only when hardware matches (a cloud CPU time is never compared with another machine's);
  * a metric marked "equal" (e.g. a determinism hash) that changed is reported as "changed"
    (a warning: an intended renderer change also changes it).
The history file is only ever appended to; existing lines are never rewritten.
"""
from __future__ import annotations

import argparse
import datetime as _dt
import hashlib
import json
import os
import shutil
import statistics
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import evidence as ev  # noqa: E402

HISTORY = HERE / "history.jsonl"
THRESHOLDS = HERE / "regress-thresholds.json"


def fingerprint(hw):
    key = json.dumps({k: hw.get(k) for k in ("cpu", "cores", "os", "gpu")}, sort_keys=True)
    return hashlib.sha256(key.encode()).hexdigest()[:12]


def pin_prefix():
    if shutil.which("taskset"):
        core = os.environ.get("EB_PIN_CORE", str(max(0, (os.cpu_count() or 1) - 1)))
        return ["taskset", "-c", core]
    return []


def median_ms(fn, runs=5):
    fn()  # warm-up
    ts = []
    for _ in range(runs):
        t = time.perf_counter()
        fn()
        ts.append((time.perf_counter() - t) * 1000)
    return statistics.median(ts), min(ts), max(ts)


# ---------------------------------------------------------------- probes


def probe_metrics():
    import numpy as np
    import metrics
    rng = np.random.default_rng(7)
    a = rng.random((144, 256, 3))
    b = np.clip(a + rng.normal(0, 0.02, a.shape), 0, 1)
    med, lo, hi = median_ms(lambda: metrics.compare_images(b, a, "display"))
    psnr = metrics.compare_images(b, a, "display")["psnr_db"]
    return {"metrics_compare_256x144_ms": round(med, 2), "metrics_compare_256x144_ms_min": round(lo, 2),
            "metrics_compare_256x144_ms_max": round(hi, 2), "metrics_psnr_fixture_db": round(psnr, 6)}


NODE_PROBE = r"""
const core = await import(process.argv[1]);
const p = core.riverValleyProject();
const t = [];
let f = core.renderFrame(p, { width: 96, height: 54, spp: 1, frame: 0 });
for (let i = 0; i < 5; i++) { const t0 = performance.now(); f = core.renderFrame(p, { width: 96, height: 54, spp: 1, frame: 0 }); t.push(performance.now() - t0); }
t.sort((a, b) => a - b);
const loo = core.looCheck();
console.log(JSON.stringify({ cpu_render_96x54_ms: +t[2].toFixed(2), cpu_render_96x54_ms_min: +t[0].toFixed(2), cpu_render_96x54_ms_max: +t[4].toFixed(2),
  cpu_render_hash: core.crc32(new Uint8Array(f.rgba.buffer)).toString(16), estimate_loo_mape_pct: +loo.weightedMapePct.toFixed(3) }));
"""


def probe_workspace():
    node = shutil.which("node")
    core = ev.ROOT / "Workspace" / "src" / "core" / "index.ts"
    if not node or not core.exists():
        return {}
    r = subprocess.run(pin_prefix() + [node, "--input-type=module", "-e", NODE_PROBE, str(core)],
                       capture_output=True, text=True, timeout=300)
    if r.returncode != 0:
        return {"workspace_probe_error": r.stderr.strip()[-200:]}
    return json.loads(r.stdout.strip().splitlines()[-1])


def run_probes():
    out = {}
    for fn in (probe_metrics, probe_workspace):
        try:
            out.update(fn())
        except Exception as e:  # a broken probe is recorded, not fatal
            out[f"{fn.__name__}_error"] = f"{type(e).__name__}: {e}"[:200]
    return out


# ---------------------------------------------------------------- entries


def tracked_evidence(thresholds):
    out = {}
    for t in thresholds.get("metrics", []):
        src = t.get("source", "")
        if not src.startswith("evidence:"):
            continue
        _, rid, key = src.split(":", 2)
        f = ev.EVIDENCE / rid / "result.json"
        if f.exists():
            rec = json.loads(f.read_text())
            if key in rec["metrics"]:
                out[t["name"]] = {"value": rec["metrics"][key], "label": rec["label"], "evidence": rid}
    return out


def make_entry(suites=None, probes=None, thresholds=None, note=""):
    hw = ev.hardware()
    hwk = {k: hw.get(k) for k in ("cpu", "cores", "os", "gpu")}
    rev = ev.git_revision()
    valid = ev.validate_all()
    entry = {
        "schema": "eb.regress/1", "time": _dt.datetime.now(_dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "revision": {"sha": rev["sha"], "dirty": rev["dirty"]}, "hardware": hwk, "hardware_key": fingerprint(hwk),
        "pin": " ".join(pin_prefix()) or None, "note": note,
        "suites": {s["name"]: {"result": s["result"], "seconds": s["seconds"]} for s in (suites or {}).get("suites", [])},
        "probes": {"label": "measured", **(probes or {})},
        "evidence": {"records": len(valid), "invalid": sum(1 for r in valid if r["errors"])},
        "tracked": tracked_evidence(thresholds or {}),
    }
    return entry


def append(entry, history=HISTORY):
    history = Path(history)
    history.parent.mkdir(parents=True, exist_ok=True)
    with open(history, "a", encoding="utf-8") as f:   # append-only
        f.write(json.dumps(entry, sort_keys=True) + "\n")


def load(history=HISTORY):
    p = Path(history)
    if not p.exists():
        return []
    out = []
    for line in p.read_text().splitlines():
        line = line.strip()
        if line:
            try:
                out.append(json.loads(line))
            except json.JSONDecodeError:
                continue
    return out


def value_of(entry, name):
    """Look a threshold name up in an entry: probe.<k>, tracked <name>, evidence.<k>."""
    if name.startswith("probe."):
        return entry.get("probes", {}).get(name[6:])
    if name.startswith("evidence."):
        return entry.get("evidence", {}).get(name[9:])
    t = entry.get("tracked", {}).get(name)
    return t["value"] if isinstance(t, dict) else None


def check(entries, thresholds):
    """Compare entries[-1] with the newest earlier entry on the same hardware. Returns a report."""
    if not entries:
        return {"status": "empty", "regressions": [], "warnings": [], "compared_with": None}
    cur = entries[-1]
    prev = next((e for e in reversed(entries[:-1]) if e.get("hardware_key") == cur.get("hardware_key")), None)
    regs, warns, rows = [], [], []
    if prev:
        for name, s in cur.get("suites", {}).items():
            before = prev.get("suites", {}).get(name, {}).get("result")
            if before == "PASS" and s["result"] in ("FAIL", "TIMEOUT"):
                regs.append(f"suite {name}: PASS -> {s['result']}")
            elif before is None and s["result"] in ("FAIL", "TIMEOUT"):
                warns.append(f"suite {name}: new suite {s['result']}")
    else:
        for name, s in cur.get("suites", {}).items():
            if s["result"] in ("FAIL", "TIMEOUT"):
                warns.append(f"suite {name}: {s['result']} (no earlier entry on this hardware)")
    for t in thresholds.get("metrics", []):
        name = t["name"]
        v = value_of(cur, name)
        row = {"name": name, "value": v, "previous": value_of(prev, name) if prev else None, "status": "ok"}
        if v is None:
            row["status"] = "missing"
            rows.append(row)
            continue
        if isinstance(v, (int, float)):
            if "max" in t and v > t["max"]:
                regs.append(f"{name} = {v} above bound {t['max']}"); row["status"] = "regression"
            if "min" in t and v < t["min"]:
                regs.append(f"{name} = {v} below bound {t['min']}"); row["status"] = "regression"
        p = row["previous"]
        if t.get("equal"):
            if p is not None and p != v:
                warns.append(f"{name} changed {p} -> {v}"); row["status"] = "changed"
        elif p is not None and isinstance(v, (int, float)) and isinstance(p, (int, float)) and "rel_tol" in t:
            worse = (v - p) if t.get("direction", "lower") == "lower" else (p - v)
            if p != 0 and worse / abs(p) > t["rel_tol"]:
                regs.append(f"{name}: {p} -> {v} ({100 * worse / abs(p):+.1f}% worse, tolerance {100 * t['rel_tol']:.0f}%)")
                row["status"] = "regression"
        rows.append(row)
    if cur.get("evidence", {}).get("invalid"):
        regs.append(f"{cur['evidence']['invalid']} invalid evidence record(s)")
    return {"status": "regression" if regs else "ok", "regressions": regs, "warnings": warns, "rows": rows,
            "compared_with": prev and {"time": prev["time"], "sha": prev["revision"]["sha"]},
            "hardware_key": cur.get("hardware_key"), "time": cur.get("time")}


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    for n in ("record", "check", "show"):
        s = sub.add_parser(n)
        s.add_argument("--history", default=os.environ.get("EB_REGRESS_HISTORY", str(HISTORY)))
        s.add_argument("--thresholds", default=str(THRESHOLDS))
        if n == "record":
            s.add_argument("--suites")
            s.add_argument("--no-probes", action="store_true")
            s.add_argument("--check", action="store_true")
            s.add_argument("--note", default="")
        if n == "show":
            s.add_argument("--last", type=int, default=10)
    a = ap.parse_args(argv)
    th = json.loads(Path(a.thresholds).read_text()) if Path(a.thresholds).exists() else {}
    if a.cmd == "record":
        suites = json.loads(Path(a.suites).read_text()) if a.suites else None
        e = make_entry(suites, None if a.no_probes else run_probes(), th, a.note)
        append(e, a.history)
        print(f"recorded {e['time']} {e['revision']['sha'] and e['revision']['sha'][:10]}{'+dirty' if e['revision']['dirty'] else ''} hw {e['hardware_key']} -> {a.history}")
        if not a.check:
            return 0
    if a.cmd == "show":
        for e in load(a.history)[-a.last:]:
            s = e.get("suites", {})
            print(f"{e['time']} {str(e['revision']['sha'])[:10]} hw {e['hardware_key']} suites {sum(v['result'] == 'PASS' for v in s.values())}/{len(s)} "
                  + " ".join(f"{k}={v}" for k, v in e.get("probes", {}).items() if k.endswith("_ms")))
        return 0
    rep = check(load(a.history), th)
    for r in rep["regressions"]:
        print("REGRESSION " + r)
    for w in rep["warnings"]:
        print("warning    " + w)
    print(f"regression check: {rep['status']}" + (f" (vs {rep['compared_with']['time']})" if rep.get("compared_with") else " (no earlier entry on this hardware)"))
    return 1 if rep["status"] == "regression" else 0


if __name__ == "__main__":
    sys.exit(main())
