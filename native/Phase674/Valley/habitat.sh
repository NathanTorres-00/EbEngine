#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../../Phase6731"
study() {
  bash ../Phase674/Valley/test.sh "$@" --scan --features 1048512
}
study Habitat --points 2,3,4,5,8
python3 Tools/compare.py ReleaseE Habitat 2 3 4 5 8
study Fish --clip 5 --first 144
study Flower --clip 3 --first 84
study Grove --clip 2 --first 84
