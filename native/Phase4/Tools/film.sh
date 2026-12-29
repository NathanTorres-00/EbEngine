#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
exe="$PWD/build/EB Valley Lab.app/Contents/MacOS/eblab"
mkdir -p Results/{hd,uhd}
cd Results/hd
for route in 0 1 2;do
 samples=8
 if [[ "$route" = 2 ]];then samples=16;fi
 baseline=3
 if [[ "$route" = 2 ]];then baseline=6;fi
 for stage in "$baseline" 7; do
 EB_SCENE=$stage "$exe" travel 1920 "$samples" 6 "$route"
 done
done
cd ../uhd
for route in 0 1 2; do "$exe" travel 3840 8 6 "$route"; done
