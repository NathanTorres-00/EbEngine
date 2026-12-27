#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../../Phase6731"
export EB_APP=ReferenceStudy
prefix=${1:-Linear}
for i in 2 3 4 5 8; do
 shot=$i; first=96
 if [[ $i == 8 ]]; then shot=5; first=155; fi
 for seed in 0 7617; do
  python3 -B Tools/experiment.py "${prefix}S${i}N${seed}" --scan --settle --botany --features 4194240 --history 2 --repair --probe --watershed --path "$shot" --first "$first" --width 320 --spp 512 --seed "$seed"
 done
done
