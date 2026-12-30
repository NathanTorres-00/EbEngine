#!/usr/bin/env python3
"""Regenerate and check the converged reference set (Reference/refs/manifest.json).

Convergence criterion (the same for every reference): each reference is the mean of two
independent halves A and B. Each half is the mean of one or more chunks rendered with fixed,
listed seeds (equal sample counts). The reference is converged when the half-vs-half PSNR
(Lab/metrics.compare_images, space "linear", full frame) is at least the manifest's threshold.
Because A and B are independent with equal variance, the reference (A + B) / 2 then sits about
6.02 dB further from its infinite-sample limit than A is from B (its rms noise is
rmse(A, B) / 2), which the manifest records as "estimated_reference_psnr_db".

Usage:
  make_refs.py [names...]            render missing chunks, combine, measure, update the manifest
  make_refs.py --force [names...]    re-render every chunk
  make_refs.py --check [names...]    verify chunk hashes, combined hash and criterion (no render)
  make_refs.py --verify-render name  re-render the first chunk of each half and compare bytes
Full outputs go to Experiments/realism/out/refs/<name>/ (ignored); a small preview PNG per
reference is committed next to this script.
"""
import hashlib
import json
import os
import subprocess
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
REPO = os.path.abspath(os.path.join(ROOT, "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "Lab"))
import metrics  # noqa: E402

BIN = os.path.join(ROOT, "Experiments", "realism", "out", "bin")
OUT = os.path.join(ROOT, "Experiments", "realism", "out", "refs")
MANIFEST = os.path.join(HERE, "manifest.json")


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def chunk_cmd(ref, seed, path):
    """Command line for one chunk. Every fixture writes linear RGB PFM."""
    k, a, th = ref["kind"], ref["args"], str(ref.get("threads", 2))
    if k == "falls":
        return ([os.path.join(BIN, "falls_ref"), path[:-4], str(ref["spp_per_chunk"]), th,
                 str(a["width"]), str(a["height"])], {"EB_SEED": str(seed)})
    if k == "lupine":
        return [os.path.join(BIN, "lupine"), "ref", path, str(a["fw_mm"]), str(ref["spp_per_chunk"]), str(seed), th], {}
    if k == "bubble":
        return [os.path.join(BIN, "bubble"), "ref", a["view"], path, str(ref["spp_per_chunk"]), str(seed), th], {}
    raise ValueError(k)


def chunk_path(name, half, seed):
    return os.path.join(OUT, name, f"{half}-seed{seed}.pfm")


def render_chunk(ref, name, half, seed, force=False):
    p = chunk_path(name, half, seed)
    if os.path.exists(p) and not force:
        return None
    os.makedirs(os.path.dirname(p), exist_ok=True)
    cmd, env = chunk_cmd(ref, seed, p)
    cores = ref.get("cores")
    if cores:
        cmd = ["taskset", "-c", cores] + cmd
    t0 = time.perf_counter()
    subprocess.run(cmd, check=True, capture_output=True, env={**os.environ, **env})
    return time.perf_counter() - t0


def load(p):
    return metrics.read_image(p)[0].astype(np.float64)


def combine(ref, name):
    halves = {}
    for h in ("A", "B"):
        imgs = [load(chunk_path(name, h, s)) for s in ref["seeds"][h]]
        halves[h] = sum(imgs) / len(imgs)
    return halves["A"], halves["B"]


def measure(ref, name):
    A, B = combine(ref, name)
    R = (A + B) / 2
    d = os.path.join(OUT, name)
    metrics.write_pfm(os.path.join(d, "ref.pfm"), R.astype(np.float32))
    c = metrics.compare_images(A.astype(np.float32), B.astype(np.float32), "linear")
    rms = float(np.sqrt(((A - B) ** 2).mean()) / 2)
    m = {"psnr_half_vs_half_db": float(c["psnr_db"]), "rmse_half_vs_half": float(c["rmse_linear"]),
         "ssim_half_vs_half_luma": float(c["ssim"]["luma"]),
         "estimated_reference_psnr_db": float(c["psnr_db"] + 20 * np.log10(2)),
         "reference_rms_noise": rms, "reference_mean_luma": float((R @ metrics.REC709).mean()),
         "relative_rms_noise": rms / max(float((R @ metrics.REC709).mean()), 1e-12),
         "samples_per_pixel_total": ref["spp_per_chunk"] * (len(ref["seeds"]["A"]) + len(ref["seeds"]["B"]))}
    m["converged"] = m["psnr_half_vs_half_db"] >= ref["criterion"]["threshold_db"]
    return R, m


def preview(ref, name, R):
    from PIL import Image
    k = ref.get("exposure", 1.0)
    disp = metrics.linear_to_srgb(1 - np.exp(-np.maximum(R, 0) * k))
    im = Image.fromarray((np.clip(disp, 0, 1) * 255 + .5).astype(np.uint8))
    if im.width > 384:
        im = im.resize((384, int(round(im.height * 384 / im.width))), Image.BILINEAR)
    p = os.path.join(HERE, name + ".png")
    im.save(p, optimize=True)
    return os.path.relpath(p, HERE)


def main(argv):
    man = json.load(open(MANIFEST))
    force = "--force" in argv
    check = "--check" in argv
    if "--verify-render" in argv:
        name = argv[argv.index("--verify-render") + 1]
        ref = man["references"][name]
        ok = True
        for h in ("A", "B"):
            s = ref["seeds"][h][0]
            tmp = os.path.join(OUT, name, f"verify-{h}-seed{s}.pfm")
            cmd, env = chunk_cmd(ref, s, tmp)
            subprocess.run(cmd, check=True, capture_output=True, env={**os.environ, **env})
            same = sha256(tmp) == ref["chunks"][f"{h}-seed{s}"]["sha256"]
            print(f"{name} {h} seed {s}: {'identical' if same else 'DIFFERENT'}")
            ok &= same
        return 0 if ok else 1
    names = [a for a in argv if not a.startswith("--")] or list(man["references"])
    fail = 0
    for name in names:
        ref = man["references"][name]
        if check:
            for h in ("A", "B"):
                for s in ref["seeds"][h]:
                    key = f"{h}-seed{s}"
                    p = chunk_path(name, h, s)
                    if not os.path.exists(p):
                        print(f"{name}: missing {p} (run make_refs.py {name})")
                        fail += 1
                        continue
                    if sha256(p) != ref["chunks"][key]["sha256"]:
                        print(f"{name}: {key} hash differs from the manifest")
                        fail += 1
            if fail:
                continue
            _, m = measure(ref, name)
            same = sha256(os.path.join(OUT, name, "ref.pfm")) == ref["measured"]["ref_sha256"]
            print(f"{name}: half-vs-half {m['psnr_half_vs_half_db']:.2f} dB (threshold "
                  f"{ref['criterion']['threshold_db']}), converged={m['converged']}, ref hash "
                  f"{'matches' if same else 'DIFFERS'}")
            fail += (not m["converged"]) + (not same)
            continue
        ref.setdefault("chunks", {})
        for h in ("A", "B"):
            for s in ref["seeds"][h]:
                t = render_chunk(ref, name, h, s, force)
                key = f"{h}-seed{s}"
                entry = ref["chunks"].get(key, {})
                if t is not None:
                    entry["wall_s_cloud_cpu"] = round(t, 3)
                entry["sha256"] = sha256(chunk_path(name, h, s))
                ref["chunks"][key] = entry
                print(f"{name}: {key} {'rendered in %.1f s' % t if t is not None else 'present'}")
        R, m = measure(ref, name)
        m["ref_sha256"] = sha256(os.path.join(OUT, name, "ref.pfm"))
        m["preview"] = preview(ref, name, R)
        ref["measured"] = m
        print(f"{name}: {json.dumps(m)}")
        json.dump(man, open(MANIFEST, "w"), indent=1)
        open(MANIFEST, "a").write("\n")
        fail += not m["converged"]
    return 1 if fail else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
