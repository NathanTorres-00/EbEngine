#!/bin/bash
# level: 2
# platform: any
# description: Append this machine's entry (suites, CPU probes, tracked evidence) to Lab/history.jsonl and compare with the previous entry on the same hardware
set -uo pipefail
CR="${EB_CR:-$(cd "$(dirname "$0")/../../.." && pwd)}"
OUT="${EB_STAGE_DIR:-$(mktemp -d)}"
if [ "${EB_DRY_RUN:-0}" = 1 ]; then echo "would run: $CR/Tests/run-all.sh --quick --regress --json $OUT/run-all.json"; exit 0; fi
# The history file is append-only; on the Mac the new line carries the Mac's hardware key, so its
# probe timings are compared only with earlier Mac entries, never with the cloud CPU entries.
"$CR/Tests/run-all.sh" --quick --regress --json "$OUT/run-all.json" | tee "$OUT/regress.log"
status=${PIPESTATUS[0]}
tail -n 1 "$CR/Lab/history.jsonl" > "$OUT/result.json" 2>/dev/null || true
[ $status -eq 0 ] && exit 0 || exit 1
