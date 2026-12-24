#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../../Phase6731"
# Same geometry, lighting and lens. The lower spatial budget is a deliberate stress test.
trial() { bash ../Phase674/Valley/test.sh "$@" --scan --features 1048512; }
trial Matched --reps 2
trial Lean --reps 2 --counts 6,6,7,28,7,7,8,6
python3 Tools/compare.py Matched Lean 0 1 2 3 4 5 6 7 8
trial LeanBloom --clip 3 --first 84 --counts 6,6,7,28,7,7,8,6
python3 Tools/motion_review.py Flower-LeanBloom
