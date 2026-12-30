#!/bin/bash
# level: 5
# platform: darwin
# description: Tile-foliage 22-level outlier: fast math off, [[invariant]] position, per-sample probe at Sunset (613,1475)
# ADVISOR-1 plan. Pass (exit 0) when a variant brings the Sunset peak vs SpeedBase to <= 3 levels;
# exit 3 (threshold) when none does. Either outcome is a result; keep all folders.
source "$(dirname "$0")/_common.sh"
need_darwin; need_app StayCA
app=StayCTileSafe
if [[ ! -d "$P6731/build/$app.app" ]]; then
  run bash -c "cd '$P6731' && '$PY' -B '$EB_CR/Shaders/Perf/variants.py' make $app StayCA --variant=select safe_math probe invariant"
fi
declare -A cases=( [tile]="" [safe]="EB_SAFE_MATH=1" [invariant]="EB_INVARIANT=1" [both]="EB_SAFE_MATH=1 EB_INVARIANT=1" )
for c in tile safe invariant both; do
  tag=$(fresh_tag "Sun${c}")
  run bash -c "'$PY' '$PERF_LIB' still $tag $app 7 8,8,10,44,10,10,12,9 ${cases[$c]} EB_PROBE_PIXEL=613,1475 > '$EB_STAGE_DIR/$c.json'"
  run bash -c "'$PY' '$PERF_LIB' peak SpeedBase $tag 7 > '$EB_STAGE_DIR/$c-peak.json'"
done
# Direct (non-tile) control with the same probe, to diff per-sample colours at the pixel.
ctl=$(fresh_tag SunDirect)
run bash -c "'$PY' '$PERF_LIB' still $ctl StayCPattern 7 8,8,10,44,10,10,12,9 EB_PROBE_PIXEL=613,1475 > '$EB_STAGE_DIR/direct.json'"
[[ "${EB_DRY_RUN:-0}" == 1 ]] && exit 0
"$PY" - "$EB_STAGE_DIR" <<'PY'
import json, sys
from pathlib import Path
d = Path(sys.argv[1])
peaks = {c: json.loads((d / f"{c}-peak.json").read_text())["peak"] for c in ("tile", "safe", "invariant", "both")}
best = min(peaks, key=peaks.get)
json.dump({"peaks": peaks, "best": best, "pass": peaks[best] <= 3}, open(d / "result.json", "w"), indent=2)
print(peaks)
sys.exit(0 if peaks[best] <= 3 else 3)
PY
