#!/usr/bin/env bash
# Realism stage 10: waterfall central ridge (Evidence/realism-waterfall-ridge-001).
# Applies Simulation/waterfall/patches/ridge-core.patch and Shaders/Look/ridge-veil.patch
# to a temporary copy of native/Phase6731, then
#   1. compile-checks the concatenated Metal source (baseline and patched) with the
#      Study C feature mask 8388544 and STAGE 12  [hard gate: both compile];
#   2. compiles Core/Scene.cpp with -DEB_CREST -DEB_OPTICS                     [hard gate];
#   3. re-runs the CPU profile study on the Mac (python3 + numpy + matplotlib) [hard gate:
#      envelope ridge index < 0.01, inner-sheet ridge index |x| < 0.02, total flow ratio 1 +- 1e-3];
#   4. optional (EB_REALISM_RENDER=1): builds a separate app from the patched tree and renders
#      the waterfall study frames with Tools/look.sh conventions for side-by-side review.
#      Visual acceptance is a human review: the central band should be gone, the brink should
#      stay where it was on average, and the bank edges should taper and break up.
#      The image WILL differ from Release E/Study C; that is the intended change.
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
W="$OUT/ridge"; mkdir -p "$W"
python3 "$REALISM_ROOT/Simulation/waterfall/ridge.py" --plots "$W" --evidence 0 > "$W/ridge.json"
python3 - "$W/ridge.json" <<'PY'
import json, sys
m = json.load(open(sys.argv[1]))
ok = (abs(m["discharge_envelope"]["ridge_index_proposed"]) < 0.01
      and abs(m["veil_cover_age0.80"]["ridge_index_proposed"]) < 0.02
      and abs(m["total_discharge"]["proposed"] / m["total_discharge"]["current"] - 1) < 1e-3)
print("ridge profile gate:", "PASS" if ok else "FAIL")
sys.exit(0 if ok else 1)
PY
require_mac
make_tree "$W/tree" "$REALISM_ROOT/Simulation/waterfall/patches/ridge-core.patch" "$REALISM_ROOT/Shaders/Look/ridge-veil.patch"
make_tree "$W/base"
metal_source "$W/base" "$W/base.metal"; metal_compile "$W/base.metal" "$W/base.air"
metal_source "$W/tree" "$W/ridge.metal"; metal_compile "$W/ridge.metal" "$W/ridge.air"
clang++ -std=c++17 -O1 -DEB_CREST -DEB_OPTICS -c "$W/tree/native/Phase6731/Core/Scene.cpp" -o "$W/scene.o"
echo "compile gates: PASS"
if [[ "${EB_REALISM_RENDER:-0}" == 1 ]]; then
  # Builds "Realism Ridge.app" inside the temporary tree only; production apps are untouched.
  (cd "$W/tree/native/Phase6731" && EB_APP="Realism Ridge" ./build.sh)
  echo "Built $W/tree/native/Phase6731/build/Realism Ridge.app. Render the waterfall shot with the"
  echo "same EB_* settings as the Study C review and compare against the Study C app side by side."
fi
