#!/usr/bin/env bash
# level: 3
# platform: any
# description: 80-camera: CPU gates plus Metal compile check (compile step skips off macOS)
# Realism stage 80: cinematography (Evidence/realism-camera-001).
#   1. CPU audit gates: Simulation/camera/test_camera.py (port, derivatives, smootherstep lowers the
#      Dive jerk, thin-lens ratio, exposure analysis)                                  [hard gates];
#   2. exposure across cuts on a finished film (needs a 1,440-frame film made on the Mac, e.g. by
#      Tools/series.sh): set EB_FILM=/path/film.mp4. Reports per-cut jumps in stops of log-average
#      luminance; the gate fails if any cut jumps more than EB_MAX_STOPS (default 1.5) — review
#      which jumps are intended (Dive goes under water) before acting on it;
#   3. compile check of Simulation/camera/expedition-smooth.patch: applies it to a temporary copy
#      and runs the app build (Tools/compile.sh) there                                   [hard gate].
# Expected change with the patch: Dive's descent and the EB_INSERT Dew focus pull ease in and out
# without a visible kick; the EB_INSERT Branches walk-in stops bobbing with the ground texture.
source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
W="$OUT/camera"; mkdir -p "$W"
"$REALISM_ROOT/Simulation/terrain/build.sh" >/dev/null
python3 -m unittest discover -s "$REALISM_ROOT/Simulation/camera" -p "test_camera.py"
python3 "$REALISM_ROOT/Simulation/camera/camera_audit.py" --no-evidence > "$W/audit.json"
if [[ -n "${EB_FILM:-}" ]]; then
  python3 "$REALISM_ROOT/Simulation/camera/exposure_cuts.py" "$EB_FILM" --out "$W/exposure.json"
  python3 - "$W/exposure.json" "${EB_MAX_STOPS:-1.5}" <<'PY'
import json, sys
m = json.load(open(sys.argv[1])); lim = float(sys.argv[2])
for c in m["cuts"]: print(f'{c["cut"]:>18}: {c["jump_stops"]:+.2f} stops')
print("exposure gate:", "PASS" if m["max_abs_cut_jump_stops"] <= lim else "FAIL (review: some jumps are intended)")
sys.exit(0 if m["max_abs_cut_jump_stops"] <= lim else 1)
PY
else
  echo "SKIP exposure: set EB_FILM to a finished 1,440-frame film"
fi
require_mac
make_tree "$W/tree" "$REALISM_ROOT/Simulation/camera/expedition-smooth.patch"
(cd "$W/tree/native/Phase6731" && EB_APP="Realism Camera" Tools/compile.sh)
echo "compile gate: PASS"
