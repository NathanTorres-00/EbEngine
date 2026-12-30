#!/usr/bin/env bash
# Realism stage 30: aerated waterfall sheet (Evidence/realism-waterfall-sheet-001).
# Patch set: Simulation/waterfall/patches/ridge-core.patch (Core) + Shaders/Look/waterfall-sheet.patch
# (Valley.metal; supersedes ridge-veil.patch, do not apply both). Steps:
#   1. CPU study (needs clang++, python3, numpy, matplotlib; ~3 min for the 256 spp reference on
#      2 cores; set EB_REALISM_QUICK=1 to reuse existing renders)                 [hard gates:
#      candidate falls-region RMSE vs reference below the current port's, candidate share of
#      lateral power below 4 px at most half of the current port's];
#   2. compile-checks the concatenated Metal source with mask 8388544, STAGE 12, alone and
#      together with bubble-lens.patch                                           [hard gate];
#   3. optional (EB_REALISM_RENDER=1): builds "Realism Sheet.app" (EB_CREST, EB_OPTICS; run with
#      EB_VEIL=1) in the temporary tree for side-by-side review of the waterfall shot.
# Expected visual change (intended): no fine vertical strands; a continuous translucent sheet
# near the lip that opens into stretched holes and packets lower down; brightness follows the
# sheet's optical depth (thin edges darker, holes show the cliff). The spray halo of the
# reference needs a volume pass and is NOT in this patch. Judge in motion: the breakup field is
# advected with birth time, so holes must travel down with the water and not flicker.
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
W="$OUT/sheet"; mkdir -p "$W"
"$REALISM_ROOT/Simulation/waterfall/build.sh"
"$REALISM_ROOT/Reference/build.sh"
if [[ "${EB_REALISM_QUICK:-0}" == 1 ]]; then
  python3 "$REALISM_ROOT/Simulation/waterfall/sheet_study.py" --skip-render --no-evidence > "$W/sheet.json"
else
  python3 "$REALISM_ROOT/Simulation/waterfall/sheet_study.py" --no-evidence > "$W/sheet.json"
fi
python3 - "$W/sheet.json" <<'PY'
import json, sys
m = json.load(open(sys.argv[1]))
c, n = m["current"], m["candidate"]
ok = (n["vs_reference_falls"]["rmse_linear"] < c["vs_reference_falls"]["rmse_linear"]
      and n["full_res_lateral_power_share"]["lt4px"] <= 0.5 * c["full_res_lateral_power_share"]["lt4px"])
print("sheet study gate:", "PASS" if ok else "FAIL")
sys.exit(0 if ok else 1)
PY
require_mac
make_tree "$W/tree" "$REALISM_ROOT/Simulation/waterfall/patches/ridge-core.patch" "$REALISM_ROOT/Shaders/Look/waterfall-sheet.patch"
metal_source "$W/tree" "$W/sheet.metal"; metal_compile "$W/sheet.metal" "$W/sheet.air"
make_tree "$W/all" "$REALISM_ROOT/Simulation/waterfall/patches/ridge-core.patch" \
  "$REALISM_ROOT/Shaders/Look/waterfall-sheet.patch" "$REALISM_ROOT/Shaders/Look/bubble-lens.patch"
metal_source "$W/all" "$W/all.metal"; metal_compile "$W/all.metal" "$W/all.air"
clang++ -std=c++17 -O1 -DEB_CREST -DEB_OPTICS -c "$W/tree/native/Phase6731/Core/Scene.cpp" -o "$W/scene.o"
echo "compile gates: PASS"
if [[ "${EB_REALISM_RENDER:-0}" == 1 ]]; then
  (cd "$W/tree/native/Phase6731" && EB_APP="Realism Sheet" ./build.sh)
  echo "Built $W/tree/native/Phase6731/build/Realism Sheet.app; run the waterfall shot with EB_VEIL=1."
fi
