#!/bin/bash
# level: 7
# platform: darwin
# description: A-B-B-A on the 192-frame lupine shot: StayCA at 44 spp (A) vs StayCPattern at 40 spp (B), the projected ~15.9 s saving
# Stage 70 compares the pattern at equal spp (its cost); this stage measures the saving the roadmap projects.
# Gates: AC power, GPU idle <= 10% before every run, lid open, 60 s settle. Claim only if resolved=true,
# and only together with stage 55's quality gate for the 40 spp pattern.
source "$(dirname "$0")/_common.sh"
need_darwin; need_app StayCA; need_app StayCPattern
run bash -c "'$PY' '$PERF_LIB' abba LupineSave StayCA StayCPattern --kind clip --pairs 2 --clip 3,44,192,0 --clip-b 3,${EB_PATTERN_SPP:-40},192,0 > '$EB_STAGE_DIR/result.json'"
