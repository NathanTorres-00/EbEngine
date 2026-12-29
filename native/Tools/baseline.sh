#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
export PATH="/opt/homebrew/bin:$PATH"
out="$PWD/native/Results"
mkdir -p "$out" native/build
stage=$(mktemp -d "$PWD/native/build/legacy.XXXXXX")
mkdir "$stage/desktop"
cp desktop/*.cjs desktop/package.json "$stage/desktop/"
cp native/Tools/baseline.cjs "$stage/desktop/film.cjs"
ln -s "$PWD/dist" "$stage/dist"
test -f dist/valley.html
{
git rev-parse HEAD
sw_vers
system_profiler SPHardwareDataType SPDisplaysDataType | grep -E 'Chip|Cores|Memory:|Resolution|Metal Support|Refresh'
pmset -g batt | head -1
df -h .
} > "$out/hardware.txt"
find -L dist -type f -print0 | xargs -0 shasum -a 256 > "$out/legacy-assets.sha256"
shasum -a 256 examples/River-Light.ebproject nature/valley.js >> "$out/legacy-assets.sha256"
desktop/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron "$stage/desktop" --bench --film
