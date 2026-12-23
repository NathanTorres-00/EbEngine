#!/bin/bash
# Render native study frames with the working shaders: look.sh NAME [points] [reps]
set -euo pipefail
cd "$(dirname "$0")/.."
name="$1"; app="build/EB Valley Lab.app/Contents"
python3 Tools/guard.py .25; test ! -e "Results/$name"
cp Metal/*.metal "$app/Resources/"
mkdir -p "Results/$name"; cd "Results/$name"
export EB_SCENE=12 EB_CULL=1 EB_WEATHER=0 EB_SCALE=0 EB_PATHS=1 EB_TIER=1 EB_OPT=7 EB_GRAPH=4
export EB_COUNTS=8,8,10,22,10,10,12,9 EB_SCREEN=1 EB_POINTS="${2:-}" EB_REPS="${3:-1}"
"../../$app/MacOS/eblab" study6
python3 - <<'P'
import json,statistics as st
r=json.load(open('screen.json'));shots=[192]*6+[168,120]
pts=sorted({x['point'] for x in r})
m={p:st.median(x['wall'] for x in r if x['point']==p) for p in pts}
print({p:round(v) for p,v in m.items()})
if len(pts)==9:print('weighted seconds',round(sum(shots[i]*m[i] for i in range(8))/1000,1))
P
