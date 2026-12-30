#!/bin/bash
# level: 1
# platform: darwin
# description: Compile-check Shaders/Perf candidates (adaptive.metal, invariant/split_frag transforms) with xcrun metal
source "$(dirname "$0")/_common.sh"
need_darwin
out="$EB_STAGE_DIR"
run xcrun -sdk macosx metal -c "$EB_CR/Shaders/Perf/adaptive.metal" -o "$out/adaptive.air"
# Build the same concatenation Renderer.reload() compiles, from the StayCA app copy, base and transformed.
need_app StayCA
res="$P6731/build/StayCA.app/Contents/Resources"
concat() {  # concat OUT [transform...]
  local dest="$1"; shift
  run "$PY" - "$res" "$dest" "$EB_CR/Shaders/Perf" "$@" <<'PY'
import sys
from pathlib import Path
res, dest, lib, names = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3], sys.argv[4:]
sys.path.insert(0, lib)
import variants
m = {p.stem: p.read_text() for p in res.glob("*.metal")}
for n in names:
    f, fn = variants.METAL[n]
    m[f[:-6]] = fn(m[f[:-6]])
river = m["River"].replace('#include "Water.metal"', m["Water"])
src = ("#define CLUSTER_VERTICES 96\n#define TIER 1\n#define STAGE 12\n#define WEATHER 0\n#include <metal_stdlib>\nusing namespace metal;\n"
       + m["Material"] + "\n" + river + "\n" + m["Valley"] + "\n" + m["Transport"] + "\n" + m["Visibility"] + "\n" + m["Study"])
dest.write_text(src)
PY
}
concat "$out/base.metal"
concat "$out/invariant.metal" invariant
concat "$out/split.metal" split_frag
run xcrun -sdk macosx metal -c "$out/base.metal" -o "$out/base.air"
run xcrun -sdk macosx metal -c -fno-fast-math "$out/base.metal" -o "$out/base-safe.air"
run xcrun -sdk macosx metal -c "$out/invariant.metal" -o "$out/invariant.air"
run xcrun -sdk macosx metal -c -DEB_SPLIT_FRAG "$out/split.metal" -o "$out/split.air"
echo '{"stage":"perf/10","compiled":["adaptive","base","base-safe","invariant","split"]}' > "$out/result.json"
