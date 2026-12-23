#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export EB_APP=Release
for trial in "$@"; do
  python3 -B Tools/guard.py 2.95
  pmset -g batt
  caffeinate -i python3 -Bu Tools/film673.py "$trial" "${EB_VARIANT:-ReleaseE}"
  python3 - "$trial" <<'PY'
from pathlib import Path
import json,sys
base=Path('Results')/sys.argv[1]/'Results/15'
summary=json.loads((base.parent/'metrics.json').read_text())['15']
for i in range(8):
    rows=json.loads((base/f'shot{i}.json').read_text())['frames']
    if any(r['invalidLinear']!=0 for r in rows): raise RuntimeError('nonfinite')
if summary['seconds']>=900: raise RuntimeError('900s exceeded')
PY
  python3 -B Tools/qualification.py --one "$trial"
  # The film holds these packets. Keep shot 4, the checkpoint the restore test uses.
  for i in 0 1 2 3 5 6 7; do rm "Results/$trial/Results/15/shot$i.mp4"; done
done
