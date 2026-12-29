#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
key=$(cat Core/* Tools/water.cpp build/grass_path_2.raw | shasum -a 256 | cut -d' ' -f1)
if [[ -f build/flow.bin && -f build/flow.key && "$(cat build/flow.key)" == "$key" ]] && shasum -a 256 -c build/flow.sha >/dev/null;then
 echo "Reusing validated simulation"
else
 build/water build build/rebuild.bin >build/ledger.json
 mv build/rebuild.bin build/flow.bin
 echo "$key" >build/flow.key
 shasum -a 256 build/flow.bin >build/flow.sha
fi
