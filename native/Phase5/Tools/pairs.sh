#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../Results"
for spec in '7 8 River' '8 9 Falls' '9 10 Rain' '10 11 Flock' '10 11 Trout' '11 12 Trout' '7 11 River'; do
 set -- $spec
 ffmpeg -loglevel error -y -i "run1/s$1-w0-$3.png" -i "run1/s$2-w0-$3.png" -filter_complex '[0][1]hstack,scale=1600:-2' -frames:v 1 "$3-$2.png"
done
