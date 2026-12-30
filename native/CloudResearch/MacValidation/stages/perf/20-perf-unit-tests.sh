#!/bin/bash
# level: 2
# platform: any
# description: Perf unit tests (geometry shim, model, variants, BVH refit, disocclusion, sampling fixture)
source "$(dirname "$0")/_common.sh"
for t in Architecture/test_model.py Shaders/Perf/test_variants.py Geometry/test_bvh.py \
         Reconstruction/test_disocclusion.py Sampling/test_fixture.py Geometry/test_geometry.py; do
  run "$PY" "$EB_CR/$t"
done
