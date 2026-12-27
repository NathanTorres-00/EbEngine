"""Verify one cold candidate without modifying production files."""
from pathlib import Path
import json,os,sys
if not __debug__:raise RuntimeError('Assertions required')
here=Path.cwd()
os.chdir('../Phase6731')
sys.path.insert(0,'Tools')
from qualification import verify
def read(path):return json.loads(path.read_text())
root=Path('Results/filmFieldC1')
result=verify(root.name)
spec=read(Path('Results/FieldC/spec.json'))
run=read(root/'Results/15/run.json')
assert read(root/'settings.json')==spec
assert all(result['sources'][k]==h for k,h in spec['hashes'].items())
assert run['settings']['EB_CLIP']=='0'
for k in run['settings'].keys()-{'EB_CLIP'}:
 assert run['settings'][k]==spec['env'][k],k
for i in range(8):
 report=read(root/f'Results/15/shot{i}.json')
 assert not report['scaled'] and report['spp']==int(spec['env']['EB_COUNTS'].split(',')[i])
assert read(root/'Results/15/verified.json')['sequence']
assert read(root/'Results/15/solver.json')['dryLeaks']==0
assert result['frames']==1440 and result['invalidLinear']==0
result.update(under900=result['seconds']<900,coldRuns=1,review='pending',settings=run['settings'])
(here/'Evidence/filmC.json').write_text(json.dumps(result,indent=2))
print(result['seconds'],result['margin'],result['thermal'],result['metal'])
