#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
for mode in wet thin; do
  name=Coat
  if [[ $mode = thin ]]; then name=Thin; fi
  python3 Field/run.py "$name" --levels 0 --size 128 --spp 512 --calibration "$mode"
  python3 ../Phase6731/Tools/guard.py .1
  EB_CALIBRATION=$mode /Applications/Blender.app/Contents/MacOS/Blender -b -t 4 --factory-startup --python-exit-code 1 -P Field/cycles.py > "Results/$name/blender.log" 2>&1
  tail -4 "Results/$name/blender.log"
done
