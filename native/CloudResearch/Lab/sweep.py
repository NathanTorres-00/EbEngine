"""Parameter sweep runner, Pareto front and budgeted optimizer for native/CloudResearch.

The runner drives another agent's existing binary or script over a parameter grid without
editing it, writes one evidence record per grid point (label measured: it times this machine)
and a summary record with the Pareto front of quality vs cost and the best configuration under a
cost budget.  Specs are JSON files (see Lab/sweeps/*.json); the command line and output format of
the target come from its README/usage text and are checked at run time.

  python3 native/CloudResearch/Lab/sweep.py run Lab/sweeps/lupine-pattern-spp.json [--budget 3.0]
         [--no-prune] [--dry-run] [--evidence DIR] [--force]
  python3 native/CloudResearch/Lab/sweep.py pareto <id-prefix> --quality psnr_tm:max --cost cpu_s:min
  python3 native/CloudResearch/Lab/sweep.py optimize <id-prefix> --budget 3.0 [--quality ...] [--cost ...]

Spec fields (all paths relative to the repo root):
  id_prefix   evidence id prefix, e.g. "lab-sweep-lupine"; point ids are <prefix>-<p1>-<p2>...
  title       human title; binary: executable to run (never modified)
  build       optional command that produces the binary if it is missing
  fallback    {binary, build}: lab-owned copy built from the target's unmodified source if binary is missing
  args        argument list with {param}, {workdir}, {repo} placeholders
  grid        {param: [values...]} (cartesian product)
  batch       {param: joiner}: these params are joined into one invocation (e.g. spps "2,4,8")
  parse       {"select": {key: value}, "match": {param: output_key}} over JSON lines on stdout
  context     {"select": {...}, "keep": [...]}: one line per invocation copied into every point
  quality     {"metric": name, "goal": "max"|"min"}; cost: same plus "label" note
  metrics     extra output keys to keep; pin: e.g. "taskset -c 2"; timeout_s: per invocation
  repeat      runs per invocation; the cost is the median (min/max kept), quality must repeat exactly
  cost_model  optional param name that cost grows linearly with (enables budget pruning)

Failure handling: a non-zero exit, a timeout, missing output keys, or a usage/unknown-option
message is recorded as a failed point (kept, never dropped).  A usage error stops the sweep
(the target's CLI changed) and the summary says so.  The binary's SHA-256 is recorded before and
after every invocation; a change mid-sweep is reported.
"""
from __future__ import annotations

import argparse
import datetime as _dt
import hashlib
import itertools
import json
import os
import shlex
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import evidence as ev  # noqa: E402

LAB = Path(__file__).resolve().parent
OUT = LAB / "out"
USAGE_MARKERS = ("unknown option", "usage:", "unrecognized", "invalid option", "unknown mode", "missing value")


# ---------------------------------------------------------------- helpers


def sha256(path):
    try:
        h = hashlib.sha256()
        with open(path, "rb") as f:
            for chunk in iter(lambda: f.read(1 << 20), b""):
                h.update(chunk)
        return h.hexdigest()
    except OSError:
        return None


def slug(v):
    s = str(v).replace(".", "p").replace("/", "-").replace(" ", "")
    return "".join(c for c in s if c.isalnum() or c in "-_").lower()


def point_id(prefix, params, order):
    return "-".join([prefix] + [slug(params[k]) for k in order])


def fill(arg, values):
    out = arg
    for k, v in values.items():
        out = out.replace("{" + k + "}", str(v))
    return out


def matches(rec, select):
    return all(rec.get(k) == v for k, v in (select or {}).items())


def parse_lines(text):
    out = []
    for line in text.splitlines():
        line = line.strip()
        if not line.startswith("{"):
            continue
        try:
            out.append(json.loads(line))
        except json.JSONDecodeError:
            continue
    return out


def same(a, b):
    try:
        return float(a) == float(b)
    except (TypeError, ValueError):
        return str(a) == str(b)


# ---------------------------------------------------------------- analysis


def pareto_front(points, quality, cost):
    """points: list of dicts with metrics. quality/cost: (metric, 'max'|'min'). Returns non-dominated ids."""
    qk, qg = quality
    ck, cg = cost
    ok = [p for p in points if isinstance(p["metrics"].get(qk), (int, float)) and isinstance(p["metrics"].get(ck), (int, float))]
    q = lambda p: p["metrics"][qk] if qg == "max" else -p["metrics"][qk]   # noqa: E731  higher is better
    c = lambda p: p["metrics"][ck] if cg == "min" else -p["metrics"][ck]   # noqa: E731  lower is better
    front = []
    for p in ok:
        dominated = any((c(o) <= c(p) and q(o) >= q(p)) and (c(o) < c(p) or q(o) > q(p)) for o in ok if o is not p)
        if not dominated:
            front.append(p)
    front.sort(key=c)
    return front


def best_under_budget(points, quality, cost, budget):
    qk, qg = quality
    ck, _ = cost
    ok = [p for p in points if isinstance(p["metrics"].get(qk), (int, float)) and isinstance(p["metrics"].get(ck), (int, float))
          and p["metrics"][ck] <= budget]
    if not ok:
        return None
    sign = 1 if qg == "max" else -1
    return max(ok, key=lambda p: (sign * p["metrics"][qk], -p["metrics"][ck]))


def fit_linear(xs, ys):
    """Least squares y = a + b x (b >= 0); with one point, a proportional fit through zero."""
    if not xs:
        return None
    if len(set(xs)) < 2:
        return (0.0, sum(ys) / max(1e-12, sum(xs)))
    n = len(xs)
    mx, my = sum(xs) / n, sum(ys) / n
    sxx = sum((x - mx) ** 2 for x in xs)
    b = max(0.0, sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / sxx)
    return (my - b * mx, b)


# ---------------------------------------------------------------- runner


class Sweep:
    def __init__(self, spec, spec_path=None, evidence_dir=ev.EVIDENCE, budget=None, dry_run=False, force=False, log=print, prune=True):
        self.spec, self.spec_path = spec, spec_path
        self.prune = prune
        self.evidence_dir = Path(evidence_dir)
        self.budget, self.dry_run, self.force, self.log = budget, dry_run, force, log
        self.repo = ev.REPO
        self.binary = Path(fill(spec["binary"], {"repo": self.repo}))
        if not self.binary.is_absolute():
            self.binary = self.repo / self.binary
        self.grid = spec["grid"]
        self.order = list(self.grid)
        self.batch = spec.get("batch", {})
        self.quality = (spec["quality"]["metric"], spec["quality"].get("goal", "max"))
        self.cost = (spec["cost"]["metric"], spec["cost"].get("goal", "min"))
        self.events = []      # cli changes, binary changes, pruned points
        self.points = []

    # one invocation = fixed values for the non-batched params, lists for batched ones
    def invocations(self):
        fixed = [k for k in self.order if k not in self.batch]
        for combo in itertools.product(*[self.grid[k] for k in fixed]):
            base = dict(zip(fixed, combo))
            yield base, {k: list(self.grid[k]) for k in self.batch}

    def ensure_binary(self):
        if self.binary.exists():
            return True
        fb = self.spec.get("fallback")
        if fb:
            # the target's own binary is missing: build a lab-owned copy from its unmodified source
            self.events.append({"event": "binary_missing", "path": str(self.binary), "using": fb["binary"]})
            self.binary = Path(fill(fb["binary"], {"repo": self.repo, "lab_out": OUT}))
            if not self.binary.is_absolute():
                self.binary = self.repo / self.binary
            if self.binary.exists():
                return True
            self.spec = {**self.spec, "build": fb.get("build")}
        build = self.spec.get("build")
        if not build:
            self.events.append({"event": "binary_missing", "path": str(self.binary)})
            return False
        cmd = [fill(a, {"repo": self.repo, "lab_out": OUT}) for a in build]
        self.binary.parent.mkdir(parents=True, exist_ok=True)
        r = subprocess.run(cmd, capture_output=True, text=True)
        self.events.append({"event": "built", "command": " ".join(cmd), "returncode": r.returncode, "stderr": r.stderr[-400:]})
        return r.returncode == 0 and self.binary.exists()

    def predicted_cost(self, params):
        """Linear cost model over the cost_model param from points measured so far (same other params first)."""
        key = self.spec.get("cost_model")
        if not key:
            return None
        ck = self.cost[0]
        done = [p for p in self.points if p["status"] == "ok" and isinstance(p["metrics"].get(ck), (int, float))]
        same_rest = [p for p in done if all(same(p["params"][k], params[k]) for k in self.order if k != key)]
        use = same_rest if len(same_rest) >= 1 else done
        fit = fit_linear([float(p["params"][key]) for p in use], [p["metrics"][ck] for p in use])
        if fit is None:
            return None
        return fit[0] + fit[1] * float(params[key])

    def run(self):
        hw = ev.hardware()
        rev = ev.git_revision()
        revision = (rev["sha"] or "unknown") + ("+dirty" if rev["dirty"] else "")
        if not self.dry_run and not self.ensure_binary():
            self.log(f"binary not available: {self.binary}")
            return self.summarize(hw, revision, stopped="binary missing")
        h0 = sha256(self.binary)
        stopped = None
        for base, batched in self.invocations():
            # budget pruning: drop batched values predicted to exceed the budget (needs >= 1 measurement)
            if self.prune and self.budget is not None and self.spec.get("cost_model") in batched:
                key = self.spec["cost_model"]
                keep = []
                for v in sorted(batched[key], key=float):
                    pc = self.predicted_cost({**base, key: v})
                    if pc is not None and pc > self.budget * 1.25:
                        self.events.append({"event": "pruned", "params": {**base, key: v}, "predicted_cost": round(pc, 4)})
                    else:
                        keep.append(v)
                batched = {**batched, key: keep}
                if not keep:
                    continue
            values = {**base, **{k: self.batch[k].join(str(v) for v in vs) for k, vs in batched.items()}}
            expected = [dict(zip(list(base) + list(batched), list(base.values()) + list(combo)))
                        for combo in itertools.product(*batched.values())] if batched else [dict(base)]
            ids = [point_id(self.spec["id_prefix"], {k: e[k] for k in self.order}, self.order) for e in expected]
            if not self.force and all((self.evidence_dir / i / "result.json").exists() for i in ids):
                for i, e in zip(ids, expected):
                    self.points.append(self.load_point(i, e))
                self.log(f"skip (exists): {', '.join(ids)}")
                continue
            pin = shlex.split(self.spec.get("pin", "")) if self.spec.get("pin") else []
            if self.dry_run:
                args = [fill(a, {**values, "workdir": "<workdir>", "repo": self.repo}) for a in self.spec["args"]]
                self.log("dry-run: " + " ".join(shlex.quote(c) for c in pin + [str(self.binary)] + args).replace(str(self.repo) + "/", ""))
                continue
            repeat = max(1, int(self.spec.get("repeat", 1)))
            runs = []   # (rc, out, err, wall)
            for k in range(repeat):
                workdir = Path(tempfile.mkdtemp(prefix="sweep-", dir=self.ensure_out()))
                args = [fill(a, {**values, "workdir": workdir, "repo": self.repo}) for a in self.spec["args"]]
                cmd = pin + [str(self.binary)] + args
                shown = " ".join(shlex.quote(c) for c in cmd).replace(str(self.repo) + "/", "").replace(str(workdir), "<workdir>")
                self.log(f"run {k + 1}/{repeat}: " + shown)
                t0 = time.perf_counter()
                try:
                    r = subprocess.run(cmd, capture_output=True, text=True, timeout=self.spec.get("timeout_s", 600))
                    runs.append((r.returncode, r.stdout, r.stderr, time.perf_counter() - t0))
                except subprocess.TimeoutExpired as e:
                    o = e.stdout.decode() if isinstance(e.stdout, bytes) else (e.stdout or "")
                    runs.append(("timeout", o, "timeout", time.perf_counter() - t0))
                shutil.rmtree(workdir, ignore_errors=True)
                h1 = sha256(self.binary)
                if h1 != h0:
                    self.events.append({"event": "binary_changed", "before": h0, "after": h1, "at": ids[0], "repeat": k + 1})
                    h0 = h1
                if runs[-1][0] != 0:
                    break
            rc, out, err, wall = runs[0][0], runs[0][1], runs[0][2], sorted(x[3] for x in runs)[len(runs) // 2]
            if any(x[0] != 0 for x in runs):
                rc, out, err = next((x[0], x[1], x[2]) for x in runs if x[0] != 0)
            lines = parse_lines(out)
            repeats = [parse_lines(x[1]) for x in runs]
            ctx_sel = self.spec.get("context")
            ctx = next((l for l in lines if ctx_sel and matches(l, ctx_sel.get("select"))), None)
            context = {f"context_{k}": ctx[k] for k in (ctx_sel or {}).get("keep", []) if ctx and k in ctx}
            usage = rc not in (0, "timeout") and any(m in (err or "").lower() for m in USAGE_MARKERS)
            results = [l for l in lines if matches(l, self.spec["parse"].get("select"))]
            for pid, e in zip(ids, expected):
                m = next((l for l in results if all(same(l.get(ok), e[pk]) for pk, ok in self.spec["parse"]["match"].items())), None)
                status, error = "ok", None
                if rc == "timeout":
                    status, error = "failed", "timeout"
                elif usage:
                    status, error = "cli_mismatch", (err or "").strip()[-300:]
                elif rc != 0:
                    status, error = "failed", f"exit {rc}: {(err or '').strip()[-300:]}"
                elif m is None:
                    status, error = "output_format_changed", "no output line matched " + json.dumps(self.spec["parse"]["match"])
                elif any(k not in m for k in [self.quality[0], self.cost[0]]):
                    status, error = "output_format_changed", f"missing keys in output: {sorted(set([self.quality[0], self.cost[0]]) - set(m))}"
                if m is not None and status == "ok" and len(repeats) > 1:
                    ms = [next((l for l in rl if matches(l, self.spec["parse"].get("select")) and all(same(l.get(ok), e[pk]) for pk, ok in self.spec["parse"]["match"].items())), None) for rl in repeats]
                    costs = sorted(x[self.cost[0]] for x in ms if x and isinstance(x.get(self.cost[0]), (int, float)))
                    quals = {x.get(self.quality[0]) for x in ms if x}
                    m = {**m, self.cost[0]: costs[len(costs) // 2], f"{self.cost[0]}_min": costs[0], f"{self.cost[0]}_max": costs[-1], "repeats": len(costs),
                         "quality_deterministic": "yes" if len(quals) == 1 else f"no ({len(quals)} values)"}
                point = self.write_point(pid, e, m, context, status, error, shown, hw, revision, wall, h0)
                self.points.append(point)
            if usage:
                stopped = "target CLI changed (usage error); remaining invocations skipped"
                self.events.append({"event": "cli_mismatch", "stderr": (err or "").strip()[-300:], "command": shown})
                self.log("stop: " + stopped)
                break
        return self.summarize(hw, revision, stopped=stopped)

    def ensure_out(self):
        OUT.mkdir(parents=True, exist_ok=True)
        return OUT

    def load_point(self, pid, params):
        rec = json.loads((self.evidence_dir / pid / "result.json").read_text())
        return {"id": pid, "params": params, "metrics": rec["metrics"], "status": rec["metrics"].get("status", "ok")}

    def write_point(self, pid, params, m, context, status, error, shown, hw, revision, wall, binhash):
        keep = [self.quality[0], self.cost[0], f"{self.cost[0]}_min", f"{self.cost[0]}_max", "repeats", "quality_deterministic"] + list(self.spec.get("metrics", []))
        metrics = {k: m[k] for k in keep if m and k in m and isinstance(m[k], (int, float, str))}
        metrics.update({f"param_{k}": v for k, v in params.items()})
        metrics.update(context)
        metrics["process_wall_s"] = round(wall, 3)
        metrics["status"] = status
        if error:
            metrics["error"] = error
        rec = {
            "id": pid, "title": f"{self.spec['title']}: " + ", ".join(f"{k}={v}" for k, v in params.items()),
            "owner": "lab", "date": _dt.date.today().isoformat(), "label": "measured",
            "summary": (f"{self.quality[0]} {metrics.get(self.quality[0])} at {self.cost[0]} {metrics.get(self.cost[0])} "
                        f"({', '.join(f'{k}={v}' for k, v in params.items())}) on this machine's CPU."
                        if status == "ok" else f"Point failed ({status}): {error}"),
            "hardware": {k: hw[k] for k in ev.HARDWARE_KEYS},
            "revision": revision, "command": shown, "metrics": metrics,
            "baseline": None, "images": [],
            "notes": (f"Sweep point run by Lab/sweep.py ({self.spec_path or 'inline spec'}); target binary "
                      f"{self.binary.relative_to(self.repo) if self.binary.is_relative_to(self.repo) else self.binary} "
                      f"sha256 {binhash}. Cost is measured on the cloud CPU (shared 4 cores; pinned with "
                      f"'{self.spec.get('pin', 'none')}'), not an M1 Pro GPU time. {self.spec.get('notes', '')}").strip(),
        }
        d = self.evidence_dir / pid
        d.mkdir(parents=True, exist_ok=True)
        (d / "result.json").write_text(json.dumps(rec, indent=2) + "\n")
        return {"id": pid, "params": params, "metrics": metrics, "status": status}

    def summarize(self, hw, revision, stopped=None):
        ok = [p for p in self.points if p["status"] == "ok"]
        front = pareto_front(ok, self.quality, self.cost)
        pick = best_under_budget(ok, self.quality, self.cost, self.budget) if self.budget is not None else None
        summary = {
            "points": len(self.points), "ok": len(ok), "failed": len(self.points) - len(ok),
            "quality": f"{self.quality[0]}:{self.quality[1]}", "cost": f"{self.cost[0]}:{self.cost[1]}",
            "pareto": [{"id": p["id"], **p["params"], self.quality[0]: p["metrics"][self.quality[0]], self.cost[0]: p["metrics"][self.cost[0]]} for p in front],
            "budget": self.budget,
            "best_under_budget": ({"id": pick["id"], **pick["params"], self.quality[0]: pick["metrics"][self.quality[0]],
                                   self.cost[0]: pick["metrics"][self.cost[0]]} if pick else None),
            "events": self.events, "stopped": stopped,
        }
        if self.dry_run:
            return summary
        sid = self.spec["id_prefix"] + "-summary"
        notes = ("Summary of a Lab/sweep.py run; every point is its own evidence record. "
                 + ("STOPPED: " + stopped + ". " if stopped else "")
                 + ("Binary changed during the sweep (another agent rebuilt it): points before and after are not strictly comparable. "
                    if any(e["event"] == "binary_changed" for e in self.events) else "")
                 + f"{sum(1 for e in self.events if e['event'] == 'pruned')} point(s) pruned by the budget cost model. "
                 + self.spec.get("notes", ""))
        best = summary["best_under_budget"]
        rec = {
            "id": sid, "title": f"{self.spec['title']}: Pareto front and budget pick", "owner": "lab",
            "date": _dt.date.today().isoformat(), "label": "measured",
            "summary": (f"{len(ok)}/{len(self.points)} points ok; Pareto front has {len(front)} point(s)"
                        + (f"; best under {self.cost[0]} <= {self.budget}: {best['id']}" if best else "")
                        + (f"; stopped: {stopped}" if stopped else "") + "."),
            "hardware": {k: hw[k] for k in ev.HARDWARE_KEYS}, "revision": revision,
            "command": f"python3 native/CloudResearch/Lab/sweep.py run {self.spec_path or '<spec>'}" + (f" --budget {self.budget}" if self.budget is not None else "") + ("" if self.prune else " --no-prune"),
            "metrics": summary, "baseline": None, "images": [], "notes": notes.strip(),
        }
        d = self.evidence_dir / sid
        d.mkdir(parents=True, exist_ok=True)
        (d / "result.json").write_text(json.dumps(rec, indent=2) + "\n")
        return summary


def load_points(prefix, evidence_dir=ev.EVIDENCE):
    pts = []
    for folder, rec, err in ev.load_all(Path(evidence_dir)):
        if err or not folder.name.startswith(prefix + "-") or folder.name.endswith("-summary"):
            continue
        params = {k[6:]: v for k, v in rec["metrics"].items() if k.startswith("param_")}
        pts.append({"id": folder.name, "params": params, "metrics": rec["metrics"], "status": rec["metrics"].get("status", "ok"),
                    "label": rec["label"], "hardware": rec["hardware"]})
    return pts


def parse_goal(text):
    k, _, g = text.partition(":")
    return (k, g or "max")


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("run")
    r.add_argument("spec")
    r.add_argument("--budget", type=float)
    r.add_argument("--dry-run", action="store_true")
    r.add_argument("--force", action="store_true")
    r.add_argument("--no-prune", action="store_true", help="run the whole grid even with --budget (pick only)")
    r.add_argument("--evidence", default=str(ev.EVIDENCE))
    for name in ("pareto", "optimize"):
        s = sub.add_parser(name)
        s.add_argument("prefix")
        s.add_argument("--quality", default="psnr_tm:max")
        s.add_argument("--cost", default="cpu_s:min")
        s.add_argument("--budget", type=float, required=(name == "optimize"))
        s.add_argument("--evidence", default=str(ev.EVIDENCE))
    a = ap.parse_args(argv)
    if a.cmd == "run":
        p = Path(a.spec)
        if not p.exists():
            p = ev.REPO / a.spec
        spec = json.loads(p.read_text())
        rel = str(p.resolve().relative_to(ev.REPO)) if p.resolve().is_relative_to(ev.REPO) else str(p)
        s = Sweep(spec, rel, a.evidence, a.budget, a.dry_run, a.force, prune=not a.no_prune).run()
        print(json.dumps(s, indent=2))
        return 1 if s.get("stopped") else 0
    pts = [p for p in load_points(a.prefix, a.evidence) if p["status"] == "ok"]
    labels = {(p["label"], p["hardware"].get("cpu"), p["hardware"].get("gpu")) for p in pts}
    if len(labels) > 1:
        print(f"refusing: points mix labels/hardware {sorted(map(str, labels))}", file=sys.stderr)
        return 3
    q, c = parse_goal(a.quality), parse_goal(a.cost)
    if a.cmd == "pareto":
        for p in pareto_front(pts, q, c):
            print(f"{p['id']}: {q[0]}={p['metrics'][q[0]]} {c[0]}={p['metrics'][c[0]]}")
        return 0
    best = best_under_budget(pts, q, c, a.budget)
    print(json.dumps(best and {"id": best["id"], **best["params"], q[0]: best["metrics"][q[0]], c[0]: best["metrics"][c[0]]}))
    return 0 if best else 1


if __name__ == "__main__":
    sys.exit(main())
