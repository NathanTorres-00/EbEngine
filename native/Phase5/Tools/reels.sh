#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../Results"
views=(River Falls Rain Flock Trout)
for spec in '7 8 River' '8 9 Falls' '9 10 Rain' '10 11 Flock' '10 12 Trout'; do
 set -- $spec
 ffmpeg -loglevel error -y -i "hd/s$1-w0-$3.mp4" -i "hd/s$2-w0-$3.mp4" -filter_complex '[0][1]hstack,scale=2560:720' -c:v libx264 -threads 4 -crf 14 -preset fast -pix_fmt yuv420p -movflags +faststart "$3.mp4"
done
for type in review native;do
 prefix=''
 if [[ $type = native ]]; then prefix='uhd/s12-w0-';fi
 for view in River Falls Trout Rain Flock;do printf "file '%s.mp4'\n" "$prefix$view";done > "$type.txt"
 ffmpeg -loglevel error -y -f concat -safe 0 -i "$type.txt" -c copy -movflags +faststart "$type.mp4"
done
for scene in Falls Rain Flock Trout; do
 ffmpeg -v error -y -i "uhd/s12-w0-$scene.mp4" -vf 'select=eq(n\,3)+eq(n\,43),scale=800:450,tile=2x1' -frames:v 1 "$scene-motion.png"
done
