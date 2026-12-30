#!/usr/bin/env bash
# Realism stage 20: bubble lens and ring candidate (Evidence/realism-bubble-002; round one: -001).
# Applies Shaders/Look/bubble-lens-2.patch (supersedes bubble-lens.patch: adds the wide
# off-screen exit estimate that fixes the close-up core) to a temporary copy of native/Phase6731, then
#   1. re-runs the CPU study (C++ fixture + python3/numpy/matplotlib)              [hard gates:
#      candidate core G/R within 3% of exact, current below 75% of exact, candidate and
#      valleyfix in-bubble RMSE below 0.7x the current shaders; candidate2 core luminance
#      within 5% of exact in both the scene and the close-up];
#   2. compile-checks the concatenated Metal source with mask 8388544, STAGE 12     [hard gate];
#   3. optional (EB_REALISM_RENDER=1): builds "Realism Bubble.app" in the temporary tree for
#      a side-by-side review of the underwater bubble shot against Study C.
# Expected visual change (intended): bubble cores take the same blue-green haze as the water
# around them instead of a dark brownish disc; the upper rim mirrors the bright surface, the
# lower rim the bed. Check in motion that the core does not shimmer more than Study C
# (the 4-tap footprint filter is kept) and that bubbles under 2 px radius still fade out.
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
W="$OUT/bubble"; mkdir -p "$W"
"$REALISM_ROOT/Reference/build.sh" test
python3 -m unittest discover -s "$REALISM_ROOT/Materials/bubble" -p "test_bubble_study.py"
require_mac
make_tree "$W/tree" "$REALISM_ROOT/Shaders/Look/bubble-lens-2.patch"
metal_source "$W/tree" "$W/bubble.metal"; metal_compile "$W/bubble.metal" "$W/bubble.air"
# Both patches together (ridge + bubble) must also compile.
make_tree "$W/both" "$REALISM_ROOT/Shaders/Look/ridge-veil.patch" "$REALISM_ROOT/Shaders/Look/bubble-lens-2.patch"
metal_source "$W/both" "$W/both.metal"; metal_compile "$W/both.metal" "$W/both.air"
echo "compile gates: PASS"
if [[ "${EB_REALISM_RENDER:-0}" == 1 ]]; then
  (cd "$W/tree/native/Phase6731" && EB_APP="Realism Bubble" ./build.sh)
  echo "Built $W/tree/native/Phase6731/build/Realism Bubble.app (EB_LENS=1 for the isolated bubble path)."
fi
