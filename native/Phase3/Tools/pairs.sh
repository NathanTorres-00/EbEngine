#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../Results"
pair() {
  ffmpeg -loglevel error -y -i "$1" -i "$2" -filter_complex "[0:v]scale=$4:-2,setsar=1[a];[1:v]scale=$4:-2,setsar=1[b];[a][b]hstack" -pix_fmt yuv420p -c:v libx264 -threads 5 -preset veryfast -crf 15 -movflags +faststart "$3.mp4"
}
pair ../../Phase2/Results/orbit-3840.mp4 orbit-3840.mp4 film-pair 1280
pair trial1/canopy-0.mp4 trial1/canopy-2.mp4 flight 960
pair ../../Results/riverHD.mp4 trial1/legacy.mp4 original 960
ffmpeg -loglevel error -y -i original.mp4 -vf 'select=not(mod(n\,96)),scale=960:270,tile=1x4' -frames:v 1 valley.png
ffmpeg -loglevel error -y -i flight.mp4 -vf 'select=eq(n\,61),scale=1184:334' -frames:v 1 traverse.png
for item in 'stone 0 1 relief' 'crown 1 2 canopy' 'bend 0 2 forest' 'bank 2 5 edit'; do
  set -- $item
  ffmpeg -loglevel error -y -i "trial1/g$2-$1.png" -i "trial1/g$3-$1.png" -filter_complex '[0][1]hstack,scale=1184:-2' -frames:v 1 "$4.png"
done
for item in 'cliff-0 cliff-1 quarry' 'jump-31 jump-95 reversal' 'cull-0-0 cull-1-0 culling'; do
  set -- $item
  ffmpeg -loglevel error -y -i "trial1/$1.png" -i "trial1/$2.png" -filter_complex '[0][1]hstack,scale=1184:-2' -frames:v 1 "$3.png"
done
for item in 'rock 465 675' 'needles 1810 372'; do
  set -- $item
  for phase in 2 3; do
    ffmpeg -loglevel error -y -i "../../Phase$phase/Results/final64.png" -vf "crop=864:576:$2:$3,scale=1296:864" -frames:v 1 "$1-$phase.png"
  done
done
