#!/bin/bash
# level: 7
# platform: any
# description: Lab/metrics.py film_metrics must reproduce measurements.json decoded PSNR/SSIM for filmStayA4 (decodes two 60 s 4K films; needs the film masters, not in Git)
set -uo pipefail
CR="${EB_CR:-$(cd "$(dirname "$0")/../../.." && pwd)}"
REPO="${EB_REPO:-$(cd "$CR/../.." && pwd)}"
PY="${EB_PYTHON:-python3}"
OUT="${EB_STAGE_DIR:-$(mktemp -d)}"
REF="$REPO/native/Phase6731/Results/filmFieldC1/Results/15/River-Valley.mp4"
CAND="$REPO/native/Phase6731/Results/filmStayA4/Results/15/River-Valley.mp4"
if [ ! -f "$REF" ] || [ ! -f "$CAND" ]; then echo "skip: film masters not present"; exit 2; fi
command -v ffmpeg >/dev/null || { echo "skip: ffmpeg missing"; exit 2; }
if [ "${EB_DRY_RUN:-0}" = 1 ]; then echo "would run: $PY $CR/Lab/metrics.py film $REF $CAND --frames 1440"; exit 0; fi
"$PY" "$CR/Lab/metrics.py" film "$REF" "$CAND" --frames 1440 > "$OUT/film-a4.json" || exit 1
"$PY" - "$OUT/film-a4.json" "$REPO/native/Phase674/Speed/measurements.json" "$OUT/result.json" <<'PY'
import json, sys
got = json.load(open(sys.argv[1]))
want = json.load(open(sys.argv[2]))["filmStayA4"]["decoded"]
ok = (abs(got["psnr"] - want["psnr"]) < 1e-6 and abs(got["ssim"] - want["ssim"]) < 1e-9
      and got["minimum"] == want["minimum"] and got["frame"] == want["frame"])
json.dump({"got": got, "historical": want, "match": ok}, open(sys.argv[3], "w"), indent=2)
print("match" if ok else "MISMATCH", got, want)
sys.exit(0 if ok else 3)
PY
