#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../Results"
for view in Aerial Forest Macro; do
 base=3
 if [[ $view = Macro ]]; then base=6;fi
 ffmpeg -loglevel error -y -i "hd/s$base-w0-$view.mp4" -i "hd/s7-w0-$view.mp4" -filter_complex '[0][1]hstack,scale=2560:720' -c:v libx264 -crf 14 -preset fast -pix_fmt yuv420p -movflags +faststart "$view.mp4"
done
for type in review native;do
 prefix=''
 if [[ $type = native ]]; then prefix='uhd/s7-w0-';fi
 printf "file '%s.mp4'\n" "${prefix}Aerial" "${prefix}Forest" "${prefix}Macro" > "$type.txt"
 ffmpeg -loglevel error -y -f concat -safe 0 -i "$type.txt" -c copy -movflags +faststart "$type.mp4"
done
