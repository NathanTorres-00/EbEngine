"""Mac-side helpers for the perf validation stages. REQUIRES APPLE SILICON for
everything except `plan` and `abba-plan`. Not executed by this work: the
commands mirror Phase674/Speed/trial.py and sequence.py, which ran on the M1 Pro.

Subcommands (run from anywhere; they chdir to native/Phase6731):
  gate       --ac --gpu-idle PCT --disk GIB      exit 3 if the machine is not quiet
  still      TAG APP POINTS COUNTS [K=V ...]     nine-still harness (EB_SCREEN), linear dumps on
  clip       TAG APP SHOT SPP FRAMES FIRST [K=V] film-mode clip (steady-state indirect)
  linear     REF TEST POINT                      Lab/metrics.py linear-light comparison of dumps
  peak       REF TEST POINT                      8-bit peak / squared error like Speed/sunset.json
  abba       NAME A B --kind clip|film [...]     A-B-B-A repeated pairs with gates
  abba-plan  N                                   print the A-B-B-A order for N pairs (pure)
Each writes JSON to stdout; stage scripts redirect it into $EB_STAGE_DIR.
"""
from __future__ import annotations

import hashlib
import json
import os
import shutil
import statistics as st
import subprocess as sp
import sys
import time
from pathlib import Path

CR = Path(os.environ.get("EB_CR", Path(__file__).resolve().parents[4]))
REPO = CR.parents[1]
P6731 = REPO / "native/Phase6731"
SPEED = REPO / "native/Phase674/Speed"
FRAMES = [192] * 6 + [168, 120]
CUTS = [0, 192, 384, 576, 768, 960, 1152, 1320, 1440]


def out(obj):
    print(json.dumps(obj, indent=2))


def digest(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


# ------------------------------------------------------------------ gates

def machine_state(samples=4):
    sys.path.insert(0, str(SPEED))
    from load import measure  # Phase674/Speed/load.py (ioreg AGXAccelerator)
    state = measure(samples)
    state["ac"] = "AC Power" in state["power"]
    state["clamshell"] = '"AppleClamshellState" = Yes' in sp.check_output(
        ["ioreg", "-r", "-k", "AppleClamshellState", "-d", "1"], text=True)
    state["free_gib"] = shutil.disk_usage(P6731).free / 2**30
    state["thermal"] = sp.run(["pmset", "-g", "therm"], capture_output=True, text=True).stdout
    return state


def gate(ac=True, gpu_idle=10, disk=15.0):
    s = machine_state()
    reasons = []
    if ac and not s["ac"]:
        reasons.append("not on AC power")
    if s["clamshell"]:
        reasons.append("lid closed (sleep risk)")
    if max(s["gpu"][1:] or s["gpu"]) > gpu_idle:   # first sample may include our own launch
        reasons.append(f"GPU busy {s['gpu']} > {gpu_idle}%")
    if s["free_gib"] < disk:
        reasons.append(f"free disk {s['free_gib']:.1f} GiB < {disk}")
    if "No thermal warning" not in s["thermal"] and "CPU_Speed_Limit" in s["thermal"] and "= 100" not in s["thermal"]:
        reasons.append("thermal limit active")
    s["ok"] = not reasons
    s["reasons"] = reasons
    return s


# --------------------------------------------------------------- runners

def base_env():
    spec = json.loads((P6731 / "Results/FieldC/spec.json").read_text())
    env = {k: v for k, v in os.environ.items() if not k.startswith("EB_")}
    env.update(spec["env"])
    env["EB_FLOW"] = str((P6731 / "build/flow.bin").resolve())
    return env


def parse_extra(pairs):
    extra = {}
    for p in pairs:
        k, v = p.split("=", 1)
        assert k.startswith("EB_"), k
        extra[k] = v
    return extra


def launch(tag, app, env, mode):
    assert tag.isalnum() and app.isalnum()
    folder = P6731 / "Results" / tag
    folder.mkdir()                                   # never reuse a result folder
    exe = (P6731 / "build" / (app + ".app") / "Contents/MacOS/eblab").resolve()
    record = {"tag": tag, "app": app, "eblab": digest(exe),
              "env": {k: v for k, v in env.items() if k.startswith("EB_") and k != "EB_FLOW"},
              "metal": {p.name: digest(p) for p in sorted((exe.parent.parent / "Resources").glob("*.metal"))}}
    (folder / "spec.json").write_text(json.dumps(record, indent=2))
    t = time.monotonic()
    with (folder / "render.log").open("x") as log:
        sp.run([str(exe), mode], env=env, cwd=folder, stdout=log, stderr=sp.STDOUT, check=True)
    record["wall_s"] = time.monotonic() - t
    return folder, record


def still(tag, app, points, counts, extra):
    env = base_env()
    env.update(EB_REPS="1", EB_TRACE="0", EB_POINTS=points, EB_SCREEN="1", EB_DIAGNOSTIC="1")
    if counts:
        env["EB_COUNTS"] = counts
    env.update(extra)
    folder, rec = launch(tag, app, env, "study6")
    rec["screen"] = json.loads((folder / "screen.json").read_text())
    return rec


def clip(tag, app, shot, spp, frames, first, extra):
    env = base_env()
    env.update(EB_SHOT=str(shot), EB_CLIP=str(frames), EB_SAMPLES=str(spp), EB_START=str(first))
    env.update(extra)
    folder, rec = launch(tag, app, env, "film")
    take = json.loads((folder / "take.json").read_text())
    frames_ = take["frames"][3:] if len(take["frames"]) > 6 else take["frames"]   # cost.json convention
    rec.update(frames=len(take["frames"]), gpu_ms=st.mean(f["gpu"] for f in frames_),
               wall_ms=st.mean(f["ms"] for f in frames_),
               invalid=sum(f["invalidLinear"] for f in take["frames"]))
    return rec


# ------------------------------------------------------------- comparisons

def load_linear(tag, point):
    import numpy as np
    folder = P6731 / "Results" / tag
    raw = np.fromfile(folder / f"linear-{point}.f16", dtype=np.float16).astype(np.float64)
    return raw.reshape(2160, 3840, 4)[..., :3]


def linear(ref, test, point):
    sys.path.insert(0, str(CR / "Lab"))
    import metrics  # Lab agent's shared metrics (linear-light, PSNR, SSIM, max error)
    a, b = load_linear(test, point), load_linear(ref, point)
    return metrics.compare_images(a, b, space="linear")


def peak(ref, test, point):
    from PIL import Image, ImageChops
    a = Image.open(P6731 / "Results" / ref / f"shot-{point}.png").convert("RGB")
    b = Image.open(P6731 / "Results" / test / f"shot-{point}.png").convert("RGB")
    d = ImageChops.difference(a, b)
    hist = d.histogram()
    top = max(v for _, v in d.getextrema())
    where = []
    if top > 3:
        px = d.load()
        w, h = d.size
        where = [(x, y) for y in range(h) for x in range(w) if max(px[x, y]) == top][:8]
    return {"peak": top, "squared": sum((i % 256) ** 2 * v for i, v in enumerate(hist)), "peak_pixels": where}


# ------------------------------------------------------------------ A-B-B-A

def abba_order(pairs):
    """A B B A repeated; for 2 pairs: A B B A A B B A (balanced for drift)."""
    order = []
    for i in range(pairs):
        order += ["A", "B", "B", "A"] if i % 2 == 0 else ["B", "A", "A", "B"]
    return order


def abba(name, a, b, kind, pairs, gpu_idle, settle_s, run_args, run_args_b=None):
    """Alternate A and B, gate before each run, compute paired differences.

    run_args_b, if given, replaces run_args for arm B (e.g. B at 40 spp vs A at 44)."""
    rows = []
    for k, which in enumerate(abba_order(pairs)):
        waited = 0
        while True:
            g = gate(ac=True, gpu_idle=gpu_idle, disk=16 if kind == "film" else 4)
            if g["ok"] or waited > 900:
                break
            time.sleep(30)
            waited += 30
        if not g["ok"]:
            rows.append({"run": k, "which": which, "skipped": g["reasons"]})
            continue
        time.sleep(settle_s)
        app = a if which == "A" else b
        tag = f"{name}{which}{k}"
        if kind == "clip":
            rec = clip(tag, app, *(run_args_b if (which == "B" and run_args_b) else run_args), {})
            value = rec["gpu_ms"]
        else:
            sp.run(["caffeinate", "-i", sys.executable, "-Bu", str(SPEED / "deliver.py"), "filmStay" + tag, app],
                   cwd=P6731, check=True)
            dest = P6731 / "Results" / ("filmStay" + tag)
            rec = json.loads((dest / "checked.json").read_text())
            value = rec["seconds"]
        row = {"run": k, "which": which, "tag": tag, "value": value, "gate": {x: g[x] for x in ("gpu", "ac", "free_gib")}}
        if kind == "film":   # strict reference gate (strict.py): is this run the frozen A4 configuration?
            import strict
            runs = sorted(dest.glob("**/run.json"))
            settings = dest / "settings.json"
            row["strict"] = strict.check(json.loads(runs[-1].read_text()), json.loads(strict.DEFAULT_SPEC.read_text()),
                                         json.loads(settings.read_text()) if settings.is_file() else None) if runs else \
                {"comparable": False, "label": "not-comparable", "reasons": ["no run.json"]}
        rows.append(row)
    A = [r["value"] for r in rows if r.get("which") == "A" and "value" in r]
    B = [r["value"] for r in rows if r.get("which") == "B" and "value" in r]
    res = {"name": name, "kind": kind, "order": abba_order(pairs), "rows": rows, "A": A, "B": B}
    if len(A) >= 2 and len(B) >= 2:
        res["A_median"], res["B_median"] = st.median(A), st.median(B)
        res["B_vs_A_pct"] = 100 * (res["B_median"] - res["A_median"]) / res["A_median"]
        res["A_spread_pct"] = 100 * (max(A) - min(A)) / min(A)
        res["B_spread_pct"] = 100 * (max(B) - min(B)) / min(B)
        # A claim needs the effect to exceed both within-arm spreads.
        res["resolved"] = abs(res["B_vs_A_pct"]) > max(res["A_spread_pct"], res["B_spread_pct"])
    if kind == "film":
        res["A_strict_a4"] = all(r.get("strict", {}).get("comparable") for r in rows if r.get("which") == "A" and "value" in r)
        res["note_strict"] = "A rows labelled comparable-strict-a4 only if every source hash and setting equals stages/perf/strict/a4-reference.json"
    return res


def main(argv):
    if not argv:
        print(__doc__)
        return 2
    cmd, args = argv[0], argv[1:]
    if cmd == "abba-plan":
        out({"order": abba_order(int(args[0]))})
    elif cmd == "gate":
        g = gate(ac="--ac" in args, gpu_idle=int(args[args.index("--gpu-idle") + 1]) if "--gpu-idle" in args else 10,
                 disk=float(args[args.index("--disk") + 1]) if "--disk" in args else 15.0)
        out(g)
        return 0 if g["ok"] else 3
    elif cmd == "still":
        out(still(args[0], args[1], args[2], args[3], parse_extra(args[4:])))
    elif cmd == "clip":
        out(clip(args[0], args[1], int(args[2]), int(args[3]), int(args[4]), int(args[5]), parse_extra(args[6:])))
    elif cmd == "linear":
        out(linear(args[0], args[1], int(args[2])))
    elif cmd == "peak":
        out(peak(args[0], args[1], int(args[2])))
    elif cmd == "abba":
        kind = args[args.index("--kind") + 1]
        pairs = int(args[args.index("--pairs") + 1]) if "--pairs" in args else 2
        run_args = [int(x) for x in args[args.index("--clip") + 1].split(",")] if "--clip" in args else []
        run_args_b = [int(x) for x in args[args.index("--clip-b") + 1].split(",")] if "--clip-b" in args else None
        out(abba(args[0], args[1], args[2], kind, pairs, 10, 60, run_args, run_args_b))
    else:
        print(__doc__)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
