"""Write historical Evidence records (label: historical) from native/Phase674/Speed/measurements.json.

Every number is quoted from the M1 Pro measurements committed in this repository; nothing is
re-measured. Deterministic: re-running produces identical files.  Existing files are only
rewritten when their content would change (use --check to verify without writing).

  python3 native/CloudResearch/Lab/seed_historical.py [--check]
"""
import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
REPO = ROOT.parent.parent
SRC = REPO / "native/Phase674/Speed/measurements.json"
EVIDENCE = ROOT / "Evidence"
MAC = {"cpu": "Apple M1 Pro", "cores": None, "os": "macOS", "gpu": "Apple M1 Pro (integrated)"}
SHOTS = ["shot0", "shot1", "shot2", "shot3-lupine", "shot4", "shot5", "shot6", "shot7"]
STILLS = ["Valley", "Canopy", "Forest", "Lupine", "River", "Falls", "Flight", "Sunset", "Trout"]
PILOTS = ["StayPilotA", "StayPilotC", "ControlPilot1", "TilePilot1"]   # order used by report.py
COMMAND = "python3 native/CloudResearch/Lab/seed_historical.py"


def source_revision():
    try:
        return subprocess.check_output(["git", "-C", str(REPO), "log", "-1", "--format=%H", "--", str(SRC)],
                                       text=True).strip() or "unknown"
    except (OSError, subprocess.CalledProcessError):
        return "unknown"


def records():
    d = json.loads(SRC.read_text())
    rev = source_revision()
    out = []
    base = {"owner": "lab", "date": "2026-12-27", "label": "historical", "hardware": MAC, "revision": rev,
            "command": COMMAND, "images": []}
    for name in ("filmStayA4", "filmStayA3", "filmStayA1"):
        m, dec = d[name]["measured"], d[name]["decoded"]
        rid = "lab-hist-" + name.lower()
        out.append(dict(base, id=rid, title=f"{name}: 60 s 4K film export on M1 Pro (historical)",
            summary=f"Cold 3840x2160 24 fps export of 1,440 frames took {m['seconds']:.2f} s; film-convention "
                    f"PSNR {dec['psnr']:.2f} dB and mean SSIM {dec['ssim']:.6f} against the original Study C film.",
            metrics={
                "wall_s": round(m["seconds"], 4),
                "budget_margin_s": round(m["margin"], 4),
                "frames": m["frames"],
                "render_ms_mean": round(m["mean"]["render"], 3),
                "gpu_ms_mean": round(m["mean"]["gpu"], 3),
                "setup_s": round(m["setup"], 3),
                "finish_s": round(m["finish"], 3),
                "rss_bytes": m["rss"],
                "metal_bytes": m["metal"],
                "film_psnr_db": round(dec["psnr"], 4),
                "film_ssim_mean": round(dec["ssim"], 6),
                "film_ssim_min": dec["minimum"],
                "film_ssim_min_frame": dec["frame"],
                "shot_seconds": {SHOTS[i]: round(s["seconds"], 3) for i, s in enumerate(m["shots"])},
                "shot_spp": {SHOTS[i]: s["spp"] for i, s in enumerate(m["shots"])},
            },
            baseline=None if name == "filmStayA4" else "lab-hist-filmstaya4",
            notes="Quoted from native/Phase674/Speed/measurements.json (M1 Pro). One run each: the same StayCA "
                  "build measured 833.85, 925.92 and 978.62 s (17% spread) under different GPU load and battery "
                  "state, so differences between these runs are not attributable to code. film_* metrics use the "
                  "ffmpeg convention (SSIM 'All' on 8-bit YUV420 H.264, PSNR from mean MSE) and include encoder "
                  "differences; do not compare them with linear-light metrics. Worst frame is zero based."))
    for tag, why in (("SwiftCA", "skip zero contributions, share direct lighting"),
                     ("SwiftCB", "tighter camera culling (set aside)"),
                     ("SwiftCC", "beauty-only shader branches (slower pilot, excluded)"),
                     ("TileTest1", "tile-shaded foliage (22-level peak, excluded)")):
        r = d[tag]
        rows = r["rows"]
        out.append(dict(base, id="lab-hist-stills-" + tag.lower(), title=f"{tag}: nine instrumented 4K stills (historical)",
            summary=f"{tag} ({why}): nine instrumented stills totalled {r['after']:.3f} s against a single "
                    f"{r['before']:.3f} s 'before' run; peak difference {r['peak']} of 255 levels.",
            metrics={
                "stills_total_s": round(r["after"], 5),
                "before_total_s": round(r["before"], 5),
                "peak_levels": r["peak"],
                "psnr_db_min": min(x["psnr"] for x in rows),
                "changed_pixels_max": max(x["changed"] for x in rows),
                "per_view_ms": {STILLS[x["point"]]: x["after"] for x in rows},
                "per_view_peak": {STILLS[x["point"]]: x["peak"] for x in rows},
            },
            baseline=None,
            notes="Quoted from measurements.json. The 'before' total is one stale 12.777 s run shared by all four "
                  "variants and individual pass timing forces extra synchronization: the ratio is not a speedup. "
                  "Peak and PSNR are on 8-bit PNG pairs at 3840x2160 (display space)."))
    pil = d["pilots"]
    out.append(dict(base, id="lab-hist-pilots", title="Persistent-render pilots, 48 central frames (historical)",
        summary="Four 48-frame pilots (six central frames per shot) and the full-film times they were extrapolated to.",
        metrics={
            **{f"{PILOTS[i]}_elapsed_s": round(p["elapsed"], 3) for i, p in enumerate(pil)},
            **{f"{PILOTS[i]}_extrapolated_film_s": round(p["projected"], 2) for i, p in enumerate(pil)},
        },
        baseline=None,
        notes="Quoted from measurements.json. The *_extrapolated_film_s values were projections made at the time "
              "(last five frames extended to each shot length plus ~9 s setup), not film measurements; they are "
              "recorded here as historical numbers. GPU load differed between pilots."))
    return out


def main(argv):
    check = "--check" in argv
    changed = []
    for rec in records():
        path = EVIDENCE / rec["id"] / "result.json"
        text = json.dumps(rec, indent=2) + "\n"
        if not path.exists() or path.read_text() != text:
            changed.append(rec["id"])
            if not check:
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text(text)
    print(("would change: " if check else "wrote: ") + (", ".join(changed) or "nothing"))
    return 1 if (check and changed) else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
