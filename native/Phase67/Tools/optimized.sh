#!/bin/bash
# Dedicated cold run. No result is silently overwritten or resumed.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p Results
if [[ ! -x "build/EB Valley Lab.app/Contents/MacOS/eblab" ]]; then
  echo 'Run bash build.sh first.' >&2
  exit 1
fi
caffeinate -i python3 - <<'PY'
import sys, time
sys.path.insert(0,'Tools')
from qualify import trial,baseline
trial('optimized-'+str(time.time_ns()), False, 7, baseline)
PY
