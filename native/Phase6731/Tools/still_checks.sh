#!/bin/bash
set -euo pipefail
compare() { python3 Tools/compare.py "$@"; }
compare Repair StageBase 4 8
compare StageBase Steep 4 8
compare Steep Basis 4 8
compare Basis Wet 4 8
compare OldCaps SurfaceCap 4
compare SurfaceCap BothCaps 4
compare BothCaps Grading 4 7
compare Grading Linear 2 4 7
compare LowEV HighEV 4 7
compare Control Combined 2 3 4 5 7 8
compare Rebuild Primitive 3 4
