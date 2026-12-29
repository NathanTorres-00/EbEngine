#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
exe="$PWD/build/EB River Lab.app/Contents/MacOS/eblab"
for cycle in 1 2 3; do
 mkdir -p "Results/run$cycle"
 (
 cd "Results/run$cycle"
 for ((j=0;j<5;j++)); do
  stage=$((7+(j+cycle-1)%5))
  EB_SCENE=$stage "$exe" valley 1280 4 6 >"stage$stage.log"
  echo "Run $cycle scene $stage"
 done
 )
done
