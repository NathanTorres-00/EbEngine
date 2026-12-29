#!/bin/bash
set -eu
cd "$(dirname "$0")/../Results"
for pair in cold:old master:new; do
  ffmpeg -v error -y -ss 5 -i "${pair%:*}/shot5.mp4" -frames:v 1 -vf scale=960:540 "${pair#*:}-dive.png"
done
ffmpeg -v error -y -i old-dive.png -i new-dive.png -filter_complex 'hstack,scale=1120:315' dive-pair.png
ffmpeg -v error -y -i master/shot5.mp4 -vf "select='between(n,114,138)*not(mod(n,2))',scale=280:158,tile=4x4" -frames:v 1 revised.png
