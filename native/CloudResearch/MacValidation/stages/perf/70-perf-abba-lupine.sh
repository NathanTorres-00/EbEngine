#!/bin/bash
# level: 7
# platform: darwin
# description: A-B-B-A on the full 192-frame lupine shot: StayCA (A) vs StayCPattern with EB_PATTERN from stage 55 (B)
# Gates: AC power, GPU idle <= 10% before every run, lid open, 60 s settle. Claim only if resolved=true.
source "$(dirname "$0")/_common.sh"
need_darwin; need_app StayCA; need_app StayCPattern
run bash -c "'$PY' '$PERF_LIB' abba Lupine StayCA StayCPattern --kind clip --pairs 2 --clip 3,${EB_LUPINE_SPP:-44},192,0 > '$EB_STAGE_DIR/result.json'"
