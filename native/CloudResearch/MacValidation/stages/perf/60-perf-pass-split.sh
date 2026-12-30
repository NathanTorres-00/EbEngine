#!/bin/bash
# level: 6
# platform: darwin
# description: Film-mode lupine clips (frames 660-683) at 22/44 spp, default vs constant-colour fragment (EB_SPLIT_FRAG)
# Gives per-sample cost split into vertex+raster+resolve vs fragment shading. Timing only.
source "$(dirname "$0")/_common.sh"
need_darwin; need_app StayCA
split=StayCSplit
if [[ "${EB_DRY_RUN:-0}" != 1 && ! -d "$P6731/build/$split.app" ]]; then
  cp -cR "$P6731/build/StayCA.app" "$P6731/build/$split.app"
  "$PY" "$EB_CR/Shaders/Perf/variants.py" metal "$P6731/build/$split.app" split_frag
  # The define is passed at runtime: prepend it to Valley.metal in the copy.
  sed -i '' '1s/^/#define EB_SPLIT_FRAG 1\n/' "$P6731/build/$split.app/Contents/Resources/Valley.metal"
  codesign --force --sign - "$P6731/build/$split.app"
fi
run bash -c "'$PY' '$PERF_LIB' gate --ac --gpu-idle 10 --disk 4 > '$EB_STAGE_DIR/gate.json'"
for app in StayCA $split StayCA $split; do        # A B A B to expose drift
  for spp in 22 44; do
    tag=$(fresh_tag "Split${spp}")
    run bash -c "'$PY' '$PERF_LIB' clip $tag $app 3 $spp 24 84 >> '$EB_STAGE_DIR/clips.jsonl'"
  done
done
