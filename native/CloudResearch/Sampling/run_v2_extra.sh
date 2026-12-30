#!/bin/bash
# Extra spp points (26, 36, 40) against the existing v2 lupine references (--reuse-ref).
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; bin="$here/out/lupine_v2"; cores="${CORES:-2,3}"
for seed in 20261230 7 99; do
  d="$here/out/v2/still-lupine-$seed"
  [[ -s "$d/results-extra.jsonl" ]] && continue
  taskset -c "$cores" "$bin" still --reuse-ref --config lupine --seed $seed --spps 26,36,40 \
    --patterns engine,prog,engine-r2,engine-halton,prog-r2 --out "$d" --threads 2 > "$d/results-extra.tmp"
  mv "$d/results-extra.tmp" "$d/results-extra.jsonl"
done
echo extradone
