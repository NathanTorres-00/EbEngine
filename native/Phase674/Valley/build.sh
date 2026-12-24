#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../../Phase6731"
if [[ ! -d build/WaterStudy.app ]]; then cp -cR build/Release.app build/WaterStudy.app; fi
clang++ -std=c++17 -O3 -DEB_CREST -c Core/Scene.cpp -o build/waterstudy.o
swiftc -j 6 -module-cache-path build/modules -O Lab/*.swift build/waterstudy.o -lc++ -o build/WaterStudy.app/Contents/MacOS/eblab
codesign --force --sign - build/WaterStudy.app
