#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
clang++ -O3 -std=c++17 Tools/wake.cpp build/scene.o -o build/wake
build/wake >Results/wake.json
ffmpeg -v error -y -i build/wake287.ppm -i build/wake311.ppm -i build/wake335.ppm -i build/wake383.ppm -filter_complex '[0][1][2][3]hstack=inputs=4,scale=1536:512:flags=neighbor' -frames:v 1 Results/wake.png
