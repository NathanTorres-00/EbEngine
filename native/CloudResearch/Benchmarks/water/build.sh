#!/bin/bash
# Build native/Phase6731/Tools/water.cpp UNMODIFIED on Linux, the way
# native/Phase6731/build.sh does on the Mac (lines 26-27):
#   clang++ -std=c++17 -O3 -c Core/Scene.cpp -o build/scene.o
#   clang++ -std=c++17 -O3 Tools/water.cpp build/scene.o -o build/water
# plus the simd shim (Geometry/shim) and, to mimic arm64 clang's default FMA
# contraction, -mfma -ffp-contract=on (see Geometry/build.sh). A second build
# without FMA is made so the effect of contraction on the output can be checked.
# Optional optimized variants (water_opt.cpp) are built from a copy, never by
# editing the original.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../../../.." && pwd)"
out="$here/out"
mkdir -p "$out/cache"
src="$repo/native/Phase6731"
CXX="${CXX:-clang++}"
shim="$here/../../Geometry/shim"
FMA="-ffp-contract=on"
if grep -qw fma /proc/cpuinfo 2>/dev/null; then FMA="$FMA -mfma"; else echo "warning: no FMA on this CPU" >&2; fi
# grass_path_2.raw: same conversion as native/Phase6731/build.sh (ffmpeg gray 1024x1024).
asset="$here/../../Geometry/out/assets/grass_path_2.raw"
if [[ ! -f "$asset" ]]; then bash "$here/../../Geometry/build.sh" >/dev/null; fi
cp -f "$asset" "$out/cache/grass_path_2.raw"
for v in fma nofma; do
  flags="-std=c++17 -O3"; [[ $v == fma ]] && flags="$flags $FMA" || flags="$flags -ffp-contract=off"
  "$CXX" $flags -I "$shim" -c "$src/Core/Scene.cpp" -o "$out/scene-$v.o"
  "$CXX" $flags -I "$shim" "$src/Tools/water.cpp" "$out/scene-$v.o" -o "$out/water-$v"
done
if [[ -f "$here/water_opt.cpp" ]]; then
  "$CXX" -std=c++17 -O3 $FMA -I "$shim" -I "$src/Core" "$here/water_opt.cpp" "$out/scene-fma.o" -o "$out/water-opt"
fi
echo "$out"
