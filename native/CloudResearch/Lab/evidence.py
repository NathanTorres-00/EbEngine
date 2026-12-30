"""Evidence validator, baseline manager and comparison reports for native/CloudResearch.

Commands (run from the repo root or anywhere; paths resolve relative to CloudResearch):

  python3 native/CloudResearch/Lab/evidence.py validate [--strict] [--json]
  python3 native/CloudResearch/Lab/evidence.py scaffold <id> --owner lab --label measured --title "..."
  python3 native/CloudResearch/Lab/evidence.py baseline add <name> <evidence-id> [--force]
  python3 native/CloudResearch/Lab/evidence.py baseline list
  python3 native/CloudResearch/Lab/evidence.py compare <evidence-id> --baseline <name>
         [--rule wall_s:lower:0.03] [--rule psnr_db:higher:0.1:abs] [--out report.json]
  python3 native/CloudResearch/Lab/evidence.py hardware

The format is defined in native/CloudResearch/EVIDENCE.md.  ``compare`` refuses (exit 3)
to call a change a regression or an improvement when the two results do not share a label
and hardware, because a cloud CPU time is never an M1 Pro GPU time.
"""
from __future__ import annotations

import argparse
import datetime as _dt
import json
import math
import os
import platform
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent          # native/CloudResearch
REPO = ROOT.parent.parent
EVIDENCE = ROOT / "Evidence"
BASELINES = Path(__file__).resolve().parent / "baselines.json"

LABELS = ("measured", "historical", "estimated", "projected", "hypothesized", "requires-apple-silicon")
OWNERS = ("perf", "realism", "lab")
REQUIRED = {
    "id": str, "title": str, "owner": str, "date": str, "label": str, "summary": str,
    "hardware": dict, "revision": str, "command": str, "metrics": dict,
    "baseline": (str, type(None)), "images": list, "notes": str,
}
HARDWARE_KEYS = ("cpu", "cores", "os", "gpu")
MAX_IMAGE_BYTES = 400 * 1024


# ---------------------------------------------------------------- validation


def validate_record(rec, folder=None):
    """Return (errors, warnings) for one parsed result.json."""
    errors, warnings = [], []
    if not isinstance(rec, dict):
        return ["result.json is not a JSON object"], []
    for key, typ in REQUIRED.items():
        if key not in rec:
            errors.append(f"missing field '{key}'")
        elif not isinstance(rec[key], typ):
            errors.append(f"field '{key}' has type {type(rec[key]).__name__}")
    extra = sorted(set(rec) - set(REQUIRED))
    if extra:
        warnings.append("extra fields: " + ", ".join(extra))
    label = rec.get("label")
    if isinstance(label, str) and label not in LABELS:
        errors.append(f"label '{label}' not one of {', '.join(LABELS)}")
    owner = rec.get("owner")
    if isinstance(owner, str) and owner not in OWNERS:
        errors.append(f"owner '{owner}' not one of {', '.join(OWNERS)}")
    rid = rec.get("id")
    if isinstance(rid, str):
        if folder is not None and rid != folder.name:
            errors.append(f"id '{rid}' differs from folder name '{folder.name}'")
        if isinstance(owner, str) and owner in OWNERS and not rid.startswith(owner + "-"):
            warnings.append(f"id '{rid}' does not start with owner prefix '{owner}-'")
    date = rec.get("date")
    if isinstance(date, str):
        try:
            _dt.date.fromisoformat(date)
        except ValueError:
            errors.append(f"date '{date}' is not YYYY-MM-DD")
    hw = rec.get("hardware")
    if isinstance(hw, dict):
        for k in HARDWARE_KEYS:
            if k not in hw:
                errors.append(f"hardware missing '{k}'")
    met = rec.get("metrics")
    if isinstance(met, dict):
        for k, v in met.items():
            if isinstance(v, bool) or not isinstance(v, (int, float, str, dict, list, type(None))):
                errors.append(f"metric '{k}' has unsupported type {type(v).__name__}")
            elif isinstance(v, float) and not math.isfinite(v):
                errors.append(f"metric '{k}' is not finite (JSON cannot hold it; use a string)")
        if not met:
            warnings.append("metrics is empty")
    if isinstance(rec.get("summary"), str) and not rec["summary"].strip():
        errors.append("summary is empty")
    if label == "measured" and isinstance(rec.get("command"), str) and not rec["command"].strip():
        errors.append("measured result without a reproduction command")
    if label == "measured" and isinstance(rec.get("revision"), str) and not rec["revision"].strip():
        errors.append("measured result without a revision")
    if isinstance(rec.get("images"), list) and folder is not None:
        for name in rec["images"]:
            if not isinstance(name, str):
                errors.append("images entries must be strings")
                continue
            p = (folder / name)
            if not p.exists():
                errors.append(f"image '{name}' not found")
            elif p.stat().st_size > MAX_IMAGE_BYTES:
                warnings.append(f"image '{name}' is {p.stat().st_size // 1024} KB (> 400 KB)")
    return errors, warnings


def load_all(evidence_dir=EVIDENCE):
    """Yield (folder, record_or_None, parse_error_or_None) for each Evidence/*/result.json."""
    if not evidence_dir.is_dir():
        return
    for folder in sorted(p for p in evidence_dir.iterdir() if p.is_dir()):
        f = folder / "result.json"
        if not f.exists():
            yield folder, None, "no result.json"
            continue
        try:
            yield folder, json.loads(f.read_text()), None
        except json.JSONDecodeError as e:
            yield folder, None, f"invalid JSON: {e}"


def validate_all(evidence_dir=EVIDENCE):
    report = []
    for folder, rec, err in load_all(evidence_dir):
        if err == "no result.json":   # folder may still be in progress; --strict fails it
            report.append({"id": folder.name, "errors": [], "warnings": [err]})
        elif err:
            report.append({"id": folder.name, "errors": [err], "warnings": []})
        else:
            e, w = validate_record(rec, folder)
            report.append({"id": folder.name, "errors": e, "warnings": w})
    return report


# ---------------------------------------------------------------- metadata


def hardware():
    cpu = platform.processor() or platform.machine()
    try:
        for line in Path("/proc/cpuinfo").read_text().splitlines():
            if line.startswith("model name"):
                cpu = line.split(":", 1)[1].strip()
                break
    except OSError:
        pass
    if sys.platform == "darwin":
        try:
            cpu = subprocess.check_output(["sysctl", "-n", "machdep.cpu.brand_string"], text=True).strip()
        except (OSError, subprocess.CalledProcessError):
            pass
    gpu = None
    if Path("/dev/dri").exists():
        gpu = "dri device present (unidentified)"
    if sys.platform == "darwin":
        gpu = "Apple GPU (see system_profiler)"
    mem = None
    try:
        for line in Path("/proc/meminfo").read_text().splitlines():
            if line.startswith("MemTotal"):
                mem = round(int(line.split()[1]) / 1024 / 1024, 1)
    except OSError:
        pass
    return {"cpu": cpu, "cores": os.cpu_count(), "os": f"{platform.system()} {platform.release()}",
            "arch": platform.machine(), "memory_gib": mem, "gpu": gpu}


def git_revision():
    """Read-only: HEAD sha and whether the tree has local changes."""
    try:
        sha = subprocess.check_output(["git", "-C", str(REPO), "rev-parse", "HEAD"], text=True,
                                      stderr=subprocess.DEVNULL).strip()
        dirty = bool(subprocess.check_output(["git", "-C", str(REPO), "status", "--porcelain"], text=True,
                                             stderr=subprocess.DEVNULL).strip())
        return {"sha": sha, "dirty": dirty}
    except (OSError, subprocess.CalledProcessError):
        return {"sha": None, "dirty": None}


def scaffold(rid, owner, label, title, baseline=None):
    if owner not in OWNERS or label not in LABELS:
        raise ValueError("bad owner or label")
    hw = hardware()
    rev = git_revision()
    return {
        "id": rid, "title": title, "owner": owner, "date": _dt.date.today().isoformat(), "label": label,
        "summary": "", "hardware": {k: hw[k] for k in HARDWARE_KEYS},
        "revision": (rev["sha"] or "") + ("+dirty" if rev["dirty"] else ""),
        "command": "", "metrics": {}, "baseline": baseline, "images": [], "notes": "",
    }


# ---------------------------------------------------------------- baselines


def load_baselines(path=BASELINES):
    if Path(path).exists():
        return json.loads(Path(path).read_text())
    return {}


def save_baselines(data, path=BASELINES):
    Path(path).write_text(json.dumps(data, indent=2, sort_keys=True) + "\n")


def find_record(rid, evidence_dir=EVIDENCE):
    f = Path(evidence_dir) / rid / "result.json"
    if not f.exists():
        raise FileNotFoundError(f"no evidence {rid}")
    return json.loads(f.read_text())


def register_baseline(name, rid, evidence_dir=EVIDENCE, path=BASELINES, force=False):
    rec = find_record(rid, evidence_dir)
    errors, _ = validate_record(rec, Path(evidence_dir) / rid)
    if errors:
        raise ValueError(f"{rid} does not validate: {errors}")
    data = load_baselines(path)
    if name in data and not force:
        raise ValueError(f"baseline '{name}' exists (use --force)")
    data[name] = {"evidence": rid, "label": rec["label"], "hardware": rec["hardware"],
                  "revision": rec["revision"], "metrics": rec["metrics"],
                  "registered": _dt.date.today().isoformat()}
    save_baselines(data, path)
    return data[name]


def default_direction(metric):
    m = metric.lower()
    if m.endswith("frame") or m.endswith("frames") or m.endswith("_index") or m.startswith("n_"):
        return None
    if any(s in m for s in ("psnr", "ssim", "speedup", "fps", "throughput", "saved", "margin")):
        return "higher"
    if any(s in m for s in ("_s", "_ms", "time", "seconds", "error", "rmse", "mse", "flicker",
                            "bytes", "memory", "rss", "peak", "latency")):
        return "lower"
    return None


def parse_rule(text):
    """'name:lower|higher:tol[:abs|rel]' -> dict."""
    parts = text.split(":")
    if len(parts) not in (3, 4) or parts[1] not in ("lower", "higher"):
        raise ValueError(f"bad rule '{text}' (want name:lower|higher:tolerance[:abs|rel])")
    return {"metric": parts[0], "direction": parts[1], "tolerance": float(parts[2]),
            "mode": parts[3] if len(parts) == 4 else "rel"}


def comparable(a, b):
    """Two results can be ranked only if label and hardware (cpu, gpu) agree."""
    reasons = []
    if a.get("label") != b.get("label"):
        reasons.append(f"label {a.get('label')} vs {b.get('label')}")
    ha, hb = a.get("hardware") or {}, b.get("hardware") or {}
    for k in ("cpu", "gpu"):
        if ha.get(k) != hb.get(k):
            reasons.append(f"hardware.{k} {ha.get(k)!r} vs {hb.get(k)!r}")
    return not reasons, reasons


def compare_metrics(run_metrics, base_metrics, rules=(), default_tolerance=0.02):
    """Compare numeric metrics.  Returns rows with status improved|regressed|unchanged|unranked."""
    by_name = {r["metric"]: r for r in rules}
    rows = []
    for k in sorted(set(run_metrics) | set(base_metrics)):
        a, b = run_metrics.get(k), base_metrics.get(k)
        row = {"metric": k, "run": a, "baseline": b}
        if not all(isinstance(v, (int, float)) and not isinstance(v, bool) for v in (a, b)):
            row["status"] = "missing" if a is None or b is None else "non-numeric"
            rows.append(row)
            continue
        rule = by_name.get(k) or {"direction": default_direction(k), "tolerance": default_tolerance, "mode": "rel"}
        delta = a - b
        rel = delta / abs(b) if b != 0 else (0.0 if delta == 0 else math.copysign(math.inf, delta))
        row.update(delta=delta, relative=rel if math.isfinite(rel) else None, direction=rule["direction"],
                   tolerance=rule["tolerance"], mode=rule["mode"])
        if rule["direction"] is None:
            row["status"] = "unranked"
        else:
            size = abs(delta) if rule["mode"] == "abs" else abs(rel)
            better = delta > 0 if rule["direction"] == "higher" else delta < 0
            if size <= rule["tolerance"] or delta == 0:
                row["status"] = "unchanged"
            else:
                row["status"] = "improved" if better else "regressed"
        rows.append(row)
    return rows


def compare(rid, baseline_name, rules=(), evidence_dir=EVIDENCE, path=BASELINES):
    base = load_baselines(path).get(baseline_name)
    if base is None:
        raise KeyError(f"no baseline '{baseline_name}'")
    run = find_record(rid, evidence_dir)
    ok, reasons = comparable(run, base)
    rows = compare_metrics(run.get("metrics", {}), base.get("metrics", {}), rules)
    if not ok:
        for r in rows:
            if r.get("status") in ("improved", "regressed", "unchanged"):
                r["status"] = "not-comparable"
    return {
        "generated": _dt.datetime.now(_dt.timezone.utc).isoformat(timespec="seconds"),
        "run": rid, "baseline": baseline_name, "baseline_evidence": base["evidence"],
        "comparable": ok, "not_comparable_because": reasons,
        "run_label": run.get("label"), "baseline_label": base.get("label"),
        "run_hardware": run.get("hardware"), "baseline_hardware": base.get("hardware"),
        "run_revision": run.get("revision"), "baseline_revision": base.get("revision"),
        "host": hardware(), "host_git": git_revision(),
        "regressions": [r["metric"] for r in rows if r.get("status") == "regressed"],
        "improvements": [r["metric"] for r in rows if r.get("status") == "improved"],
        "rows": rows,
    }


# ---------------------------------------------------------------- CLI


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--evidence", default=str(EVIDENCE), help="Evidence directory")
    ap.add_argument("--baselines", default=str(BASELINES), help="baselines.json path")
    sub = ap.add_subparsers(dest="cmd", required=True)
    v = sub.add_parser("validate")
    v.add_argument("--strict", action="store_true", help="warnings fail too")
    v.add_argument("--json", action="store_true")
    s = sub.add_parser("scaffold")
    s.add_argument("id")
    s.add_argument("--owner", required=True, choices=OWNERS)
    s.add_argument("--label", required=True, choices=LABELS)
    s.add_argument("--title", default="")
    s.add_argument("--baseline")
    s.add_argument("--write", action="store_true", help="write Evidence/<id>/result.json (refuses to overwrite)")
    b = sub.add_parser("baseline")
    bsub = b.add_subparsers(dest="bcmd", required=True)
    ba = bsub.add_parser("add")
    ba.add_argument("name")
    ba.add_argument("evidence_id")
    ba.add_argument("--force", action="store_true")
    bsub.add_parser("list")
    c = sub.add_parser("compare")
    c.add_argument("evidence_id")
    c.add_argument("--baseline", required=True)
    c.add_argument("--rule", action="append", default=[], help="metric:lower|higher:tolerance[:abs|rel]")
    c.add_argument("--out")
    sub.add_parser("hardware")
    args = ap.parse_args(argv)
    ev, bl = Path(args.evidence), Path(args.baselines)

    if args.cmd == "validate":
        rep = validate_all(ev)
        bad = [r for r in rep if r["errors"] or (args.strict and r["warnings"])]
        if args.json:
            print(json.dumps({"checked": len(rep), "failed": len(bad), "results": rep}, indent=2))
        else:
            for r in rep:
                mark = "FAIL" if r in bad else "ok  "
                print(f"{mark} {r['id']}")
                for e in r["errors"]:
                    print(f"     error: {e}")
                for w in r["warnings"]:
                    print(f"     warn:  {w}")
            print(f"{len(rep)} checked, {len(bad)} failed")
        return 1 if bad else 0
    if args.cmd == "scaffold":
        rec = scaffold(args.id, args.owner, args.label, args.title, args.baseline)
        if args.write:
            d = ev / args.id
            if (d / "result.json").exists():
                print("refusing to overwrite", d / "result.json", file=sys.stderr)
                return 2
            d.mkdir(parents=True, exist_ok=True)
            (d / "result.json").write_text(json.dumps(rec, indent=2) + "\n")
        print(json.dumps(rec, indent=2))
        return 0
    if args.cmd == "baseline":
        if args.bcmd == "add":
            print(json.dumps(register_baseline(args.name, args.evidence_id, ev, bl, args.force), indent=2))
        else:
            for name, b in sorted(load_baselines(bl).items()):
                print(f"{name}: {b['evidence']} [{b['label']}] {b['hardware'].get('cpu')}")
        return 0
    if args.cmd == "compare":
        rep = compare(args.evidence_id, args.baseline, [parse_rule(r) for r in args.rule], ev, bl)
        text = json.dumps(rep, indent=2)
        if args.out:
            Path(args.out).write_text(text + "\n")
        print(text)
        if not rep["comparable"]:
            return 3
        return 1 if rep["regressions"] else 0
    if args.cmd == "hardware":
        print(json.dumps({"hardware": hardware(), "git": git_revision()}, indent=2))
        return 0
    return 2


if __name__ == "__main__":
    sys.exit(main())
