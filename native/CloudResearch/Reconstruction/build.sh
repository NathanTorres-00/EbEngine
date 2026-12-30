#!/bin/bash
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$here/out"
CXX="${CXX:-g++}"
"$CXX" -std=c++17 -O2 -pthread -Wall -Wextra "$here/disocclusion.cpp" -o "$here/out/disocclusion"
echo "$here/out/disocclusion"
