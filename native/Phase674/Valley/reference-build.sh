#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../../Phase6731"
if [[ ! -d build/ReferenceStudy.app ]]; then cp -cR build/Release.app build/ReferenceStudy.app; fi
clang++ -std=c++17 -O3 -DEB_CREST -DEB_OPTICS -c Core/Scene.cpp -o build/referencestudy.o
swiftc -j 6 -module-cache-path build/modules -O Lab/*.swift build/referencestudy.o -lc++ -o build/ReferenceStudy.app/Contents/MacOS/eblab
codesign --force --sign - build/ReferenceStudy.app
