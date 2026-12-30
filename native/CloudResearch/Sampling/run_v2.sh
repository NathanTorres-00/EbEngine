#!/bin/bash
# Full v2 study (about 30-40 min of 2-thread CPU). Outputs in Sampling/out/v2 (ignored).
# Each command is one process under ~10 minutes. Afterwards:
#   python3 native/CloudResearch/Sampling/analyze_v2.py
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
bin="$here/out/lupine_v2"; v2="$here/out/v2"; cores="${CORES:-2,3}"
bash "$here/build.sh" >/dev/null 2>&1
for cfg in lupine forest; do
  for seed in 20261230 7 99; do
    d="$v2/still-$cfg-$seed"; mkdir -p "$d"
    [[ -s "$d/results.jsonl" ]] && continue
    spps=$([[ $cfg == lupine ]] && echo 8,16,22,32,44,64 || echo 6,8,10,13,16)
    taskset -c "$cores" "$bin" still --config $cfg --seed $seed --ref-spp 2048 --spps $spps --out "$d" --threads 2 > "$d/results.tmp"
    mv "$d/results.tmp" "$d/results.jsonl"
  done
done
d="$v2/sequence"; mkdir -p "$d"
for first in 84 96; do
  [[ -s "$d/results-$first.jsonl" ]] && continue
  taskset -c "$cores" "$bin" sequence --seed 20261230 --first $first --frames 12 --ref-spp 512 \
    --variants engine:44,engine:32,prog:32,engine-r2:32,prog:44,engine:16,prog:16@rot,prog:8@rot \
    --out "$d" --threads 2 > "$d/results-$first.tmp"
  mv "$d/results-$first.tmp" "$d/results-$first.jsonl"
done
echo done
