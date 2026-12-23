#!/bin/bash
set -euo pipefail
study() { python3 -B Tools/experiment.py "$@" --repair --history 2; }
study StageBase --points 2,3,4,5,7,8
study Steep --features 256 --points 4,5,8
study Basis --features 768 --points 2,4,5,8
study Wet --features 1792 --points 2,4,5,8
study OldCaps --points 2,4,7 --diagnostic
study SurfaceCap --features 16384 --points 2,4,7
study BothCaps --features 18432 --points 2,4,7
study Grading --features 22528 --points 2,4,7 --diagnostic
study Linear --features 30720 --points 2,4,7 --diagnostic
study LowEV --features 30720 --points 4,7 --exposure .525
study HighEV --features 30720 --points 4,7 --exposure 8.4
study Combined --features 32640
python3 -B Tools/experiment.py Primitive --features 32 --points 0,2,3,4,5
