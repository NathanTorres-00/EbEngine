#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../../Phase6731"
if [[ ! -d build/OpticsStudy.app ]]; then cp -cR build/Release.app build/OpticsStudy.app; fi
clang++ -std=c++17 -O3 -DEB_CREST -DEB_OPTICS -c Core/Scene.cpp -o build/opticsstudy.o
swiftc -j 6 -module-cache-path build/modules -O Lab/*.swift build/opticsstudy.o -lc++ -o build/OpticsStudy.app/Contents/MacOS/eblab
codesign --force --sign - build/OpticsStudy.app
