#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p Results build
blender=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
for stage in convert maps rig glb; do
    args=(pack)
    if [[ "$stage" == glb ]]; then args=(test); fi
    "$blender" -b -t 4 --factory-startup --disable-autoexec --python-exit-code 1 -P "Tools/$stage.py" -- "${args[@]}"
done
python3 Tools/library.py
swiftc -O -module-cache-path build/modules Tools/Inspect.swift -o build/inspect
build/inspect
python3 Tools/pairs.py
