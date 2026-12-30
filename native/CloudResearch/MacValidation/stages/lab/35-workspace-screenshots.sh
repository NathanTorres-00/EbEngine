#!/bin/bash
# level: 3
# platform: any
# description: Workspace prototype tests + screenshots at 1440x900/1920x1080/2560x1440 (needs Node 22, npm and network for Playwright Chromium)
set -uo pipefail
CR="${EB_CR:-$(cd "$(dirname "$0")/../../.." && pwd)}"
WS="$CR/Workspace"
if ! command -v npm >/dev/null; then echo "skip: npm not available"; exit 2; fi
if [ "${EB_DRY_RUN:-0}" = 1 ]; then echo "would run in $WS: npm ci; npm test; npx playwright install chromium; npm run screenshots"; exit 0; fi
cd "$WS" || exit 1
[ -d node_modules ] || npm ci --no-audit --no-fund || exit 1
npm test || exit 1
npx playwright install chromium || { echo "skip: could not install Chromium"; exit 2; }
npm run screenshots || exit 1
ls -l Screenshots/*.png
echo "Review Workspace/Screenshots/*.png before committing (< 400 KB each)."
