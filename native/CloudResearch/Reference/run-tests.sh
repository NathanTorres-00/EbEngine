#!/bin/sh
# Realism agent test entry point (discovered by Tests/run-all.sh): builds the
# reference renderer and fixtures and runs their C++ tests.
set -e
cd "$(dirname "$0")"
./build.sh test
