#!/bin/bash
# Build the CPU sampling fixtures. Output binaries go to Sampling/out (ignored by convention).
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$here/out"
CXX="${CXX:-g++}"
"$CXX" -std=c++17 -O2 -pthread -Wall -Wextra "$here/lupine_fixture.cpp" -o "$here/out/lupine_fixture"
echo "$here/out/lupine_fixture"
"$CXX" -std=c++17 -O2 -pthread -Wall -Wextra "$here/lupine_v2.cpp" -o "$here/out/lupine_v2"
echo "$here/out/lupine_v2"
