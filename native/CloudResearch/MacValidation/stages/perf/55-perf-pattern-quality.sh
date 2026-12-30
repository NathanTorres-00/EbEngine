#!/bin/bash
# level: 5
# platform: darwin
# description: Sample-pattern quality at 4K: lupine/forest/valley stills vs a 1024-spp Halton reference, linear light
# Threshold: report the smallest spp of r2/halton whose lupine linear RMSE <= engine-44. A pattern
# qualifies for a timing test only if it also has no larger max error and SSIM >= engine-44.
source "$(dirname "$0")/_common.sh"
need_darwin; need_app StayCPattern
ref=$(fresh_tag PatRef)
run bash -c "'$PY' '$PERF_LIB' still $ref StayCPattern 2,3,0 1024,1024,1024,1024,1024,1024,1024,1024 EB_PATTERN=halton > '$EB_STAGE_DIR/reference.json'"
for p in engine r2 halton; do
  for n in 22 28 32 38 44; do
    tag=$(fresh_tag "Q${p}${n}")
    run bash -c "'$PY' '$PERF_LIB' still $tag StayCPattern 2,3,0 8,8,$n,$n,10,10,12,9 EB_PATTERN=$p > '$EB_STAGE_DIR/$p-$n.json'"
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
    for n in (22, 28, 32, 38, 44):
        rm, mx, ss = m(p, n, 3)
        if rm <= base[0] and mx <= base[1] and ss >= base[2]:
            best[p] = n
            break
out = {"engine44_lupine": base, "equal_or_better_spp": best,
       "pass": bool(best), "note": "forest (point 2) and valley (point 0) files hold the guard metrics"}
json.dump(out, open(d / "result.json", "w"), indent=2)
print(out)
sys.exit(0 if best else 3)
PY
