#!/usr/bin/env bash
# Discover and run every test suite under native/CloudResearch and summarize pass/fail.
#
# Conventions discovered (any agent's folder; nothing is edited):
#   1. Python files named test_*.py -> unittest discovery per directory, or run as scripts when
#      they hold no TestCase
#   2. Executable scripts named run-tests.sh or test.sh (or tests/run.sh) -> run from their directory
#   3. A package.json with a "test" script (Workspace/ etc.) -> npm test in that directory,
#      skipped when it needs node_modules that are not installed
#   4. The evidence validator (Lab/evidence.py validate)
# Skipped paths: node_modules, out, build, dist, .git, __pycache__.
#
# Usage: native/CloudResearch/Tests/run-all.sh [--quick] [--json report.json] [--filter substring] [--regress]
#   --quick skips suites marked slow (a file named .slow next to them).
#   --regress appends an entry (suites, live probes, tracked evidence metrics) to Lab/history.jsonl
#     via Lab/regress.py and compares it with the previous entry on the same hardware; a
#     regression counts as one more failed suite. EB_REGRESS_HISTORY overrides the history file.
# Each suite is capped at ${SUITE_TIMEOUT:-600} seconds. Exit code: number of failed suites (max 125).
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "${EB_TEST_ROOT:-$HERE/..}" && pwd)"   # EB_TEST_ROOT is for the runner's own test
QUICK=0
REGRESS=0
JSON=""
FILTER=""
while [ $# -gt 0 ]; do
  case "$1" in
    --quick) QUICK=1 ;;
    --json) JSON="$2"; shift ;;
    --filter) FILTER="$2"; shift ;;
    --regress) REGRESS=1 ;;
    -h|--help) sed -n '2,18p' "$0"; exit 0 ;;
    *) echo "unknown option $1" >&2; exit 2 ;;
  esac
  shift
done
TIMEOUT="${SUITE_TIMEOUT:-600}"
LOGDIR="$(mktemp -d)"
trap 'rm -rf "$LOGDIR"' EXIT
if [ "$REGRESS" = 1 ] && [ -z "$JSON" ]; then JSON="$LOGDIR/report.json"; fi
PRUNE=( -name node_modules -o -name out -o -name build -o -name dist -o -name .git -o -name __pycache__ )

names=(); results=(); times=(); logs=()
run_suite() {   # name dir command...
  local name="$1" dir="$2"; shift 2
  if [ -n "$FILTER" ] && [[ "$name" != *"$FILTER"* ]]; then return; fi
  if [ "$QUICK" = 1 ] && [ -e "$dir/.slow" ]; then
    names+=("$name"); results+=("SKIP"); times+=("0"); logs+=(""); return
  fi
  local log="$LOGDIR/${#names[@]}.log" start end status
  start=$(date +%s.%N)
  ( cd "$dir" && timeout "$TIMEOUT" "$@" ) >"$log" 2>&1
  status=$?
  end=$(date +%s.%N)
  names+=("$name"); times+=("$(awk -v a="$start" -v b="$end" 'BEGIN{printf "%.1f", b-a}')"); logs+=("$log")
  if [ $status -eq 0 ]; then results+=("PASS"); elif [ $status -eq 124 ]; then results+=("TIMEOUT"); else results+=("FAIL"); fi
  printf '%-8s %6ss  %s\n' "${results[-1]}" "${times[-1]}" "$name"
}

# 1. Python test directories: unittest discovery; when it finds no TestCase (exit 5), each
#    test_*.py is run as a plain script instead (exit 0 = pass), so assert-style scripts count.
py_suite() {
  python3 -m unittest discover -s . -p 'test_*.py' -t .
  local s=$?
  [ $s -ne 5 ] && return $s
  echo "(no unittest cases: running test_*.py as scripts)"
  local f rc=0
  for f in test_*.py; do echo "== python3 $f"; python3 "$f" || rc=1; done
  return $rc
}
export -f py_suite
while IFS= read -r d; do
  rel="${d#$ROOT/}"
  run_suite "python:$rel" "$d" bash -c py_suite
done < <(find "$ROOT" \( "${PRUNE[@]}" \) -prune -o -type f -name 'test_*.py' -printf '%h\n' | sort -u)

# 2. Script suites
while IFS= read -r f; do
  [ "$f" = "$HERE/run-all.sh" ] && continue
  rel="${f#$ROOT/}"
  run_suite "script:$rel" "$(dirname "$f")" "./$(basename "$f")"
done < <(find "$ROOT" \( "${PRUNE[@]}" \) -prune -o -type f -perm -u+x \( -name run-tests.sh -o -name test.sh -o -path '*/tests/run.sh' \) -print | sort)

# 3. npm suites
while IFS= read -r p; do
  d="$(dirname "$p")"; rel="${d#$ROOT/}"
  if python3 -c 'import json,sys; sys.exit(0 if "test" in json.load(open(sys.argv[1])).get("scripts",{}) else 1)' "$p"; then
    if python3 -c 'import json,sys; j=json.load(open(sys.argv[1])); sys.exit(0 if (j.get("dependencies") or j.get("devDependencies")) else 1)' "$p" && [ ! -d "$d/node_modules" ]; then
      [ -z "$FILTER" ] || [[ "npm:$rel" == *"$FILTER"* ]] || continue
      names+=("npm:$rel (node_modules missing: run npm install there)"); results+=("SKIP"); times+=("0"); logs+=("")
      printf '%-8s %6ss  %s\n' SKIP 0 "npm:$rel (node_modules missing)"
      continue
    fi
    run_suite "npm:$rel" "$d" npm test --silent
  fi
done < <(find "$ROOT" \( "${PRUNE[@]}" \) -prune -o -type f -name package.json -print | sort)

# 4. Evidence validator
[ -f "$ROOT/Lab/evidence.py" ] && run_suite "evidence:validate" "$ROOT" python3 Lab/evidence.py validate

pass=0; fail=0; skip=0
for i in "${!names[@]}"; do
  case "${results[$i]}" in PASS) pass=$((pass+1));; SKIP) skip=$((skip+1));; *) fail=$((fail+1));; esac
done
echo "----"
echo "suites: ${#names[@]}  pass: $pass  fail: $fail  skip: $skip"
for i in "${!names[@]}"; do
  if [ "${results[$i]}" = FAIL ] || [ "${results[$i]}" = TIMEOUT ]; then
    echo "==== ${results[$i]}: ${names[$i]} (last 25 lines)"
    tail -n 25 "${logs[$i]}"
  fi
done
if [ -n "$JSON" ]; then
  {
    printf '{"generated": "%s", "pass": %d, "fail": %d, "skip": %d, "suites": [' "$(date -u +%FT%TZ)" $pass $fail $skip
    for i in "${!names[@]}"; do
      [ "$i" -gt 0 ] && printf ','
      printf '{"name": %s, "result": "%s", "seconds": %s}' \
        "$(python3 -c 'import json,sys;print(json.dumps(sys.argv[1]))' "${names[$i]}")" "${results[$i]}" "${times[$i]}"
    done
    printf ']}\n'
  } > "$JSON"
fi
if [ "$REGRESS" = 1 ]; then
  echo "---- regression tracking"
  if python3 "$HERE/../Lab/regress.py" record --suites "$JSON" --check ${EB_REGRESS_NO_PROBES:+--no-probes}; then :; else fail=$((fail+1)); fi
fi
[ $fail -gt 125 ] && fail=125
exit $fail
