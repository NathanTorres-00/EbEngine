#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
exe="$PWD/build/EB Valley Lab.app/Contents/MacOS/eblab"
for m in "$@";do
 tier=$(node -p "Object.keys(require('./Tools/budgets.json')).indexOf('$m')+1")
 counts=$(node -p "require('./Tools/budgets.json')['$m'].join(',')")
 mkdir -p "Results/test$m"
 (cd "Results/test$m" && EB_TIER="$tier" EB_COUNTS="$counts" "$exe" study6)
done
