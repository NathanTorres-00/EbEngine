#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
cp Metal/*.metal "build/EB Valley Lab.app/Contents/Resources/"
mkdir -p Results/materials; cd Results/materials
EB_SCENE=12 "../../build/EB Valley Lab.app/Contents/MacOS/eblab" materials | grep -E 'PASS|FAIL|passed|failed'
