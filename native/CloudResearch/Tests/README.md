# Shared tests

`native/CloudResearch/Tests/run-all.sh` discovers and runs every suite in native/CloudResearch
without editing other folders, prints PASS/FAIL per suite and a summary, and exits with the number
of failed suites.

```sh
native/CloudResearch/Tests/run-all.sh                   # everything
native/CloudResearch/Tests/run-all.sh --quick           # skip suites with a .slow marker file
native/CloudResearch/Tests/run-all.sh --filter Lab --json /tmp/tests.json
```

How to make your suite discoverable (any folder):

1. Python files named `test_*.py`: each directory is run with `python3 -m unittest discover`
   from that directory; if it holds no TestCase, every `test_*.py` there runs as a plain script
   (exit 0 = pass).
2. An executable `run-tests.sh`, `test.sh` or `tests/run.sh` (run from its own directory,
   exit 0 = pass).
3. A `package.json` with a `test` script (`npm test`; skipped with a note when its
   dependencies are not installed).
4. The evidence validator always runs (`Lab/evidence.py validate`).

Put a file named `.slow` next to a suite to exclude it from `--quick`. Each suite is capped at
`SUITE_TIMEOUT` seconds (default 600). `node_modules`, `out`, `build` and `dist` are never searched.

This folder's own suites: `test_metrics.py` (known-answer tests for every metric, including the
ffmpeg film convention on a generated H.264 clip cross-checked against numpy), `test_metrics_hpp.py`
(compiles Lab/metrics.hpp and compares with Python), `test_evidence.py` (validator, baselines,
cross-hardware refusal), `test_dashboard.py` and `test_run_all.py` (this runner on a synthetic tree).

## Round two

- `run-all.sh --regress` appends to `Lab/history.jsonl` and fails when `Lab/regress.py check`
  finds a regression (suite PASS→FAIL, bound exceeded, timing worse than tolerance on the same
  hardware). `EB_REGRESS_HISTORY` points it at another file; `EB_REGRESS_NO_PROBES=1` skips probes.
- New suites: `test_sweep.py` (fake target in `fixtures/`), `test_regress.py`, `test_temporal.py`;
  `test_dashboard.py` covers sequence detection and history entries.
