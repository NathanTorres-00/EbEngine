#!/bin/bash
set -eu
cd "$(dirname "$0")/../../Phase6731"
speed=../Phase674/Speed
tag=$1
shift
python3 -B "$speed/build.py" "$tag" "$@"
python3 -Bu "$speed/trial.py" "$tag" "$tag" 0,1,2,3,4,5,6,7,8 1
python3 -B Tools/compare.py SpeedBase "$tag" 2 3 4 5 8
