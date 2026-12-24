#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../../Phase6731"
run() { bash ../Phase674/Valley/test.sh "$@"; }
run NoBankIDs --ids --path 4 --spp 1
run InsertOff --insert --points 2,3,4,5,8
run InsertOn --insert --scan --features 1048512 --points 2,3,4,5,8
python3 Tools/compare.py InsertOff InsertOn 2 3 4 5 8
