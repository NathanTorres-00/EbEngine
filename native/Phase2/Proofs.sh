#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/Results"
for k in base lens fast scaled;do
  ffmpeg -v error -y -f image2 -pixel_format bgra -video_size 3840x2160 -framerate 6 -vcodec rawvideo -i "$k-%d.bgra" -vf "scale=1280:720:flags=lanczos,format=yuv420p" -c:v libx264 -crf 13 -preset fast "$k-preview.mp4"
done
for spec in "lens fast" "fast scaled";do
  read -r l r <<< "$spec"
  ffmpeg -v error -y -i "$l-preview.mp4" -i "$r-preview.mp4" -filter_complex hstack -c:v libx264 -crf 14 -preset fast "$l-$r.mp4"
done
ffmpeg -v error -y -i ../../Results/orbit-3840.mp4 -i orbit-3840.mp4 -filter_complex '[0:v]scale=1280:720[a];[1:v]scale=1280:720[b];[a][b]hstack' -pix_fmt yuv420p -c:v libx264 -preset fast -crf 14 film-pair.mp4
