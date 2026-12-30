"""Strict reference mode: the frozen A4 configuration as a machine-readable spec,
and a gate that refuses to call a run comparable with A4 when any setting or
source hash differs.

  python3 strict.py spec [--out PATH] [--settings-from SPEC_JSON]
      Build the spec from committed records: Phase674/Speed/measurements.json
      (filmStayA4: sources, flow key/sha, stream, frames), Phase6731/Tools/budgets.json
      (per-shot spp) and the frozen environment. A4's own record carries no
      environment; deliver.py asserts it equals Results/FieldC/spec.json (Mac only),
      the spec Study C's master used, so the committed default is Study C's
      recorded settings (Phase674/Evidence/filmC.json) marked unverified. On the
      Mac, --settings-from native/Phase6731/Results/FieldC/spec.json replaces them
      with the real file and marks them verified.
  python3 strict.py check RUN_JSON [--spec PATH] [--settings SETTINGS_JSON]
      RUN_JSON is a job.py run.json / delivery record (keys: sources, flow, settings
      or env, optionally shots with spp) or a measurements.json-style record.
      Prints {"comparable": bool, "label": ..., "reasons": [...]}; exit 0 when
      comparable, 3 when not (a threshold result, not a crash).
  python3 strict.py selftest
      A4's own record must pass; Study C's and a mutated copy must fail.
"""
from __future__ import annotations

import argparse
import copy
import hashlib
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
CR = HERE.parents[3]
REPO = CR.parents[1]
DEFAULT_SPEC = HERE.parent / "strict" / "a4-reference.json"
FRAMES = [192] * 6 + [168, 120]
# EB_ variables that name paths or run bookkeeping, never rendering behaviour.
IGNORED_ENV = {"EB_FLOW", "EB_SHOT", "EB_SHIFT", "EB_SAMPLES", "EB_START", "EB_REPS", "EB_TRACE", "EB_POINTS"}


def load(p):
    return json.loads(Path(p).read_text())


def build_spec(settings_from=None):
    a4 = load(REPO / "native/Phase674/Speed/measurements.json")["filmStayA4"]["measured"]
    budgets = load(REPO / "native/Phase6731/Tools/budgets.json")["15"]
    if settings_from:
        env = load(settings_from)["env"]
        env = {k: v for k, v in env.items() if k.startswith("EB_") and k not in IGNORED_ENV}
        settings = {"env": env, "status": "verified", "source": str(settings_from),
                    "source_sha256": hashlib.sha256(Path(settings_from).read_bytes()).hexdigest()}
    else:
        env = load(REPO / "native/Phase674/Evidence/filmC.json")["settings"]
        settings = {"env": {k: v for k, v in env.items() if k not in IGNORED_ENV}, "status": "unverified",
                    "source": "native/Phase674/Evidence/filmC.json settings (Study C master, same FieldC spec that "
                              "Phase674/Speed/deliver.py asserts for A4); confirm with --settings-from on the Mac"}
    return {
        "schema": "strict-reference/1",
        "name": "A4 (filmStayA4, 833.854 s, historical)",
        "label": "historical",
        "film": {"sha256": a4["sha"], "frames": a4["frames"], "bytes": a4["bytes"],
                 "stream": {k: a4["stream"][k] for k in ("width", "height", "pix_fmt", "color_space", "color_transfer",
                                                          "color_primaries", "r_frame_rate", "nb_frames")}},
        "budgets_spp": budgets,
        "frames_per_shot": FRAMES,
        "settings": settings,
        "sources": dict(sorted(a4["sources"].items())),
        "flow": {"key": a4["flow"]["key"], "sha256": a4["flow"]["sha"],
                 "note": "flow.bin is platform-specific (Evidence/perf-water-solver-001: the Linux build of the same "
                         "water.cpp gives a different hash), so only a Mac-made flow can match"},
        "encoder": {"codec": "h264_videotoolbox", "bitrate": "130M", "note": "from the Study C delivery tooling; not in the A4 record"},
        "rules": [
            "every key in sources must be present in the run with the same SHA-256, and the run may not add rendering sources",
            "settings.env must equal the run's EB_ environment (path and bookkeeping variables ignored)",
            "per-shot spp must equal budgets_spp",
            "flow key and sha256 must equal",
            "a run that fails any rule is labelled not-comparable; its timing may still be reported, never ranked against A4",
        ],
    }


def run_env(run, settings=None):
    if settings is not None:
        env = settings.get("env", settings)
    else:
        env = run.get("settings") or run.get("env") or {}
        if isinstance(env, dict) and "env" in env:
            env = env["env"]
    return {k: str(v) for k, v in env.items() if k.startswith("EB_") and k not in IGNORED_ENV}


def run_budgets(run, env):
    if "EB_COUNTS" in env:
        return [int(x) for x in env["EB_COUNTS"].split(",")]
    shots = run.get("shots") or []
    if shots and all("spp" in s for s in shots):
        return [int(s["spp"]) for s in shots]
    return None


def check(run, spec, settings=None):
    reasons = []
    src = run.get("sources") or {}
    for k, h in spec["sources"].items():
        if k not in src:
            reasons.append(f"source {k} missing from run")
        elif src[k] != h:
            reasons.append(f"source {k} hash {src[k][:12]} != {h[:12]}")
    for k in sorted(set(src) - set(spec["sources"])):
        reasons.append(f"run adds source {k}")
    env = run_env(run, settings)
    want = {k: str(v) for k, v in spec["settings"]["env"].items() if k != "EB_COUNTS"}
    have = {k: v for k, v in env.items() if k != "EB_COUNTS"}
    if not have:
        reasons.append("run records no EB_ settings")
    else:
        for k in sorted(set(want) | set(have)):
            if want.get(k) != have.get(k):
                reasons.append(f"setting {k}={have.get(k)} != {want.get(k)}")
    b = run_budgets(run, env)
    if b is None:
        reasons.append("run records no per-shot spp")
    elif b != spec["budgets_spp"]:
        reasons.append(f"per-shot spp {b} != {spec['budgets_spp']}")
    fl = run.get("flow") or {}
    if fl.get("key") != spec["flow"]["key"]:
        reasons.append("flow key differs")
    if fl.get("sha") != spec["flow"]["sha256"]:
        reasons.append("flow sha256 differs")
    if spec["settings"]["status"] != "verified":
        warn = ["spec settings unverified (A4 record has no environment); rebuild the spec with --settings-from on the Mac"]
    else:
        warn = []
    ok = not reasons
    return {"comparable": ok, "label": "comparable-strict-a4" if ok else "not-comparable",
            "reasons": reasons, "warnings": warn, "checked": {"sources": len(spec["sources"]), "settings": len(want)}}


def a4_as_run():
    """A4's measurements.json record with the spec's environment attached (it records none)."""
    a4 = copy.deepcopy(load(REPO / "native/Phase674/Speed/measurements.json")["filmStayA4"]["measured"])
    spec = build_spec()
    a4["settings"] = dict(spec["settings"]["env"], EB_COUNTS=",".join(map(str, spec["budgets_spp"])))
    return a4, spec


def selftest():
    a4, spec = a4_as_run()
    r = check(a4, spec)
    assert r["comparable"], r
    c = load(REPO / "native/Phase674/Evidence/filmC.json")
    c["settings"] = dict(c["settings"], EB_COUNTS=",".join(map(str, spec["budgets_spp"])))
    rc = check(c, spec)
    assert not rc["comparable"] and any("eblab" in x for x in rc["reasons"]), rc
    m = copy.deepcopy(a4)
    m["sources"]["River.metal"] = "0" * 64
    assert not check(m, spec)["comparable"]
    m = copy.deepcopy(a4)
    m["settings"]["EB_OPT"] = "6"
    assert any("EB_OPT" in x for x in check(m, spec)["reasons"])
    m = copy.deepcopy(a4)
    m["settings"]["EB_COUNTS"] = "8,8,10,32,10,10,12,9"
    assert any("spp" in x for x in check(m, spec)["reasons"])
    m = copy.deepcopy(a4)
    m["settings"]["EB_PATTERN"] = "halton"
    assert any("EB_PATTERN" in x for x in check(m, spec)["reasons"])
    m = copy.deepcopy(a4)
    m["sources"]["extra.metal"] = "1" * 64
    assert any("adds source" in x for x in check(m, spec)["reasons"])
    return {"a4": r, "studyC": {"comparable": rc["comparable"], "n_reasons": len(rc["reasons"]), "first": rc["reasons"][:4]}}


def main(argv=None):
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("spec"); s.add_argument("--out", default=str(DEFAULT_SPEC)); s.add_argument("--settings-from")
    c = sub.add_parser("check"); c.add_argument("run"); c.add_argument("--spec", default=str(DEFAULT_SPEC)); c.add_argument("--settings")
    sub.add_parser("selftest")
    a = ap.parse_args(argv)
    if a.cmd == "spec":
        spec = build_spec(a.settings_from)
        Path(a.out).parent.mkdir(parents=True, exist_ok=True)
        Path(a.out).write_text(json.dumps(spec, indent=1) + "\n")
        print(a.out)
        return 0
    if a.cmd == "selftest":
        print(json.dumps(selftest(), indent=1))
        return 0
    spec = load(a.spec)
    res = check(load(a.run), spec, load(a.settings) if a.settings else None)
    print(json.dumps(res, indent=1))
    return 0 if res["comparable"] else 3


if __name__ == "__main__":
    sys.exit(main())
