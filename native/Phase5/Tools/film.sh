#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
exe="$PWD/build/EB River Lab.app/Contents/MacOS/eblab"
mkdir -p Results/{hd,uhd,master}
cd Results/hd
for route in 0 1 2 3 4;do
 stage=$((7+route))
 if [[ $route = 4 ]]; then stage=10; fi
 for variant in "$stage" "$((stage+1))";do
 EB_SCENE=$variant "$exe" travel 1920 4 6 "$route"
 done
done
cd ../uhd
for route in 0 1 2 3 4; do EB_SCENE=11 "$exe" travel 3840 8 6 "$route";done
cd ../master
EB_SCENE=11 "$exe" valley 3840 16 6
