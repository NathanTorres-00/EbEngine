# Shared helpers for perf stages (sourced, not a stage: no NN- prefix).
set -euo pipefail
: "${EB_CR:?run through MacValidation/run-validation.sh}"
PERF_LIB="$EB_CR/MacValidation/stages/perf/lib/perfstage.py"
P6731="$EB_REPO/native/Phase6731"
PY="${EB_PYTHON:-python3}"
# run CMD...: print in dry-run, execute otherwise.
run() { if [[ "${EB_DRY_RUN:-0}" == 1 ]]; then echo "[dry-run] $*"; else "$@"; fi; }
need_darwin() {
  if [[ "$(uname -s)" != Darwin && "${EB_DRY_RUN:-0}" != 1 ]]; then echo "needs macOS"; exit 2; fi
}
need_app() {  # need_app NAME: an app bundle that must already exist on the Mac
  if [[ "${EB_DRY_RUN:-0}" != 1 && ! -d "$P6731/build/$1.app" ]]; then echo "missing build/$1.app"; exit 2; fi
}
fresh_tag() { echo "$1$(date +%m%d%H%M%S)$RANDOM"; }   # result folders are never reused
