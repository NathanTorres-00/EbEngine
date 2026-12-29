#!/bin/bash
set -eu
cd "$(dirname "$0")/../Results"
for i in {0..7};do
  [[ -f cold/shot$i.mp4 ]] || continue
  [[ ! -f contact-$i.png ]] || continue
  ffmpeg -v error -y -i "cold/shot$i.mp4" -vf 'fps=1,scale=320:180,tile=4x2' -frames:v 1 "contact-$i.png"
done
if [[ -f cold/River-Valley.mp4 ]];then
  ffmpeg -v error -y -i cold/River-Valley.mp4 -vf "select='eq(n,160)+eq(n,288)+eq(n,480)+eq(n,672)+eq(n,864)+eq(n,1120)+eq(n,1236)+eq(n,1420)',scale=540:304,tile=2x4" -frames:v 1 sequence.png
fi
if [[ -f scaled/River-Valley.mp4 ]];then
  ffmpeg -v error -y -i scaled/River-Valley.mp4 -i cold/River-Valley.mp4 -filter_complex '[0:v]scale=960:540[l];[1:v]scale=960:540[r];[l][r]hstack' -c:v libx264 -preset veryfast -crf 16 -pix_fmt yuv420p -movflags +faststart comparison.mp4
fi
ffmpeg -v error -y -ss 6.8 -i cold/River-Valley.mp4 -frames:v 1 -vf scale=1600:900 -q:v 2 poster.jpg
