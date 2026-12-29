#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/Results"
pair() {
  ffmpeg -loglevel error -y -i "$1.png" -i "$2.png" -filter_complex "[0]crop=560:390:$3:$4[a];[1]crop=560:390:$3:$4[b];[a][b]hstack" -frames:v 1 "$5.png"
}
pair bounce optics 3070 870 leaf
pair bounce optics 1260 1530 bed
pair lens fast 2670 220 mist-detail
pair fast scaled 0 430 reconstruction
pair hybrid32 path-3840-32 1230 1110 water
