#!/bin/bash
# Collect one independent set of calibrated short trials in a new folder.
set -euo pipefail
cd "$(dirname "$0")/.."
exe="$PWD/build/EB Geometry Lab.app/Contents/MacOS/eblab"
mkdir "Results/$1"
cd "Results/$1"
for n in 0 1 2 5; do EB_SCENE=$n EB_CULL=0 "$exe" gate 1920 4 3; done
"$exe" cull 1920 4 3
"$exe" quarry 1920
EB_SCENE=0 "$exe" canopy 1920 4 3
"$exe" canopy 1920 4 3
EB_SCENE=3 "$exe" movie 1920 4 2
