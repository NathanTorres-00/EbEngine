#!/bin/bash
# sheet.sh NAME [CONTROL]: contact sheet, or control/candidate pairs per view.
cd "$(dirname "$0")/../Results"
out=/private/tmp/ev673
if [[ -n "${2:-}" ]];then for i in 0 1 2 3 4 5 6 7 8;do [[ -f $1/shot-$i.png ]] && ffmpeg -y -loglevel error -i $2/shot-$i.png -i $1/shot-$i.png -filter_complex "[0]scale=1920:-1[a];[1]scale=1920:-1[b];[a][b]hstack" $1/pair-$i.png;done
else ffmpeg -y -loglevel error -framerate 1 -start_number 0 -i $1/shot-%d.png -vf "scale=1280:-1,tile=3x3" -frames:v 1 $out/$1.jpg;fi
