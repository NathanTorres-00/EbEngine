#!/usr/bin/env bash
# level: 3
# platform: any
# description: 60-falls-volume: CPU gates plus Metal compile check (compile step skips off macOS)
# Realism stage 60: volume pass for the falls and spray (Evidence/realism-falls-volume-001).
#   1. CPU gates (C++ + python3/numpy; ~1 min): furnace test of the diffusion model (uniform
#      surroundings must give 1.0 within 1e-3) and the fixture test in
#      Simulation/waterfall/test_volume.py (volume pass closer to the reference than the
#      raster candidate, octave model darker than the diffusion model)              [hard gates];
#   2. compile-checks Shaders/Look/falls-volume.metal standalone with the macOS Metal compiler
#      (never compiled in the cloud)                                                 [hard gate];
#   3. not wired into production. Integration needs (a) a GPU density kernel built from the
#      Cascade/Life flow (port of sheet_model.h over ridge-core.patch), (b) the four kernels per
#      frame, (c) fallsMarch in the resolve with the cutout sheet removed. Measure the kernels'
#      GPU time with Metal counters on the waterfall shot (requires-apple-silicon); the cloud
#      operation counts are in the evidence. Expected look: a soft, white-blue aerated sheet
#      whose brightness falls off towards its thick centre, no vertical fibres, a faint spray
#      fringe at the banks and the pool line.
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
W="$OUT/falls-volume"; mkdir -p "$W"
"$REALISM_ROOT/Reference/build.sh"
python3 -m unittest discover -s "$REALISM_ROOT/Simulation/waterfall" -p "test_volume.py"
require_mac
metal_compile "$REALISM_ROOT/Shaders/Look/falls-volume.metal" "$W/falls-volume.air"
echo "compile gate: PASS"
