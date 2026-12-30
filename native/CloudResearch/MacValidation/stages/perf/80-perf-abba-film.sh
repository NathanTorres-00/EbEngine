#!/bin/bash
# level: 8
# platform: darwin
# description: Full cold 4K film A-B-B-A via Speed/deliver.py (about 1 hour). Needs --allow-film.
source "$(dirname "$0")/_common.sh"
need_darwin; need_app StayCA
B="${EB_FILM_CANDIDATE:-}"
if [[ -z "$B" ]]; then echo "set EB_FILM_CANDIDATE to a pilot tag built from a qualified candidate"; exit 2; fi
run bash -c "'$PY' '$PERF_LIB' abba Film StayPilotA $B --kind film --pairs 2 > '$EB_STAGE_DIR/result.json'"
