#!/usr/bin/env python3
"""Score the v2 lupine study (run_v2.sh outputs) with Lab/metrics.py and write evidence.

Display space for SSIM, PSNR and flicker: d(x) = (x / (1 + x))^(1/2.2) on linear
radiance (the v1 ssim.json convention); linear RMSE and tonemapped max/p99.9 come
from the fixture's own JSON lines. Writes:
  Evidence/perf-sampling-lupine-002  stills, lupine lens, 3 scene seeds
  Evidence/perf-sampling-forest-001  stills, Forest lens (9 mm, focus 11 m), 3 seeds
  Evidence/perf-sampling-lupine-seq-001  24-frame moving camera: per-frame scores,
                                         worst frame, flicker vs converged references
Usage: python3 analyze_v2.py [--v2 Sampling/out/v2] [--evidence-root Evidence] [--quick]
"""
from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
CR = HERE.parent
sys.path.insert(0, str(CR / "Lab"))
import metrics as M  # noqa: E402

REV = "b4ec3b0a0baf703a337f4abc828e38904f281e2d"
HW = {"cpu": "Intel(R) Xeon(R) Processor @ 2.60GHz (cloud, shared)", "cores": 4, "os": "Linux x86_64", "gpu": None}
PATTERN_DOC = {
    "engine": "engine jitter + engine lens (current Renderer.swift:586-601)",
    "prog": "Halton(2,3) jitter + progressive lens radius (vdC base 5) and angle (base 7) + radical-inverse helper; variants.py EB_PATTERN=halton (multi-line)",
    "engine-r2": "R2 jitter + engine lens; variants.py EB_PATTERN=r2 (one expression)",
    "engine-perm": "permuted stratified jitter + engine lens",
    "engine-halton": "Halton(2,3) jitter + engine lens (jitter change only)",
    "prog-r2": "R2 jitter + progressive lens (lens change only)",
}


def display(x):
    x = np.clip(x, 0, None)
    return (x / (1 + x)) ** (1 / 2.2)


def lum(x):
    return M.luma(display(x))


def score(img, ref):
    a, b = display(img), display(ref)
    return {"ssim": M.ssim(M.luma(a), M.luma(b))["luma"], "psnr_disp": M.psnr(M.luma(a), M.luma(b))}


def rows(path):
    return [json.loads(l) for l in Path(path).read_text().splitlines() if l.strip()]


# ------------------------------------------------------------------ stills

def stills(v2: Path, config: str):
    out = {}
    for d in sorted(v2.glob(f"still-{config}-*")):
        f = d / "results.jsonl"
        if not f.is_file():
            continue
        rs = rows(f)
        for extra in sorted(d.glob("results-extra*.jsonl")):   # --reuse-ref runs: more spp points, same reference
            rs += rows(extra)
        ref_row = next(r for r in rs if r["kind"] == "reference")
        seed = ref_row["seed"]
        ref = M.read_pfm(d / "reference.pfm")
        half = score(M.read_pfm(d / "reference-halfA.pfm"), M.read_pfm(d / "reference-halfB.pfm"))
        per = {}
        for r in rs:
            if r["kind"] != "result":
                continue
            s = score(M.read_pfm(d / f"{r['pattern']}-{r['spp']}.pfm"), ref)
            per[(r["pattern"], r["spp"])] = {k: r[k] for k in ("rmse", "psnr_tm", "max_tm", "p999_tm")} | s
        out[seed] = {"reference": ref_row | {"halves_ssim": half["ssim"]}, "results": per}
    return out


METRICS = (("rmse", -1), ("psnr_tm", 1), ("max_tm", -1), ("p999_tm", -1), ("ssim", 1))


def beats(a, b):
    """a at least as good as b on every metric (sign: +1 higher is better)."""
    return all((a[m] - b[m]) * s >= 0 for m, s in METRICS)


def summarize(data, base_pattern, base_spp):
    seeds = sorted(data)
    keys = sorted({k for s in seeds for k in data[s]["results"]})
    table = {}
    for p, n in keys:
        vals = [data[s]["results"][(p, n)] for s in seeds if (p, n) in data[s]["results"]]
        table[f"{p}:{n}"] = {m: {"mean": float(np.mean([v[m] for v in vals])), "worst": float(min(v[m] for v in vals) if s_ > 0 else max(v[m] for v in vals))}
                             for m, s_ in METRICS}
        table[f"{p}:{n}"]["beats_base_every_seed"] = all(
            beats(data[s]["results"][(p, n)], data[s]["results"][(base_pattern, base_spp)]) for s in seeds
            if (p, n) in data[s]["results"] and (base_pattern, base_spp) in data[s]["results"])
        table[f"{p}:{n}"]["metric_wins_vs_base"] = {
            m: sum((data[s]["results"][(p, n)][m] - data[s]["results"][(base_pattern, base_spp)][m]) * sg >= 0 for s in seeds)
            for m, sg in METRICS}
    patterns = sorted({p for p, _ in keys})
    smallest = {}
    for p in patterns:
        ok = [n for (q, n) in keys if q == p and table[f"{p}:{n}"]["beats_base_every_seed"]]
        smallest[p] = min(ok) if ok else None
    return table, smallest, seeds


def still_evidence(data, config, root: Path, quick=False):
    base_spp = 44 if config == "lupine" else 10
    have = sorted({n for s in data for (p, n) in data[s]["results"] if p == "engine"})
    if base_spp not in have:          # tiny test runs only
        base_spp = have[-1]
    table, smallest, seeds = summarize(data, "engine", base_spp)
    eid = "perf-sampling-lupine-002" if config == "lupine" else "perf-sampling-forest-001"
    ref_spp = data[seeds[0]]["reference"]["spp"]
    b = table[f"engine:{base_spp}"]
    def line(p, n):
        k = f"{p}:{n}"
        if k not in table:
            return f"{p}-{n}: n/a"
        t = table[k]
        return (f"{p}-{n} PSNR_tm {t['psnr_tm']['mean']:.2f} dB, SSIM {t['ssim']['mean']:.4f}, max {t['max_tm']['mean']:.3f}, "
                f"RMSE {t['rmse']['mean']:.4f}; beats engine-{base_spp} on every metric in every seed: {t['beats_base_every_seed']}")
    if config == "lupine":
        summary = (f"Three scene seeds, 512x288 native-4K crop, {ref_spp}-spp references. Engine-44 (mean): PSNR_tm {b['psnr_tm']['mean']:.2f} dB, "
                   f"SSIM {b['ssim']['mean']:.4f}, max {b['max_tm']['mean']:.3f}. " + "; ".join(line(p, 32 if 32 in have else have[-1]) for p in ("prog", "engine-r2", "engine-halton", "prog-r2"))
                   + ". Smallest spp that beats engine-44 on all five metrics in all seeds: "
                   + ", ".join(f"{p} {smallest[p]}" for p in sorted(smallest)) + ".")
    else:
        summary = (f"Forest lens (aperture 9 mm, focus 11 m, lens 2.18) on the fixture field without its near layer, three seeds, {ref_spp}-spp references. "
                   f"Engine-10 (mean): PSNR_tm {b['psnr_tm']['mean']:.2f} dB, SSIM {b['ssim']['mean']:.4f}. "
                   + "; ".join(line(p, base_spp) for p in ("prog", "engine-r2", "engine-halton", "prog-r2"))
                   + ". Smallest spp that beats engine-10 on all five metrics in all seeds: "
                   + ", ".join(f"{p} {smallest[p]}" for p in sorted(smallest)) + ".")
    model_input = None
    if config == "lupine":
        sp = smallest.get("prog")
        model_input = {"pattern": "prog", "pattern_equal_error_spp": {"low": 44, "conservative": sp or 44, "mid": sp or 44, "optimistic": sp or 44},
                       "note": "only spp measured to beat engine-44 on all five metrics in all seeds; low = 44 means no saving if the 4K check fails",
                       "adaptive": {"equal_error_effective_spp": 17.6, "passes": 64, "source": "perf-sampling-lupine-001 (v1, one seed)"}}
    rec = {
        "id": eid, "owner": "perf", "date": "2026-12-30", "label": "measured",
        "title": ("Lupine sample patterns v2: SSIM for every variant, three scene seeds, isolated jitter/lens variants (CPU fixture)" if config == "lupine"
                  else "Forest lens (9 mm, focus 11 m, 10 spp) sample patterns on the fixture field, three seeds (CPU fixture)"),
        "summary": summary, "hardware": HW, "revision": REV,
        "command": "bash native/CloudResearch/Sampling/run_v2.sh && python3 native/CloudResearch/Sampling/analyze_v2.py",
        "metrics": {"seeds": seeds, "reference_spp": ref_spp,
                    "reference_halves": {str(s): {"psnr_tm": data[s]["reference"]["halves_psnr_tm"], "ssim": data[s]["reference"]["halves_ssim"]} for s in seeds},
                    "table_mean_and_worst_over_seeds": table, "smallest_spp_beating_engine_base_all_metrics_all_seeds": smallest,
                    "base": f"engine:{base_spp}"},
        "baseline": "perf-sampling-lupine-001", "images": [],
        "notes": ("Patterns: " + "; ".join(f"{k} = {v}" for k, v in PATTERN_DOC.items())
                  + ". Metrics: rmse linear; psnr_tm, max_tm, p999_tm on x/(1+x) (fixture C++); ssim on Rec.709 luma of (x/(1+x))^(1/2.2) via Lab/metrics.py. "
                  "'worst' is the worst seed. Scene seeds change the procedural field (stems, petals, dew, grass), not the camera. "
                  "One frame per seed, one crop; the fixture shades deterministically (no AO rotation, textures or 1/12-res indirect). "
                  + ("The forest configuration reuses the lupine field (not the forest scene) and removes the near lupine layer; it tests the "
                     "pattern under the Forest lens, nothing about forest content." if config == "forest" else "")),
    }
    if model_input:
        rec["model_input"] = model_input
    if quick:
        rec["notes"] += " QUICK RUN: not evidence."
    d = root / eid
    d.mkdir(parents=True, exist_ok=True)
    (d / "result.json").write_text(json.dumps(rec, indent=1))
    return rec


# ---------------------------------------------------------------- sequence

def sequence(v2: Path):
    d = v2 / "sequence"
    rs = []
    for f in sorted(d.glob("results-*.jsonl")):
        rs += [r for r in rows(f) if r.get("kind") in ("frame", "result")]
    frames = sorted({r["shot_frame"] for r in rs if r["kind"] == "frame"})
    variants = sorted({(r["pattern"], r["spp"], r["rot"]) for r in rs if r["kind"] == "result"})
    tag = lambda k: f"{k:03d}"
    refs = [M.read_pfm(d / f"ref-{tag(k)}.pfm") for k in frames]
    ha = [M.read_pfm(d / f"refA-{tag(k)}.pfm") for k in frames]
    hb = [M.read_pfm(d / f"refB-{tag(k)}.pfm") for k in frames]
    disp_ref = [lum(x) for x in refs]
    floor = M.temporal_flicker([lum(x) for x in ha], [lum(x) for x in hb])
    out = {"frames": frames, "reference_spp": next(r["ref_spp"] for r in rs if r["kind"] == "frame"),
           "reference_halves_flicker_floor": {"mean": floor["mean"], "max": floor["max"]}, "variants": {}}
    for p, n, rot in variants:
        name = f"{p}-{n}{'rot' if rot else ''}"
        imgs = [M.read_pfm(d / f"{name}-{tag(k)}.pfm") for k in frames]
        dl = [lum(x) for x in imgs]
        ss = [M.ssim(a, b)["luma"] for a, b in zip(dl, disp_ref)]
        ps = [M.psnr(a, b) for a, b in zip(dl, disp_ref)]
        fl = M.temporal_flicker(dl, disp_ref)
        js = {r["frame"]: r for r in rs if r["kind"] == "result" and r["pattern"] == p and r["spp"] == n and r["rot"] == rot}
        out["variants"][name] = {
            "pattern": p, "spp": n, "rotating": bool(rot),
            "ssim_mean": float(np.mean(ss)), "worst_ssim": M.worst_frame(ss), "psnr_disp_mean": float(np.mean(ps)),
            "worst_psnr_disp": M.worst_frame(ps), "flicker_excess_mean": fl["mean"], "flicker_excess_max": fl["max"],
            "flicker_worst_step": fl["worst_step"],
            "psnr_tm_mean": float(np.mean([j["psnr_tm"] for j in js.values()])),
            "max_tm_worst": float(max(j["max_tm"] for j in js.values())),
            "rmse_mean": float(np.mean([j["rmse"] for j in js.values()])),
            "ssim_per_frame": ss, "flicker_per_step": fl["per_step"]}
    return out


def sequence_evidence(seq, root: Path, quick=False):
    v = seq["variants"]
    def s(k):
        if k not in v:
            return f"{k}: n/a"
        x = v[k]
        return (f"{k} SSIM {x['ssim_mean']:.4f} (worst {x['worst_ssim']['value']:.4f} @ {x['worst_ssim']['frame']}), "
                f"flicker {x['flicker_excess_mean']:.5f} (max {x['flicker_excess_max']:.5f})")
    rec = {
        "id": "perf-sampling-lupine-seq-001", "owner": "perf", "date": "2026-12-30", "label": "measured",
        "title": "Lupine moving-camera sequence (%d frames): per-frame quality, worst frame and temporal flicker against converged per-frame references (CPU fixture)" % len(seq["frames"]),
        "summary": ("Camera motion and focus pull of lupine shot frames %d-%d (Expedition.swift shot 3) on the fixture field, %d-spp per-frame references. "
                    % (seq["frames"][0], seq["frames"][-1], seq["reference_spp"])) + "; ".join(s(k) for k in ("engine-44", "engine-40", "engine-32", "prog-32", "prog-40", "engine-r2-32", "prog-44"))
                   + ". Reference-halves flicker floor %.5f." % seq["reference_halves_flicker_floor"]["mean"],
        "hardware": HW, "revision": REV,
        "command": "bash native/CloudResearch/Sampling/run_v2.sh && python3 native/CloudResearch/Sampling/analyze_v2.py",
        "metrics": {k: {kk: vv for kk, vv in x.items() if kk not in ("ssim_per_frame", "flicker_per_step")} for k, x in v.items()}
                   | {"reference_spp": seq["reference_spp"], "frames": seq["frames"], "reference_halves_flicker_floor": seq["reference_halves_flicker_floor"]},
        "baseline": "perf-sampling-lupine-001", "images": [],
        "notes": ("Flicker = Lab/metrics.temporal_flicker with the reference: per step RMS of (f[t]-f[t-1]) - (r[t]-r[t-1]) on display luma "
                  "(x/(1+x))^(1/2.2); zero when the candidate changes exactly like the converged reference. The floor is the same measure "
                  "between two independent half-spp references. Engine-family patterns are constant per frame (as in the engine); 'rot' "
                  "variants advance the progressive index by n each frame (input for Reconstruction/temporal.py, not an engine mode). "
                  "Per-frame series are in sequence.json. The camera path is the engine's per-frame delta, applied to the fixture field.")
                 + (" QUICK RUN: not evidence." if quick else ""),
    }
    d = root / rec["id"]
    d.mkdir(parents=True, exist_ok=True)
    (d / "result.json").write_text(json.dumps(rec, indent=1))
    (d / "sequence.json").write_text(json.dumps({k: {"ssim_per_frame": x["ssim_per_frame"], "flicker_per_step": x["flicker_per_step"]}
                                                 for k, x in v.items()}, indent=0))
    return rec


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--v2", default=str(HERE / "out/v2"))
    ap.add_argument("--evidence-root", default=str(CR / "Evidence"))
    ap.add_argument("--quick", action="store_true")
    ap.add_argument("--skip-sequence", action="store_true")
    a = ap.parse_args()
    v2, root = Path(a.v2), Path(a.evidence_root)
    for cfg in ("lupine", "forest"):
        data = stills(v2, cfg)
        if data:
            r = still_evidence(data, cfg, root, a.quick)
            print(r["id"], r["summary"], "\n")
    if not a.skip_sequence and (v2 / "sequence").is_dir():
        r = sequence_evidence(sequence(v2), root, a.quick)
        print(r["id"], r["summary"])


if __name__ == "__main__":
    main()
