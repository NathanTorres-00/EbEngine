"""Aggregate Evidence/*/result.json into Dashboard/data.js for the static dashboard.

  python3 native/CloudResearch/Dashboard/build.py [--evidence DIR] [--out Dashboard/data.js]

Then open Dashboard/index.html in a browser (or serve native/CloudResearch with
`python3 -m http.server` so the in-browser heatmap can read image pixels).

Image pairs: an evidence record whose images contain `<stem>-reference.<ext>` and
`<stem>-candidate.<ext>` (also `-ref` / `-cand`) gets a wipe/heatmap viewer.  The build
computes PSNR/SSIM/max error for each pair with Lab/metrics.py and writes a heatmap to
Dashboard/out/heatmaps/ (ignored by Git) as a fallback for file:// viewing.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import math
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
REPO = ROOT.parent.parent
sys.path.insert(0, str(ROOT / "Lab"))
import evidence as ev  # noqa: E402

MEASUREMENTS = REPO / "native/Phase674/Speed/measurements.json"
SEQ = re.compile(r"^(?P<stem>.+?)-(?P<variant>[A-Za-z0-9_.]+)-(?P<idx>\d{3,})\.(?P<ext>png|jpe?g)$", re.I)
HISTORY = ROOT / "Lab" / "history.jsonl"
PAIR = re.compile(r"^(?P<stem>.+?)[-_](?P<role>reference|ref|candidate|cand)\.(?P<ext>png|jpe?g|pfm)$", re.I)


def _finite(o):
    if isinstance(o, float) and not math.isfinite(o):
        return None
    if isinstance(o, dict):
        return {k: _finite(v) for k, v in o.items()}
    if isinstance(o, list):
        return [_finite(v) for v in o]
    return o


NOT_A_FRAME = re.compile(r"(sample|heat|diff|mask|profile|plot|chart|hist)", re.I)


def find_pairs(images):
    """Reference/candidate pairs among an evidence record's images.

    1. Explicit: `<stem>-reference.<ext>` with `<stem>-candidate.<ext>` (also -ref / -cand).
    2. Implicit: any image whose name contains "reference" pairs with every other image in the
       same folder whose name starts with the same stem (e.g. `scene-reference.png` with
       `scene-before.png`, `scene-after.png`; `reference.png` with all others), skipping maps
       such as sample counts, heatmaps, masks and plots.
    """
    names = [n for n in images if isinstance(n, str)]
    out, seen = [], set()
    groups = {}
    for name in names:
        m = PAIR.match(Path(name).name)
        if m:
            role = "reference" if m["role"].lower().startswith("ref") else "candidate"
            groups.setdefault(str(Path(name).parent / m["stem"]), {})[role] = name
    for k, v in sorted(groups.items()):
        if "reference" in v and "candidate" in v:
            out.append({"stem": k, **v})
            seen.add((v["reference"], v["candidate"]))
    for ref in names:
        base = Path(ref).name
        if "reference" not in base.lower():
            continue
        stem = base[: base.lower().index("reference")]
        for cand in names:
            cb = Path(cand).name
            if cand == ref or Path(cand).parent != Path(ref).parent or Path(cand).suffix.lower() != Path(ref).suffix.lower():
                continue
            if not cb.startswith(stem) or "reference" in cb.lower() or NOT_A_FRAME.search(cb[len(stem):]):
                continue
            if (ref, cand) in seen:
                continue
            seen.add((ref, cand))
            out.append({"stem": f"{stem}{Path(cb).stem[len(stem):]}".strip("-_") or Path(cb).stem, "reference": ref, "candidate": cand})
    return out[:12]


def pair_metrics(folder, pair, heat_dir, rid):
    import metrics
    try:
        a, sa = metrics.read_image(folder / pair["candidate"])
        b, sb = metrics.read_image(folder / pair["reference"])
        if sa != sb or a.shape != b.shape:
            return {"error": f"pair differs in space or shape ({sa}/{sb}, {a.shape}/{b.shape})"}
        r = metrics.compare_images(a, b, sa)
        heat_dir.mkdir(parents=True, exist_ok=True)
        name = f"{rid}--{Path(pair['stem']).name}.png"
        _, scale = metrics.diff_heatmap(a, b, path=heat_dir / name)
        return {"space": sa, "psnr_db": r["psnr_db"], "ssim_luma": r.get("ssim", {}).get("luma"),
                "max_error": r["max_error"], "heatmap": f"out/heatmaps/{name}", "heat_white_at": scale}
    except Exception as e:  # keep the dashboard building; report the problem
        return {"error": f"{type(e).__name__}: {e}"}


def historical_tables(path=MEASUREMENTS):
    if not path.exists():
        return None
    d = json.loads(path.read_text())
    films = []
    for name in ("filmStayA4", "filmStayA3", "filmStayA1"):
        if name not in d:
            continue
        m, dec = d[name]["measured"], d[name]["decoded"]
        films.append({"run": name, "seconds": m["seconds"], "margin_s": m["margin"], "render_ms": m["mean"]["render"],
                      "psnr_db": dec["psnr"], "ssim": dec["ssim"], "ssim_min": dec["minimum"], "worst_frame": dec["frame"],
                      "shots": [{"seconds": s["seconds"], "spp": s["spp"], "gpu_ms": s["gpu"], "p95_ms": s["p95"]}
                                for s in m["shots"]]})
    stills = [{"variant": k, "before_s": d[k]["before"], "after_s": d[k]["after"], "peak": d[k]["peak"]}
              for k in ("SwiftCA", "SwiftCB", "SwiftCC", "TileTest1") if k in d]
    pilots = []
    for name, p in zip(("StayPilotA", "StayPilotC", "ControlPilot1", "TilePilot1"), d.get("pilots", [])):
        pilots.append({"pilot": name, "elapsed_s": p["elapsed"], "extrapolated_film_s": p["projected"], "frames": 48})
    sunset = [{"run": k, "ms": v["ms"], **{f"{ref}_peak": v[ref]["peak"] for ref in ("SpeedBase", "SwiftCA", "TileTest1")}}
              for k, v in d.get("sunset", {}).items()]
    return {"label": "historical", "source": "native/Phase674/Speed/measurements.json",
            "hardware": "Apple M1 Pro", "films": films, "stills": stills, "pilots": pilots, "sunset": sunset}


def find_sequences(images, metrics=None):
    """Frame sequences among a record's images: `<stem>-<variant>-<NNN>.png`, at least two frames
    per variant and one variant named reference/ref.  Per-frame metrics and heatmaps come from the
    record's metrics["sequence"] when its stem matches."""
    groups = {}
    for name in images:
        m = SEQ.match(Path(name).name) if isinstance(name, str) else None
        if m:
            groups.setdefault(str(Path(name).parent / m["stem"]), {}).setdefault(m["variant"], []).append((int(m["idx"]), name))
    out = []
    for stem, variants in sorted(groups.items()):
        ref = next((v for v in variants if v.lower() in ("reference", "ref")), None)
        if ref is None or len(variants[ref]) < 2:
            continue
        frames = {v: [n for _, n in sorted(fs)] for v, fs in variants.items() if len(fs) == len(variants[ref])}
        seq = {"stem": stem, "reference": ref, "variants": [v for v in frames if v != ref], "files": frames}
        meta = (metrics or {}).get("sequence")
        if isinstance(meta, dict) and Path(stem).name == meta.get("stem"):
            seq.update({k: meta[k] for k in ("frames", "per_frame", "heatmaps") if k in meta})
        out.append(seq)
    return out


def history_entries(path=HISTORY):
    """Lab/history.jsonl entries with each one's regression check against its predecessor."""
    try:
        import regress
    except ImportError:
        return {"entries": [], "thresholds": {}}
    entries = regress.load(path)
    th = json.loads(regress.THRESHOLDS.read_text()) if regress.THRESHOLDS.exists() else {}
    out = []
    for i, e in enumerate(entries):
        c = regress.check(entries[: i + 1], th)
        suites = e.get("suites", {})
        out.append({"time": e.get("time"), "sha": (e.get("revision") or {}).get("sha"), "dirty": (e.get("revision") or {}).get("dirty"),
                    "hardware_key": e.get("hardware_key"), "cpu": (e.get("hardware") or {}).get("cpu"), "note": e.get("note", ""),
                    "suites_pass": sum(1 for v in suites.values() if v.get("result") == "PASS"), "suites_total": len(suites),
                    "failed_suites": sorted(k for k, v in suites.items() if v.get("result") in ("FAIL", "TIMEOUT")),
                    "probes": e.get("probes", {}), "tracked": {k: v.get("value") for k, v in (e.get("tracked") or {}).items()},
                    "evidence": e.get("evidence", {}), "status": c["status"], "regressions": c["regressions"], "warnings": c["warnings"],
                    "compared_with": c.get("compared_with")})
    return {"entries": out, "source": "Lab/history.jsonl", "thresholds": th.get("metrics", [])}


def build(evidence_dir=ev.EVIDENCE, heat_dir=HERE / "out" / "heatmaps"):
    records = []
    for folder, rec, err in ev.load_all(evidence_dir):
        if rec is None:
            records.append({"id": folder.name, "invalid": [err], "warnings": []})
            continue
        errors, warnings = ev.validate_record(rec, folder)
        item = dict(rec)
        item["invalid"] = errors
        item["warnings"] = warnings
        try:
            rel = folder.resolve().relative_to(ROOT)
            item["folder"] = "../" + str(rel)
        except ValueError:
            item["folder"] = str(folder)
        imgs = rec.get("images") if isinstance(rec.get("images"), list) else []
        item["sequences"] = find_sequences(imgs, rec.get("metrics") if isinstance(rec.get("metrics"), dict) else None)
        in_seq = {n for sq in item["sequences"] for fs in sq["files"].values() for n in fs}
        item["pairs"] = []
        for p in find_pairs([i for i in imgs if isinstance(i, str) and i not in in_seq]):
            p["metrics"] = pair_metrics(folder, p, heat_dir, folder.name)
            item["pairs"].append(p)
        records.append(item)
    return _finite({
        "generated": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "host_git": ev.git_revision(),
        "labels": list(ev.LABELS), "owners": list(ev.OWNERS),
        "records": records,
        "historical": historical_tables(),
        "history": history_entries(),
    })


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--evidence", default=str(ev.EVIDENCE))
    ap.add_argument("--out", default=str(HERE / "data.js"))
    ap.add_argument("--heatmaps", default=str(HERE / "out" / "heatmaps"))
    a = ap.parse_args(argv)
    data = build(Path(a.evidence), Path(a.heatmaps))
    Path(a.out).write_text("// generated by Dashboard/build.py; do not edit\nwindow.EB_DASHBOARD = "
                           + json.dumps(data, indent=1, sort_keys=False) + ";\n")
    n = len(data["records"])
    bad = sum(1 for r in data["records"] if r["invalid"])
    print(f"wrote {a.out}: {n} records ({bad} invalid), "
          f"{sum(len(r.get('pairs', [])) for r in data['records'])} image pairs, "
          f"{sum(len(r.get('sequences', [])) for r in data['records'])} sequences, {len(data['history']['entries'])} history entries")
    return 0


if __name__ == "__main__":
    sys.exit(main())
