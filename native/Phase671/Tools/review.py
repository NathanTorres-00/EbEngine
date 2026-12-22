"""Produce a local, self-contained data view. Media paths stay relative to Results."""
from stages import *
import re
data={'stages':{},'trials':{},'labels':'Clouds Canopy Branches Lupine River Falls Flight Sunset Trout'.split()}
plans={}
for k in stages:
    folder=results/k
    d=load(folder/'timing.json')
    if k!='Base':
        d['quality']=load(folder/'quality.json')
        plans[k]=[load(folder/f'graph-{i}.json') for i in range(9)]
        assert len(d['quality'])==9
        for i,q in enumerate(d['quality']):
            for prefix in ['crop','pair','shot-']+(['diff'] if q['max'] else []):
                assert (folder/f'{prefix}{i}.png').exists()
    if k not in ('Base','Trace'):
        assert (folder/'clip/compare.mp4').exists()
        d['clip']=load(folder/'clip/stats.json')
    data['stages'][k]=d
for i in range(1,4):
    for kind in ('control','graph','pipeline'):
        name=kind+str(i)
        folder=results/name/'Results'
        if not (folder/'metrics.json').exists():continue
        d=load(folder/'metrics.json')['15']
        d['sha']=load(folder/'15/verified.json')['sha']
        record=load(folder/'15/run.json')
        def system(info):
            return dict(swapMB=float(re.search(r'used = ([0-9.]+)M',info['sysctl vm.swapusage'])[1]),
                        freePercent=int(re.search(r'([0-9]+)%',info['memory_pressure -Q'])[1]),
                        ac='AC Power' in info['pmset -g batt'])
        d['system']=[system(record[side]) for side in ('before','after')]
        d['binary']=record['sources']['eblab']
        assert d['binary']==data['stages'][{'control':'Base','graph':'Queue','pipeline':'Pipeline'}[kind]]['build']
        if kind!='control':
            assert record['settings']['EB_GRAPH']==('5' if kind=='pipeline' else '4')
            frames=sum([load(folder/f'15/shot{j}.json')['frames'] for j in range(8)],[])
            if kind=='pipeline':
                d['prepared']=sum(load(folder/f'15/shot{j}.json')['preparedHits'] for j in range(8))
                assert d['prepared']==1432
            d.update(peakPending=max(f['peakPending'] for f in frames),
                     maxSlotWait=max(f['slotWait'] for f in frames),
                     submissions=sum(f['submissions'] for f in frames))
        data['trials'][name]=d
for k in ['motion','preview','recovery','audit','repeat']:
    if (results/f'{k}.json').exists():data[k]=load(results/f'{k}.json')
if '--final' in sys.argv:
    assert len(data['trials'])==9 and len(data['motion'])==6 and data['recovery']['decoded']==1440
    assert data['preview']['nb_read_frames']=='1440'
    data['subTen']={k:d['seconds']<600 for k,d in data['trials'].items()}
    # Preserve the strict test outcome independently of measured control variation.
    data['strictReplay']={i:d for i,d in data['audit'].items() if d['peak']>1}
    controls=[r for r in data['repeat'] if '/control/' in r['left'] and '/control/' in r['right']]
    data['controlPeak779']=max(r['max'] for r in controls)
    data['withinControl779']=max(r['max'] for r in data['repeat'])<=data['controlPeak779']
    assert len(data['audit'])>=16 and len(controls)==10
    print('Strict replay misses',data['strictReplay'],'control peak at 779',data['controlPeak779'])
    assert max(q['max'] for stage in data['stages'].values() for q in stage.get('quality',[]))<=1
    save(root/'Evidence/qualification.json',data)
data['plans']=plans
save(results/'review-data.json',data)
template=(root/'Tools/Review671.html').read_text()
(results/'Review.html').write_text(template.replace('__REPORT__',json.dumps(data,separators=(',',':'))))
print('Published',list(data['trials']))
