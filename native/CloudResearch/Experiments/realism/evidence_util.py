"""Small helper the realism studies use to write Evidence/<id>/result.json."""
import json, os, platform, subprocess

REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", ".."))
EVIDENCE = os.path.join(REPO, "native", "CloudResearch", "Evidence")


def revision():
    try:
        return subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=REPO, capture_output=True,
                              text=True, check=True).stdout.strip()
    except Exception:
        return "unknown"


def hardware():
    cpu = platform.processor() or platform.machine()
    try:
        for line in open("/proc/cpuinfo"):
            if line.startswith("model name"):
                cpu = line.split(":", 1)[1].strip()
                break
    except OSError:
        pass
    return {"cpu": cpu, "cores": os.cpu_count(), "os": platform.system(), "gpu": None}


def write(eid, title, label, summary, command, metrics, images=(), baseline=None, notes="", date="2026-12-30"):
    d = os.path.join(EVIDENCE, eid)
    os.makedirs(d, exist_ok=True)
    rel = [os.path.relpath(os.path.join(REPO, i) if not os.path.isabs(i) else i, d) for i in images]
    doc = {"id": eid, "title": title, "owner": "realism", "date": date, "label": label, "summary": summary,
           "hardware": hardware(), "revision": revision(), "command": command, "metrics": metrics,
           "baseline": baseline, "images": rel, "notes": notes}
    with open(os.path.join(d, "result.json"), "w") as f:
        json.dump(doc, f, indent=1, sort_keys=False, default=float)
        f.write("\n")
    return os.path.join(d, "result.json")
