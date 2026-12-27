"""Recheck the frozen production masters, independently of the new study app."""
from pathlib import Path
import os,sys,json
if not __debug__:raise RuntimeError('Assertions required')
here=Path.cwd()
os.chdir('../Phase6731')
sys.path.insert(0,'Tools')
from qualification import verify
runs=[verify(f'filmE{i}') for i in (1,2,3)]
assert all(r['seconds']<900 and r['frames']==1440 and r['invalidLinear']==0 and r['sources']==runs[0]['sources'] for r in runs)
(here/'Evidence/rechecked.json').write_text(json.dumps(runs,indent=2))
print([r['seconds'] for r in runs])
