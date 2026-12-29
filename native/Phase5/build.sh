#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
bundle="build/${EB_APP:-EB River Lab}.app"
mkdir -p "$bundle/Contents/"{MacOS,Resources}
node Tools/assets.mjs
for file in grass_path_2 rock_01; do ffmpeg -y -loglevel error -i "../../public/scans/${file}_disp_1k.jpg" -vf scale=1024:1024 -f rawvideo -pix_fmt gray "build/$file.raw"; done
if [[ ! -f build/pages.bin || Tools/quarry.cpp -nt build/pages.bin || ../../public/scans/rock_01_disp_1k.jpg -nt build/pages.bin || ../../public/scans/rock_01_diff_1k.jpg -nt build/pages.bin ]]; then
  ffmpeg -y -loglevel error -i ../../public/scans/rock_01_diff_1k.jpg -vf scale=1024:1024 -f rawvideo -pix_fmt rgb24 build/color.raw
  clang++ -O3 -std=c++17 Tools/quarry.cpp -o build/quarry
  build/quarry
fi
cp build/pages.bin build/root.bin "$bundle/Contents/Resources/"
cp Materials.json build/sun.json build/legacy.bin build/grass_path_2.raw build/rock_01.raw Metal/*.metal ../../public/scans/*.jpg ../../public/field/{ash-*,stone-body}.bin "$bundle/Contents/Resources/"
cat >"$bundle/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>eblab</string>
<key>CFBundleIdentifier</key><string>studio.ebengine.riverlab</string>
<key>CFBundleName</key><string>EB River Lab</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>3.0.5</string>
<key>NSHighResolutionCapable</key><true/>
</dict></plist>
PLIST
clang++ -std=c++17 -O3 -c Core/Scene.cpp -o build/scene.o
clang++ -std=c++17 -O3 Tools/water.cpp build/scene.o -o build/water
bash Tools/cache.sh
cp build/flow.bin "$bundle/Contents/Resources/"
swiftc -whole-module-optimization -module-cache-path build/modules -O Lab/*.swift build/scene.o -lc++ -o "$bundle/Contents/MacOS/eblab"
codesign --force --sign - "$bundle"
