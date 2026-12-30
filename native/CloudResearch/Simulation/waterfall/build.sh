#!/bin/sh
# Builds the waterfall look fixtures. The port links the production geometry
# generator (native/Phase6731/Core/Scene.cpp, unmodified) compiled against
# Geometry/shim (Perf agent), once as-is and once with patches/ridge-core.patch
# applied to a temporary copy. Outputs: Experiments/realism/out/{bin,obj}.
set -e
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
repo=$(cd "$root/../.." && pwd)
out="$root/Experiments/realism/out"
mkdir -p "$out/bin" "$out/obj"
CXX=${CXX:-clang++}
shim="$root/Geometry/shim"
[ -d "$shim" ] || { echo "Geometry/shim missing (Perf agent)"; exit 1; }
tree="$out/obj/ridge-tree"
rm -rf "$tree"; mkdir -p "$tree/native/Phase6731"
cp -R "$repo/native/Phase6731/Core" "$tree/native/Phase6731/Core"
(cd "$tree" && patch -p1 -s -i "$here/patches/ridge-core.patch")
$CXX -std=c++17 -O2 -DEB_CREST -DEB_OPTICS -I "$shim" -c "$repo/native/Phase6731/Core/Scene.cpp" -o "$out/obj/scene_current.o"
$CXX -std=c++17 -O2 -DEB_CREST -DEB_OPTICS -I "$shim" -c "$tree/native/Phase6731/Core/Scene.cpp" -o "$out/obj/scene_ridge.o"
FLAGS="-std=c++17 -O2 -pthread -I$root/Reference/include -I$shim"
$CXX $FLAGS "$here/port/falls_port.cpp" "$out/obj/scene_current.o" -o "$out/bin/falls_port_current" -lz
$CXX $FLAGS "$here/port/falls_port.cpp" "$out/obj/scene_ridge.o" -o "$out/bin/falls_port_ridge" -lz
echo "$out/bin/falls_port_current $out/bin/falls_port_ridge"
