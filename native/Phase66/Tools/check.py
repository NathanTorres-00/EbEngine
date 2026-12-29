from job import load,results,save,sha,root
from statistics import mean
import subprocess as sp
prev=root.parent/'Phase65/Results'
delivery=load(results/'15/verified.json')
base=load(prev/'15/verified.json')
for folder,verified in [(prev,base),(results,delivery)]:
    assert verified['sha']==sha(folder/'15/River-Valley.mp4')
    assert verified['sequence'] and not verified['identical']
    assert verified['decoded']==1440 and verified['stream']['r_frame_rate']=='24/1'
    assert verified['stream']['duration']=='60.000000'
    assert not load(folder/'15/run.json')['reusedFlow']
assert load(prev.parent/'Tools/budgets.json')['15']==load(root/'Tools/budgets.json')['15']
assert load(results/'15/run.json')['settings']['EB_PATHS']=='1'
assert load(results/'15/run.json')['settings']['EB_SCALE']=='0'
for i in range(8):
    meta=load(results/f'15/shot{i}.json')
    assert meta['spp']==load(prev/f'15/shot{i}.json')['spp']
    assert not meta['scaled']
    for path in [prev/f'test15/shot-{i}.png',results/f'test15/shot-{i}.png',results/f'test15/off-{i}.png']:
        assert path.exists() and path.stat().st_size>10000
assert load(results/'15/solver.json')['dryLeaks']==0
print('Verified cold runs, samples, settings and movie hashes')
