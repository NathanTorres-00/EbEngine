#!/usr/bin/env bash
# Shared helpers for the realism MacValidation stages (sourced, not run).
# Nothing here edits native/Phase6731: patches are applied to a temporary copy.
set -euo pipefail
REALISM_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"   # native/CloudResearch
REPO_ROOT="$(cd "$REALISM_ROOT/../.." && pwd)"
OUT="${EB_VALIDATION_OUT:-$REALISM_ROOT/Experiments/realism/out/macvalidation}/realism"
mkdir -p "$OUT"

# make_tree DEST PATCH... : copy native/Phase6731 to DEST and apply patches (-p1, repo-relative).
make_tree() {
  local dest="$1"; shift
  rm -rf "$dest"; mkdir -p "$dest/native"
  cp -R "$REPO_ROOT/native/Phase6731" "$dest/native/Phase6731"
  rm -rf "$dest/native/Phase6731/build" "$dest/native/Phase6731/Results"
  local p
  for p in "$@"; do (cd "$dest" && patch -p1 -s --dry-run -i "$p" && patch -p1 -s -i "$p"); done
}

# metal_source TREE OUT.metal FEATURES STAGE : concatenate shaders exactly as
# Lab/Renderer.swift reload() does, with the Study C feature mask.
metal_source() {
  local m="$1/native/Phase6731/Metal" out="$2" features="${3:-8388544}" stage="${4:-12}"
  {
    printf '#define CLUSTER_VERTICES 192\n#define TIER 1\n#define STAGE %s\n#define WEATHER 0\n' "$stage"
    printf '#define EB_FEATURES %s\n#define EB_AO 4\n#define EB_VOLUME 5\n#define EB_SPRAY 6\n' "$features"
    printf '#include <metal_stdlib>\nusing namespace metal;\n'
    cat "$m/Material.metal"; echo
    python3 - "$m" <<'PY'
import sys, pathlib
m = pathlib.Path(sys.argv[1])
print((m / "River.metal").read_text().replace('#include "Water.metal"', (m / "Water.metal").read_text()))
PY
    cat "$m/Valley.metal"; echo; cat "$m/Transport.metal"; echo; cat "$m/Visibility.metal"; echo; cat "$m/Study.metal"
  } > "$out"
}

# metal_compile SRC.metal AIR : compile-check with the macOS Metal compiler.
metal_compile() {
  xcrun -sdk macosx metal -std=macos-metal2.4 -c "$1" -o "$2"
}

require_mac() {
  if [[ "$(uname)" != "Darwin" ]] || ! xcrun -sdk macosx -f metal >/dev/null 2>&1; then
    echo "SKIP: needs macOS with the Metal toolchain (xcrun metal)"; exit 0
  fi
}
