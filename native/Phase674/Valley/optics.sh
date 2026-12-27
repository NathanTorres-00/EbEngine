#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../../Phase6731"
export EB_APP=OpticsStudy
python3 -B Tools/experiment.py "$@" --scan --history 2 --repair --counts 8,8,10,44,10,10,12,9
