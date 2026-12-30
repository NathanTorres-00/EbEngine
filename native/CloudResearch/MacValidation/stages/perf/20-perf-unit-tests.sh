#!/bin/bash
# level: 2
# platform: any
# description: Perf unit tests (model, delivery model, variants, BVH, disocclusion, temporal, sampling v1/v2, water, strict gate, geometry shim)
source "$(dirname "$0")/_common.sh"
for t in Architecture/test_model.py Architecture/test_delivery_model.py Shaders/Perf/test_variants.py Geometry/test_bvh.py \
         Reconstruction/test_disocclusion.py Reconstruction/test_temporal.py Sampling/test_fixture.py Sampling/test_v2.py \
         MacValidation/stages/perf/lib/test_strict.py Benchmarks/water/test_water.py Geometry/test_geometry.py; do
  run "$PY" "$EB_CR/$t"
done
