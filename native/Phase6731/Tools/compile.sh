#!/bin/bash
# Incremental Swift build. build.sh prepares assets and the scene.
set -euo pipefail
cd "$(dirname "$0")/.."
app="build/${EB_APP:-Candidate}.app"
swiftc -j 6 -module-cache-path build/modules -O Lab/*.swift build/scene.o -lc++ -o "$app/Contents/MacOS/eblab"
cp Metal/*.metal "$app/Contents/Resources/"
codesign --force --sign - "$app" 2>/dev/null
