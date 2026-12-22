#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p build/modules
swiftc -module-cache-path build/modules Lab/FrameGraph.swift Tools/GraphTests.swift -o build/graph-tests
build/graph-tests
