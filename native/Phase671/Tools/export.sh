#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p Results
if [[ ! -x "build/EB Valley Lab.app/Contents/MacOS/eblab" ]]; then
  echo 'Build first with bash build.sh' >&2
  exit 1
fi
export EB_GRAPH=4 EB_OPT=7
if [[ "$#" == 0 ]]; then
  name="export-$(date +%Y%m%d-%H%M%S)"
  mkdir "Results/$name"
  mkdir "Results/$name/Results"
  ln -s ../../build "Results/$name/build"
  cp -R Tools "Results/$name/"
elif [[ "$#" == 1 && "$1" =~ ^export-[0-9]{8}-[0-9]{6}$ && -d "Results/$1" ]]; then
  name="$1"
else
  echo 'Expected an existing export-YYYYMMDD-HHMMSS directory name for resume.' >&2
  exit 1
fi
echo "Job directory $PWD/Results/$name"
cd "Results/$name"
caffeinate -i bash Tools/run.sh 15
