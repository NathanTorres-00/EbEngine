#!/bin/bash
# S05. Is the motion residual sampling noise or resolved detail? Same 24 frames at film samples and at four times as many.
set -euo pipefail
cd "$(dirname "$0")/.."
export EB_APP=Release
for i in 0 1 2 3 4; do
  python3 -B Tools/experiment.py "Film$i" --clip $i --features 131008 --history 2 --repair
  python3 -B Tools/experiment.py "Dense$i" --clip $i --features 131008 --history 2 --repair --counts 32,32,40,88,40,40,48,36
  python3 -B Tools/motion_review.py "Film$i-Dense$i"
done
