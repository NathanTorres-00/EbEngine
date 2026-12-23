#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export EB_GRAPH="${EB_GRAPH:-4}"
for budget in "$@"; do
 python3 Tools/job.py "$budget"
 python3 Tools/verify.py "$budget"
 echo "AGENT_LOOP_WAKE_valley $budget verified"
done
