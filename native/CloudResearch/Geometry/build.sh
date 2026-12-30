#!/bin/bash
# Compile native/Phase6731/Core/Scene.cpp UNMODIFIED against the simd shim and
# build the geometry statistics tool. Assets are derived into out/assets with
# the same ffmpeg conversions as native/Phase6731/build.sh.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../../.." && pwd)"
out="$here/out"
mkdir -p "$out/assets"
for file in grass_path_2 rock_01; do
  [[ -f "$out/assets/$file.raw" ]] || ffmpeg -y -loglevel error -i "$repo/public/scans/${file}_disp_1k.jpg" \
    -vf scale=1024:1024 -f rawvideo -pix_fmt gray "$out/assets/$file.raw"
done
for f in ash-body ash-branch ash-leaves stone-body; do cp -f "$repo/public/field/$f.bin" "$out/assets/"; done
CXX="${CXX:-clang++}"
# arm64 clang contracts a*b+c into FMA by default. On x86 that only happens with
# FMA enabled; without it, 489 near-degenerate triangles are dropped differently
# (tri() keeps a triangle only if its normalized normal is finite). With
# -mfma -ffp-contract=on the counts match the Mac exactly (9,511,188 / 9,669,620).
FP="-ffp-contract=on"
if grep -qw fma /proc/cpuinfo 2>/dev/null; then FP="$FP -mfma"; else echo "warning: no FMA; counts may differ by ~489 triangles" >&2; fi
# Same flags as Phase674/Speed/resident.py (the StayCA build) for Scene.cpp.
"$CXX" -std=c++17 -O3 $FP -DEB_CREST -DEB_OPTICS -I "$here/shim" -c "$repo/native/Phase6731/Core/Scene.cpp" -o "$out/scene.o"
"$CXX" -std=c++17 -O2 $FP -I "$here/shim" "$here/geomstats.cpp" "$out/scene.o" -o "$out/geomstats"
echo "$out/geomstats"
# BVH refit vs rebuild benchmark: synthetic-only build and a scene-linked build.
"$CXX" -std=c++17 -O2 $FP "$here/bvh_refit.cpp" -o "$out/bvh_refit_synth"
"$CXX" -std=c++17 -O2 $FP -DWITH_SCENE -I "$here/shim" "$here/bvh_refit.cpp" "$out/scene.o" -o "$out/bvh_refit"
