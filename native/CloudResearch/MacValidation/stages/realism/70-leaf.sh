#!/usr/bin/env bash
# level: 3
# platform: any
# description: 70-leaf: CPU gates plus Metal compile check (compile step skips off macOS)
# Realism stage 70: leaf transmission (Evidence/realism-leaf-001).
#   1. CPU gates: Materials/leaf/test_leaf.py (selftest; Valley leaf T > 2x the ebref lamina,
#      Valley/Transport mismatch > 3x, candidate angular error < half the Valley rule's) [hard gates];
#   2. compile-checks the concatenated Metal source with Shaders/Look/leaf-transmission.patch, alone
#      and with leaf-transmission-angular.patch (optional, changes every thin transmitter)  [hard gate];
#   3. optional (EB_REALISM_RENDER=1): builds "Realism Leaf.app" for a side-by-side review.
# Expected visual change: backlit broad leaves ~3x dimmer and deeper green (less yellow-lime glow);
# GI-lit leaves slightly brighter in transmission so raster and path-traced leaves agree; with the
# angular patch, leaves seen edge-on against the sun lose their bright rim of transmitted light.
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
W="$OUT/leaf"; mkdir -p "$W"
"$REALISM_ROOT/Reference/build.sh"
python3 "$REALISM_ROOT/Materials/leaf/analyze.py" --no-evidence > "$W/leaf.json"
python3 -m unittest discover -s "$REALISM_ROOT/Materials/leaf" -p "test_leaf.py"
require_mac
make_tree "$W/tree" "$REALISM_ROOT/Shaders/Look/leaf-transmission.patch"
metal_source "$W/tree" "$W/leaf.metal"; metal_compile "$W/leaf.metal" "$W/leaf.air"
make_tree "$W/both" "$REALISM_ROOT/Shaders/Look/leaf-transmission.patch" "$REALISM_ROOT/Shaders/Look/leaf-transmission-angular.patch"
metal_source "$W/both" "$W/both.metal"; metal_compile "$W/both.metal" "$W/both.air"
echo "compile gates: PASS"
if [[ "${EB_REALISM_RENDER:-0}" == 1 ]]; then
  (cd "$W/both/native/Phase6731" && EB_APP="Realism Leaf" ./build.sh)
fi
