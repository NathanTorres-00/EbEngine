#!/bin/bash
# level: 1
# platform: any
# description: Strict A4 reference gate: selftest on the committed records; with EB_STRICT_RUN=run.json, label that run comparable-strict-a4 or not-comparable (exit 3)
# Spec: stages/perf/strict/a4-reference.json (python3 lib/strict.py spec). On the Mac, first run
#   python3 lib/strict.py spec --settings-from native/Phase6731/Results/FieldC/spec.json
# to replace the unverified settings with the real frozen file.
source "$(dirname "$0")/_common.sh"
here="$EB_CR/MacValidation/stages/perf"
run "$PY" "$here/lib/strict.py" selftest > "$EB_STAGE_DIR/selftest.json"
if [[ -n "${EB_STRICT_RUN:-}" ]]; then
  set +e
  run "$PY" "$here/lib/strict.py" check "$EB_STRICT_RUN" ${EB_STRICT_SETTINGS:+--settings "$EB_STRICT_SETTINGS"} > "$EB_STAGE_DIR/result.json"
  rc=$?
  set -e
  cat "$EB_STAGE_DIR/result.json"
  exit $rc
fi
