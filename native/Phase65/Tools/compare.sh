#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../Results"
# Keep each input at its original timebase and scale once for the synchronized preview.
ffmpeg -y -v error -threads 3 -i ../../Phase6/Results/master/River-Valley.mp4 \
 -threads 3 -i 15/River-Valley.mp4 -threads 3 -i 30/River-Valley.mp4 -threads 3 -i 55/River-Valley.mp4 \
 -filter_complex_threads 4 -filter_complex '[0:v]scale=960:540:flags=lanczos[a];[1:v]scale=960:540:flags=lanczos[b];[2:v]scale=960:540:flags=lanczos[c];[3:v]scale=960:540:flags=lanczos[d];[a][b][c][d]xstack=inputs=4:layout=0_0|960_0|0_540|960_540:shortest=1' \
 -c:v libx264 -preset veryfast -crf 15 -pix_fmt yuv420p -color_primaries bt709 -color_trc bt709 -colorspace bt709 -movflags +faststart comparison.mp4
ffprobe -v error -count_frames -show_entries stream=nb_read_frames,duration,width,height,r_frame_rate -of json comparison.mp4 >comparison.json
