#!/usr/bin/env bash
# Realism stage 40: prefiltered lupine petal (Evidence/realism-lupine-001).
# Applies Shaders/Look/lupine-prefilter.patch to a temporary copy of native/Phase6731, then
#   1. builds and self-tests the CPU fixture (Fourier filter error < 2e-3, noise response
#      model error < .03) and re-runs the footprint study                       [hard gates:
#      at 0.23 mm the candidate's relative bias < 0.1% (no change in the hero shot); at 1.8 mm
#      the candidate's mean shift < 1% and its 1-sample error below the current 44-sample error];
#   2. compile-checks the concatenated Metal source (mask 8388544, STAGE 12) with this patch alone
#      and with all realism patches together (ridge-core + waterfall-sheet + bubble-lens + this) [hard gate];
#   3. optional (EB_REALISM_RENDER=1): builds "Realism Lupine.app" for review.
# Expected visual change: none in the lupine macro close-up (footprint below 0.3 mm); distant
# petals in wide shots keep their colour instead of drifting ~10% brighter as the LOD fade
# kicks in, and their ridges/cells fade smoothly without shimmer. Check that dfdx/dfdy do not
# produce seams at petal edges (derivatives are taken once in uniform control flow).
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
W="$OUT/lupine"; mkdir -p "$W"
"$REALISM_ROOT/Reference/build.sh" test
python3 "$REALISM_ROOT/Materials/lupine/analyze.py" --no-evidence > "$W/lupine.json"
python3 - "$W/lupine.json" <<'PY'
import json, sys
m = json.load(open(sys.argv[1]))
rows = {round(r["fw_mm"], 2): r for r in m["footprints"]}
macro, far = rows[0.23], rows[1.8]
ok = (macro["rel_bias_candidate"] < 1e-3 and abs(far["mean_shift_candidate"]) < 0.01
      and far["rel_rmse_candidate_at_1"] < far["rel_rmse_current_at_44"])
print("lupine study gate:", "PASS" if ok else "FAIL")
sys.exit(0 if ok else 1)
PY
require_mac
make_tree "$W/tree" "$REALISM_ROOT/Shaders/Look/lupine-prefilter.patch"
metal_source "$W/tree" "$W/lupine.metal"; metal_compile "$W/lupine.metal" "$W/lupine.air"
make_tree "$W/all" "$REALISM_ROOT/Simulation/waterfall/patches/ridge-core.patch" \
  "$REALISM_ROOT/Shaders/Look/waterfall-sheet.patch" "$REALISM_ROOT/Shaders/Look/bubble-lens.patch" \
  "$REALISM_ROOT/Shaders/Look/lupine-prefilter.patch"
metal_source "$W/all" "$W/all.metal"; metal_compile "$W/all.metal" "$W/all.air"
echo "compile gates: PASS"
if [[ "${EB_REALISM_RENDER:-0}" == 1 ]]; then
  (cd "$W/tree/native/Phase6731" && EB_APP="Realism Lupine" ./build.sh)
  echo "Built $W/tree/native/Phase6731/build/Realism Lupine.app"
fi
