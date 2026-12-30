#!/bin/bash
# EB Engine CloudResearch · Mac validation entry point.
#
#   bash native/CloudResearch/MacValidation/run-validation.sh [options]
#
# Discovers stages/<owner>/NN-*.sh from every owner (perf, realism, lab, ...),
# runs them in order of NN (level = NN / 10), writes structured JSON results
# and stops at the first failure unless --keep-going. Levels:
#   1 compile checks   2 unit tests        3 synthetic fixtures   4 small renders
#   5 4K stills        6 short sequences   7 representative shots 8 full film
# Levels 6-7 need --allow-expensive, level 8 needs --allow-film as well.
#
# Options:
#   --dry-run            syntax-check every stage (bash -n) and run each with
#                        EB_DRY_RUN=1 so it only prints its plan. Works on Linux.
#   --max-level N        run stages up to level N (default 5)
#   --only PATTERN       run stages whose "owner/file" matches the glob PATTERN
#   --allow-expensive    permit levels 6 and 7
#   --allow-film         permit level 8 (also needs --allow-expensive)
#   --keep-going         continue after a failed stage
#   --results DIR        results folder (default MacValidation/results/<UTC stamp>)
#   --list               list discovered stages and exit
#
# Stage contract (see README.md): a stage is a bash script with optional header lines
# (without '# level:', the level is the first digit of NN)
#   # level: N        # platform: darwin|any        # description: ...
# It receives EB_REPO, EB_CR (CloudResearch), EB_STAGE_DIR (its own result
# folder), EB_DRY_RUN (0/1) and EB_PYTHON. Exit 0 = pass, 1 = fail,
# 2 = skipped (missing prerequisite), 3 = threshold not met (a fail that is a
# measurement, not a crash). A stage may write $EB_STAGE_DIR/result.json.
# Stages never edit native/; they build copies (see README.md, Rollback).
set -uo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cr="$(cd "$here/.." && pwd)"
repo="$(cd "$cr/../.." && pwd)"
dry=0 max_level=5 only="" expensive=0 film=0 keep=0 list=0 results=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --dry-run) dry=1 ;;
    --max-level) max_level="$2"; shift ;;
    --only) only="$2"; shift ;;
    --allow-expensive) expensive=1 ;;
    --allow-film) film=1 ;;
    --keep-going) keep=1 ;;
    --results) results="$2"; shift ;;
    --list) list=1 ;;
    -h|--help) sed -n '2,32p' "$0"; exit 0 ;;
    *) echo "unknown option: $1" >&2; exit 64 ;;
  esac
  shift
done
[[ "$max_level" =~ ^[1-8]$ ]] || { echo "--max-level must be 1-8" >&2; exit 64; }
if [[ $film -eq 1 && $expensive -eq 0 ]]; then echo "--allow-film requires --allow-expensive" >&2; exit 64; fi

python="${EB_PYTHON:-python3}"
platform="$(uname -s | tr '[:upper:]' '[:lower:]')"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
results="${results:-$here/results/$stamp}"

# Discover stages: stages/<owner>/NN-*.sh, sorted by NN then owner then name.
mapfile -t stages < <(
  for f in "$here"/stages/*/[0-9][0-9]-*.sh; do
    [[ -f "$f" ]] || continue
    owner="$(basename "$(dirname "$f")")"
    base="$(basename "$f")"
    printf '%s\t%s\t%s\t%s\n' "${base:0:2}" "$owner" "$base" "$f"
  done | sort -t$'\t' -k1,1n -k2,2 -k3,3 | cut -f4
)

header() { sed -n "s/^# $2: *//p" "$1" | head -1; }
json_escape() { "$python" -c 'import json,sys; print(json.dumps(sys.argv[1]))' "$1"; }

if [[ $list -eq 1 ]]; then
  for f in "${stages[@]}"; do
    rel="${f#"$here"/stages/}"
    lv="$(header "$f" level)"; b="$(basename "$f")"
    printf '%-44s level %s  %-6s %s\n' "$rel" "${lv:-${b:0:1}}" "$(header "$f" platform)" "$(header "$f" description)"
  done
  exit 0
fi

mkdir -p "$results"
summary="$results/summary.jsonl"
: > "$summary"
echo "results: $results"
echo "platform: $platform  dry-run: $dry  max-level: $max_level  expensive: $expensive  film: $film"

# Environment snapshot (best effort on macOS; empty on Linux).
{
  echo "{"
  echo "  \"stamp\": \"$stamp\", \"platform\": \"$platform\", \"dry_run\": $dry,"
  echo "  \"git\": $(json_escape "$(git -C "$repo" rev-parse HEAD 2>/dev/null || echo unknown)"),"
  echo "  \"dirty\": $(json_escape "$(git -C "$repo" status --porcelain 2>/dev/null | wc -l | tr -d ' ')"),"
  if [[ "$platform" == darwin ]]; then
    echo "  \"hardware\": $(json_escape "$(sysctl -n machdep.cpu.brand_string 2>/dev/null)"),"
    echo "  \"os\": $(json_escape "$(sw_vers -productVersion 2>/dev/null)"),"
    echo "  \"power\": $(json_escape "$(pmset -g batt 2>/dev/null | head -2)"),"
    echo "  \"thermal\": $(json_escape "$(pmset -g therm 2>/dev/null | tail -3)"),"
    echo "  \"metal_compiler\": $(json_escape "$(xcrun -sdk macosx metal --version 2>/dev/null | head -1)"),"
  fi
  echo "  \"python\": $(json_escape "$("$python" --version 2>&1)")"
  echo "}"
} > "$results/environment.json"

failed=0 ran=0
for f in "${stages[@]}"; do
  rel="${f#"$here"/stages/}"
  [[ -n "$only" && "$rel" != $only ]] && continue
  level="$(header "$f" level)"
  if [[ -z "$level" ]]; then b="$(basename "$f")"; level="${b:0:1}"; fi   # NN-*.sh: level = first digit
  [[ "$level" =~ ^[0-9]$ ]] || level=9
  plat="$(header "$f" platform)"; plat="${plat:-any}"
  name="${rel%.sh}"; dir="$results/${name//\//__}"
  mkdir -p "$dir"
  status="" code=0 t0=$(date +%s)
  if ! bash -n "$f" 2> "$dir/syntax.log"; then
    status="syntax-error"; code=1
  elif (( level > max_level )); then
    status="skipped-level"
  elif (( level >= 6 && expensive == 0 )) && [[ $dry -eq 0 ]]; then
    status="skipped-expensive"
  elif (( level >= 8 && film == 0 )) && [[ $dry -eq 0 ]]; then
    status="skipped-film"
  elif [[ "$plat" == darwin && "$platform" != darwin && $dry -eq 0 ]]; then
    status="skipped-platform"
  else
    echo "== [$level] $rel"
    EB_REPO="$repo" EB_CR="$cr" EB_STAGE_DIR="$dir" EB_DRY_RUN="$dry" EB_PYTHON="$python" \
      bash "$f" > "$dir/stage.log" 2>&1
    code=$?
    case $code in
      0) status="pass" ;; 2) status="skipped-prerequisite" ;; 3) status="threshold-fail" ;; *) status="fail" ;;
    esac
    [[ $dry -eq 1 && "$status" == pass ]] && status="dry-run-ok"
    ran=$((ran + 1))
    tail -5 "$dir/stage.log" | sed 's/^/   /'
  fi
  t1=$(date +%s)
  printf '{"stage":%s,"level":%s,"platform":%s,"status":"%s","exit":%d,"seconds":%d,"log":%s}\n' \
    "$(json_escape "$rel")" "$level" "$(json_escape "$plat")" "$status" "$code" "$((t1 - t0))" \
    "$(json_escape "$dir/stage.log")" >> "$summary"
  echo "   -> $status"
  if [[ "$status" == fail || "$status" == threshold-fail || "$status" == syntax-error ]]; then
    failed=$((failed + 1))
    if [[ $keep -eq 0 ]]; then echo "stopping at first failure (use --keep-going)"; break; fi
  fi
done

"$python" - "$summary" "$results/summary.json" <<'PY'
import json, sys
rows = [json.loads(l) for l in open(sys.argv[1]) if l.strip()]
counts = {}
for r in rows:
    counts[r["status"]] = counts.get(r["status"], 0) + 1
json.dump({"stages": rows, "counts": counts}, open(sys.argv[2], "w"), indent=2)
print("summary:", counts)
PY
echo "ran $ran stage(s), $failed failure(s); see $results/summary.json"
[[ $failed -eq 0 ]]
