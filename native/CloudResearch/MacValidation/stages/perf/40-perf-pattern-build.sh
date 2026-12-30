#!/bin/bash
# level: 4
# platform: darwin
# description: Build StayCPattern (EB_PATTERN, EB_PROBE_PIXEL, EB_SAFE_MATH) and render one 4K lupine still per pattern
source "$(dirname "$0")/_common.sh"
need_darwin; need_app StayCA
app=StayCPattern
if [[ ! -d "$P6731/build/$app.app" ]]; then
  run bash -c "cd '$P6731' && '$PY' -B '$EB_CR/Shaders/Perf/variants.py' make $app StayCA pattern probe safe_math"
fi
for p in engine r2 halton; do
  tag=$(fresh_tag "Pat${p}")
  run bash -c "'$PY' '$PERF_LIB' still $tag $app 3 8,8,10,44,10,10,12,9 EB_PATTERN=$p > '$EB_STAGE_DIR/still-$p.json'"
done
# Failure condition: the default pattern must reproduce StayCA bit-for-bit (same 8-bit PNG).
ref=$(fresh_tag PatStayCA)
run bash -c "'$PY' '$PERF_LIB' still $ref StayCA 3 8,8,10,44,10,10,12,9 > '$EB_STAGE_DIR/still-stayca.json'"
[[ "${EB_DRY_RUN:-0}" == 1 ]] && exit 0
# Failure condition: with the default pattern, StayCPattern must equal StayCA bit-for-bit.
eng=$("$PY" -c 'import json,sys;print(json.load(open(sys.argv[1]))["tag"])' "$EB_STAGE_DIR/still-engine.json")
"$PY" "$PERF_LIB" peak "$ref" "$eng" 3 > "$EB_STAGE_DIR/default-vs-stayca.json"
"$PY" -c 'import json,sys;d=json.load(open(sys.argv[1]));print(d);sys.exit(0 if d["peak"]==0 else 1)' "$EB_STAGE_DIR/default-vs-stayca.json"
