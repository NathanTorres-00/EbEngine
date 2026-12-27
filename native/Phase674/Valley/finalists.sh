#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../../Phase6731"
study() { bash ../Phase674/Valley/optics.sh "$@" --features 4194240 --settle --botany --flux 2; }
study FieldC --reps 2
python3 Tools/compare.py ReleaseE FieldC 2 3 4 5 8
study DetailC --points 2,3,4,5,8 --insert
python3 Tools/compare.py InsertOn DetailC 2 3 4 5 8
study TroutC --clip 5 --first 144
study LupineC --clip 3 --first 84
study ForestC --clip 2 --first 84
study RockC --clip 4 --first 84
study FallsC --clip 5 --first 84
