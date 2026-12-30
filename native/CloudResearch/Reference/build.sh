#!/bin/sh
# Build (and optionally test) the ebref reference renderer and the realism
# fixtures. Usage: build.sh [test]
# Outputs go to native/CloudResearch/Experiments/realism/out/bin (ignored).
set -e
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/.." && pwd)
bin="$root/Experiments/realism/out/bin"
mkdir -p "$bin"
CXX=${CXX:-c++}
FLAGS="-std=c++17 -O2 -Wall -Wextra -pthread"
$CXX $FLAGS "$here/tests/test_ebref.cpp" -o "$bin/test_ebref" -lz
for src in "$root"/Materials/*/src/*.cpp "$root"/Simulation/*/src/*.cpp "$root"/Lighting/*/src/*.cpp; do
  [ -f "$src" ] || continue
  name=$(basename "$src" .cpp)
  $CXX $FLAGS -I"$here/include" "$src" -o "$bin/$name" -lz
done
for src in "$root"/Materials/*/tests/*.cpp "$root"/Simulation/*/tests/*.cpp "$root"/Lighting/*/tests/*.cpp; do
  [ -f "$src" ] || continue
  name=$(basename "$src" .cpp)
  $CXX $FLAGS -I"$here/include" "$src" -o "$bin/$name" -lz
done
if [ "$1" = "test" ]; then
  EBREF_TMP="$root/Experiments/realism/out" "$bin/test_ebref"
  for t in "$bin"/test_*; do
    [ "$t" = "$bin/test_ebref" ] && continue
    "$t"
  done
  [ -x "$bin/lupine" ] && "$bin/lupine" selftest -
  true
fi
