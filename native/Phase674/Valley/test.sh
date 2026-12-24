#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../../Phase6731"
name=$1; shift
EB_APP=WaterStudy python3 -B Tools/experiment.py "$name" --features 262080 --history 2 --repair --counts 8,8,10,44,10,10,12,9 "$@"
