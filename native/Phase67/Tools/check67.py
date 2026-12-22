"""Verify the sealed six-run qualification, including content and output integrity."""
from job import *
import statistics
data=load(results/'review-data.json')
runs=data['runs']
assert {str(shot['index']) for m in data['quality'] for shot in m['shots']} <= set(data['audit'])
assert len(runs)==6 and len(data['quality'])==3
assert len({m['flow'] for m in runs.values()})==1
assert len(data['rows'])==11
for k,row in data['rows'].items():
    assert len(row['quality'])==9 and len(row['ms'])==9
    for i,m in enumerate(row['quality']):
        for prefix in ['shot-', 'pair', 'crop']+(['diff'] if m['max'] else []):
            assert (results/k/f'{prefix}{i}.png').stat().st_size>0
        if k not in ('I','I2'):
            assert m['max']<=1
assert load(results/'selection.json')['winner']=='H'
for i in range(1,4):
    files=[]
    for label in ('control','candidate'):
        k=label+str(i)
        folder=results/k/'Results/15'
        r=load(folder/'run.json')
        assert not r['reusedFlow'] and not any(x['reuse'] for x in r['shots'])
        assert runs[k]['sha']==sha(folder/'River-Valley.mp4')
        assert runs[k]['seconds']==load(folder/'delivery.json')['total']
        assert load(folder/'verified.json')['decoded']==1440
        assert load(folder/'solver.json')['dryLeaks']==0
        assert all(load(folder/f'shot{j}.json')['scaled']==False for j in range(8))
        if label=='candidate':assert runs[k]['seconds']<600
        files.append(r['sources'])
    for name in files[0]:
        if name not in ('eblab','job.py','River.metal','Visibility.metal','water'):
            assert files[0][name]==files[1][name],name
    m=data['quality'][i-1]
    assert m['frames']==1440 and len(m['shots'])==8
assert load(results/'preview.json')['nb_read_frames']=='1440'
evidence={k:{name:v for name,v in r.items() if name not in ('before','after')} for k,r in runs.items()}
save(root/'Evidence/qualification.json',dict(runs=evidence,quality=data['quality'],stages=data['rows'],audit=data['audit'],repeat=data['repeat']))
print('Verified six exports, 99 comparisons and 4,320 matched frame scores')
