#!/bin/bash
# level: 3
# platform: any
# description: Re-run the CPU fixtures (quick) and compare with the committed cloud evidence
source "$(dirname "$0")/_common.sh"
run bash "$EB_CR/Sampling/build.sh"
run bash "$EB_CR/Reconstruction/build.sh"
run "$EB_CR/Reconstruction/out/disocclusion" --frames 4
run "$EB_CR/Sampling/out/lupine_fixture" --out "$EB_STAGE_DIR" --ref-spp 256 --quick --threads 4
