#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../../Phase6731"
run() { bash ../Phase674/Valley/test.sh "$@" --insert --scan --features 1048512; }
run Behind --clip 5 --first 84
run Floor --clip 2 --first 84
run Stone --clip 4 --first 84
run School --clip 5 --first 144
run Rack --clip 3 --first 84
