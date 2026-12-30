#!/bin/bash
# level: 5
# platform: darwin
# description: Sample-pattern quality at 4K: lupine/forest/valley stills vs a 1024-spp Halton reference, linear light
# Threshold: report the smallest spp of r2/halton whose lupine linear RMSE <= engine-44, max error
# <= engine-44 and SSIM >= engine-44 (round two: the CPU fixture needs 40 spp for halton once SSIM
# is required, and r2 never qualifies at <= 44). Forest stays at its own 10 spp in every run and
# is reported as a guard: the fixture found halton raises forest max error, so a failing guard
# means "gate EB_PATTERN to the lupine shot", not "drop the pattern".
# Caveat: the reference is the Halton pattern at 1024 spp (the engine pattern plateaus and cannot
# converge); a candidate that shares its sequence prefix is slightly favoured. Prefer an
# independent random-sample reference if the worker gains one.
source "$(dirname "$0")/_common.sh"
need_darwin; need_app StayCPattern
ref=$(fresh_tag PatRef)
run bash -c "'$PY' '$PERF_LIB' still $ref StayCPattern 2,3,0 1024,1024,1024,1024,1024,1024,1024,1024 EB_PATTERN=halton > '$EB_STAGE_DIR/reference.json'"
for p in engine r2 halton; do
  for n in 22 28 32 36 40 44; do
    tag=$(fresh_tag "Q${p}${n}")
    run bash -c "'$PY' '$PERF_LIB' still $tag StayCPattern 2,3,0 8,8,10,$n,10,10,12,9 EB_PATTERN=$p > '$EB_STAGE_DIR/$p-$n.json'"
    for point in 0 2 3; do
      run bash -c "'$PY' '$PERF_LIB' linear $ref $tag $point > '$EB_STAGE_DIR/$p-$n-p$point.json'"
    done
  done
done
[[ "${EB_DRY_RUN:-0}" == 1 ]] && exit 0
"$PY" - "$EB_STAGE_DIR" <<'PY'
import json, sys
from pathlib import Path
d = Path(sys.argv[1])
def m(p, n, pt):
    r = json.loads((d / f"{p}-{n}-p{pt}.json").read_text())
    return r["rmse_linear"], r["max_error"], r["ssim"]["luma"] if isinstance(r["ssim"], dict) else r["ssim"]
base = m("engine", 44, 3)
best = {}
for p in ("r2", "halton"):
    for n in (22, 28, 32, 36, 40, 44):
        rm, mx, ss = m(p, n, 3)
        if rm <= base[0] and mx <= base[1] and ss >= base[2]:
            best[p] = n
            break
fbase = m("engine", 44, 2)          # forest at its own 10 spp in every run
guard = {p: dict(zip(("rmse", "max", "ssim"), m(p, 44, 2))) | {
             "not_worse": all(a <= b for a, b in zip(m(p, 44, 2)[:2], fbase[:2])) and m(p, 44, 2)[2] >= fbase[2]}
         for p in ("r2", "halton")}
out = {"engine44_lupine": base, "equal_or_better_spp": best, "forest_guard_at_10spp": guard,
       "pass": bool(best), "note": "valley (point 0) files hold the pinhole guard (pattern only moves sub-pixel jitter there)"}
json.dump(out, open(d / "result.json", "w"), indent=2)
print(out)
sys.exit(0 if best else 3)
PY
