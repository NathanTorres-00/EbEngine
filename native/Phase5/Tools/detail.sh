#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
exe="$PWD/build/${EB_APP:-EB River Lab}.app/Contents/MacOS/eblab"
cd Results
for cycle in 1 2 3; do
 (cd "run$cycle"; EB_SCENE=12 "$exe" valley 1280 4 6 >stage12.log)
done
(cd hd; EB_SCENE=12 "$exe" travel 1920 4 6 4)
for route in 0 1 2 3 4; do (cd uhd; EB_SCENE=12 "$exe" travel 3840 8 6 "$route"); done
(cd master; EB_SCENE=12 "$exe" valley 3840 16 6)
MTL_DEBUG_LAYER=1 "$exe" smoke
