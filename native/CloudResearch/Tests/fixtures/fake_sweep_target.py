#!/usr/bin/env python3
"""Stand-in for a sweep target (used only by Tests/test_sweep.py).

  fake_sweep_target.py still --spps 2,4 --patterns a --out DIR [--mutate-self] [--break-cli] [--no-cost]
Prints a reference line and one result line per spp with deterministic quality and cost.
"""
import json
import math
import sys
from pathlib import Path

args = sys.argv[1:]
if "--break-cli" in args:
    print("unknown option --patterns", file=sys.stderr)
    sys.exit(2)
opt = lambda k, d=None: args[args.index(k) + 1] if k in args else d  # noqa: E731
if "--mutate-self" in args:
    p = Path(__file__)
    p.write_text(p.read_text() + "\n# mutated\n")
bonus = {"a": 0.0, "b": 1.5, "c": -0.5}
print(json.dumps({"kind": "reference", "spp": 64, "halves_psnr_tm": 30.0}))
for n in map(int, opt("--spps", "1").split(",")):
    for pat in opt("--patterns", "a").split(","):
        rec = {"kind": "result", "pattern": pat, "spp": n, "psnr_tm": round(20 + 10 * math.log10(n) + bonus[pat], 3),
               "rmse": round(1 / n, 4)}
        if "--no-cost" not in args:
            rec["cpu_s"] = round(0.1 * n * (1.2 if pat == "b" else 1.0), 3)
        print(json.dumps(rec))
