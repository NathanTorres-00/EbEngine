#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
for name in "$@";do
  while [[ ! -f "Results/$name/run.json" ]]; do sleep 5; done
  python3 Tools/finish.py "$name"
  python3 Tools/verify.py "$name"
done
