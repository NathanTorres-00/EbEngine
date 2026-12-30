#!/bin/bash
# level: 2
# platform: any
# description: Lab shared test runner (metrics incl. ffmpeg film convention, metrics.hpp, evidence validator, dashboard, workspace node tests)
set -uo pipefail
CR="${EB_CR:-$(cd "$(dirname "$0")/../../.." && pwd)}"
OUT="${EB_STAGE_DIR:-$(mktemp -d)}"
if [ "${EB_DRY_RUN:-0}" = 1 ]; then echo "would run: $CR/Tests/run-all.sh --quick --json $OUT/run-all.json"; exit 0; fi
"$CR/Tests/run-all.sh" --quick --json "$OUT/run-all.json"
status=$?
cp "$OUT/run-all.json" "$OUT/result.json" 2>/dev/null || true
[ $status -eq 0 ] && exit 0 || exit 1
