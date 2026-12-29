#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
exe="$PWD/build/EB Valley Lab.app/Contents/MacOS/eblab"
mkdir -p Results/master
cd Results/master
"$exe" valley 3840 24 6
