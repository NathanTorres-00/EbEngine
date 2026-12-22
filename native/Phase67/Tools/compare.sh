#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../Results"
ffmpeg -v error -y -threads 4 -i ../../Phase65/Results/15/River-Valley.mp4 -threads 4 -i 15/River-Valley.mp4 \
 -filter_complex '[0:v]scale=1280:720:flags=lanczos[a];[1:v]scale=1280:720:flags=lanczos[b];[a][b]hstack=shortest=1' \
 -c:v libx264 -preset veryfast -crf 15 -color_trc bt709 -color_primaries bt709 -colorspace bt709 -movflags +faststart comparison.mp4
ffprobe -v error -count_frames -show_entries stream=width,height,duration,r_frame_rate,nb_read_frames -of json comparison.mp4 > comparison.json
