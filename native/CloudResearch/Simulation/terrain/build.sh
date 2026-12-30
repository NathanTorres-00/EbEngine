#!/bin/sh
# Builds the terrain tool against the production ground (Scene.cpp compiled by
# Simulation/waterfall/build.sh, unmodified, against Geometry/shim).
set -e
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
out="$root/Experiments/realism/out"
[ -f "$out/obj/scene_current.o" ] || "$root/Simulation/waterfall/build.sh" >/dev/null
${CXX:-clang++} -std=c++17 -O2 -pthread -I"$root/Geometry/shim" "$here/tools/terrain.cpp" "$out/obj/scene_current.o" \
  -o "$out/bin/terrain" -lz
echo "$out/bin/terrain"
# Candidate: the same tool against Core with patches/erosion-bake.patch applied to a temporary copy.
repo=$(cd "$root/../.." && pwd)
tree="$out/obj/terrain-tree"
rm -rf "$tree"; mkdir -p "$tree/native/Phase6731"
cp -R "$repo/native/Phase6731/Core" "$tree/native/Phase6731/Core"
(cd "$tree" && patch -p1 -s -i "$here/patches/erosion-bake.patch")
${CXX:-clang++} -std=c++17 -O2 -DEB_CREST -DEB_OPTICS -I"$root/Geometry/shim" -c "$tree/native/Phase6731/Core/Scene.cpp" \
  -o "$out/obj/scene_erosion.o"
${CXX:-clang++} -std=c++17 -O2 -pthread -I"$root/Geometry/shim" "$here/tools/terrain.cpp" "$out/obj/scene_erosion.o" \
  -o "$out/bin/terrain_patched" -lz
echo "$out/bin/terrain_patched"
