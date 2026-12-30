#!/usr/bin/env bash
# Realism stage 50: LUT atmosphere candidate (Evidence/realism-atmosphere-001).
#   1. CPU validation (C++ + python3/numpy/matplotlib, ~2.5 min on 2 cores)      [hard gates:
#      transmittance LUT max abs error < 0.02; sun 22 deg sky mean relative luminance error vs
#      Monte Carlo < 8%; single-scattering integrator vs Monte Carlo mean < 3%];
#   2. compile-checks Lighting/atmosphere/atmosphere.metal standalone with the macOS Metal
#      compiler                                                                    [hard gate];
#   3. not wired into production: integration (sky()/fog() replacement, distance scale for the
#      ~200 m set) needs a separate change. Visual expectation once wired: zenith less saturated,
#      a brighter, whiter horizon band and a physically shaped sun aureole; distant terrain
#      shifts towards blue by Rayleigh rather than towards a fixed grey-blue mix.
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
W="$OUT/atmosphere"; mkdir -p "$W"
"$REALISM_ROOT/Reference/build.sh"
python3 "$REALISM_ROOT/Lighting/atmosphere/analyze.py" --no-evidence > "$W/atmosphere.json"
python3 - "$W/atmosphere.json" <<'PY'
import json, sys
m = json.load(open(sys.argv[1]))
s22 = [s for s in m["sky"] if abs(s["sun_elevation_deg"] - 22) < 1][0]
ok = (m["transmittance_lut"]["max_abs_error"] < 0.02 and s22["lut_vs_mc_rel_luma"]["mean"] < 0.08
      and s22["single_vs_single_mc_rel_luma"]["mean"] < 0.03)
print("atmosphere gate:", "PASS" if ok else "FAIL")
sys.exit(0 if ok else 1)
PY
require_mac
metal_compile "$REALISM_ROOT/Lighting/atmosphere/atmosphere.metal" "$W/atmosphere.air"
echo "compile gate: PASS"
