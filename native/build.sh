#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
bundle="build/EB Light Lab.app"
mkdir -p "$bundle/Contents/"{MacOS,Resources}
cp Metal/*.metal ../public/scans/*_{diff,nor_gl,arm}_1k.jpg "$bundle/Contents/Resources/"
cat >"$bundle/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>eblab</string>
<key>CFBundleIdentifier</key><string>studio.ebengine.lightlab</string>
<key>CFBundleName</key><string>EB Light Lab</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>3.0.2</string>
<key>NSHighResolutionCapable</key><true/>
</dict></plist>
PLIST
clang++ -std=c++17 -O3 -c Core/Scene.cpp -o build/scene.o
swiftc -module-cache-path build/modules -O Lab/*.swift build/scene.o -lc++ -o "$bundle/Contents/MacOS/eblab"
codesign --force --sign - "$bundle"
