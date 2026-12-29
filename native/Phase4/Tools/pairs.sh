#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../Results"
for spec in '3 4 Aerial terrain' '4 5 Forest trees' '5 6 Aerial air' '6 7 Macro flower' '3 7 Aerial range' '3 7 Forest woodland'; do
 set -- $spec
 ffmpeg -loglevel error -y -i "run1/s$1-w0-$3.png" -i "run1/s$2-w0-$3.png" -filter_complex '[0][1]hstack,scale=1600:-2' -frames:v 1 "$4.png"
done
for view in Aerial Forest Macro; do
 inputs=()
 for i in {0..7};do inputs+=(-i "run1/s7-w$i-$view.png");done
 ffmpeg -loglevel error -y "${inputs[@]}" -filter_complex '[0][1][2][3]hstack=inputs=4[a];[4][5][6][7]hstack=inputs=4[b];[a][b]vstack,scale=2240:-2' -frames:v 1 "conditions-$view.png"
done
