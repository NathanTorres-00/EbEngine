"""Refuse invalid strict input and protect resumed state before GPU dispatch."""
from pathlib import Path
import json,subprocess,sys,hashlib
base=Path('Results')
def reject(*args,reason):
    run=subprocess.run([sys.executable,'-B','run.py',*args],capture_output=True,text=True)
    if run.returncode==0 or reason not in run.stderr:raise AssertionError(run.stderr)
for flag in ['--history','--denoise','--clamp','--cache']:
    reject('Forbidden',flag,reason='unrecognized arguments')
reject('Regression','--width','96','--resume','128','--seed','99',reason='stale inputs')
p=base/'Broken'
p.mkdir()
for f in ['mesh.bin','strict.json','Trace.metal','128.sha']:
    (p/f).write_bytes((base/'Regression'/f).read_bytes())
(p/'frame-128.bin').write_bytes(b'incomplete')
reject('Broken','--width','96','--resume','128',reason='damaged checkpoint')
print('Rejected four forbidden controls, changed seed and incomplete checkpoint')
