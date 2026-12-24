#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../../Phase6731"
for i in 2 3 4 5 8; do
 shot=$i; first=96
 if [[ $i == 8 ]]; then shot=5; first=155; fi
 bash ../Phase674/Valley/test.sh "${1:-Seed}$i" --scan --watershed --path "$shot" --first "$first" --width 512 --spp 64 --seed "${2:-324508639}"
done
