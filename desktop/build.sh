#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
test "$(uname -m)" = arm64
mkdir -p dist
work=$(mktemp -d "$PWD/dist/build.XXXXXX")
trap 'rm -rf "$work"' EXIT
app="$work/EB Engine.app"
ditto node_modules/electron/dist/Electron.app "$app"
resources="$app/Contents/Resources"
target="$resources/app"
mkdir -p "$target" "$work/EB.iconset"
mv "$resources/default_app.asar" "$work/"
cp *.cjs package.json ../nature/convert.py "$target/"
ditto ../dist "$target/dist"
cp node_modules/electron/dist/{LICENSE,LICENSES.chromium.html} "$resources/"
swiftc -module-cache-path "${TMPDIR:-/tmp}/eb-swift" -parse-as-library -target arm64-apple-macosx26.0 Agent.swift -o dist/EBPlanner
cp dist/EBPlanner "$target/"
swift -module-cache-path "${TMPDIR:-/tmp}/eb-swift" icon.swift "$work/EB.iconset"
iconutil -c icns "$work/EB.iconset" -o "$resources/EB.icns"
mv "$app/Contents/MacOS/Electron" "$app/Contents/MacOS/EB Engine"
python3 - "$app/Contents/Info.plist" <<'PY'
import sys,plistlib
file=sys.argv[1]
with open(file,'rb') as f: p=plistlib.load(f)
p.pop('ElectronAsarIntegrity',None)
p.update(CFBundleName='EB Engine',CFBundleDisplayName='EB Engine',CFBundleExecutable='EB Engine',CFBundleIdentifier='studio.ebengine.mac',CFBundleIconFile='EB.icns',CFBundleVersion='2.0.13',CFBundleShortVersionString='2.0.13',LSApplicationCategoryType='public.app-category.graphics-design',CFBundleDocumentTypes=[dict(CFBundleTypeName='EB Studio Project',CFBundleTypeExtensions=['ebproject'],CFBundleTypeRole='Editor',LSHandlerRank='Owner')])
with open(file,'wb') as f: plistlib.dump(p,f)
PY
codesign --force --deep --sign - "$app"
codesign --verify --deep --strict "$app"
if [[ -d 'dist/EB Engine.app' ]];then mv 'dist/EB Engine.app' "$work/previous.app";fi
mv "$app" dist/
echo "Built desktop/dist/EB Engine.app"
