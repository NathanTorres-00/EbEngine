#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
exe="$PWD/build/EB Valley Lab.app/Contents/MacOS/eblab"
for cycle in 1 2 3; do
 mkdir -p "Results/run$cycle"
 (
 cd "Results/run$cycle"
 for ((j=0;j<5;j++)); do
  stage=$((3+(j+cycle-1)%5))
  EB_SCENE=$stage "$exe" valley 1280 4 6 >"stage$stage.log"
  echo "Run $cycle scene $stage"
 done
 )
done
cd Results/run1
for w in {1..7}; do
 EB_WEATHER=$w "$exe" valley 1280 4 6 >"weather$w.log"
 echo "Condition $w"
done
