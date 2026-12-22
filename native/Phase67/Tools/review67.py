"""Render local, dependency-free review from saved measurements only."""
from job import *
from statistics import median
import re
stages={'A':'Control replay','B':'Pass timing','C':'Native allocations','D':'Queued submissions','E':'Shared readback','F':'Smaller clusters','G':'Opaque shading','H':'Skip submerged mirror','I':'Fewer samples','I2':'Speed experiment','J':'Selected configuration'}
notes=[
'Original settings in the instrumented build. The separate cold control uses the actual Phase 6.6 executable.',
'Isolate GPU passes. Separate waits perturb throughput, so exclude this diagnostic from the ranking.',
'Do not create MetalFX and its input and output surfaces for native film rendering.',
'Keep the command order and four-sample batches. Allow two submissions to overlap before waiting.',
'Blit into a reusable linear Metal buffer. The synchronous pipe consumes its bytes before the next frame.',
'Reduce each static culling cluster from 96 triangles to 32. Keep this only as part of the measured combination.',
'Compile a static opaque variant without fragment discard. Keep full cutouts on mirrored draws and animated geometry.',
'Skip mirror draws only when the pinhole camera is below every possible water height in the dive. Other frames still refresh the reflection.',
'Lower sample counts for comparison. Look closely at fine foliage and petal edges. Excluded from qualification.',
'A more aggressive sampling cut. Excluded from qualification regardless of speed.',
'Five repetitions of the fastest eligible full-sample combination, followed by full cold exports.']
shots67=['Clouds','Canopy','Branches','Lupine','River','Falls','Flight','Sunset','Trout']
def collect():
    rows={}
    for k,t in stages.items():
        base=results/k
        m=load(base/'timing.json')
        frames=load(base/'screen.json')
        m.update(title=t,note=notes[len(rows)],quality=load(base/'quality.json'),reps=len(frames)//9)
        m['passes']=[{n:round(median(x['passes'][n] for x in frames if x['point']==i),2) for n in frames[0]['passes']} for i in range(9)]
        m['counts']=load(base/'config.json')['settings']['EB_COUNTS']
        rows[k]=m
    runs={}
    for i in range(1,4):
        for t in ['control','candidate']:
            key=t+str(i)
            f=results/key/'Results'
            if not (f/'metrics.json').exists():continue
            data=load(f/'metrics.json')['15']
            d=f/'15'
            ver=load(d/'verified.json')
            run=load(d/'run.json')
            assert ver['decoded']==1440 and ver['sequence'] and not ver['identical']
            assert not run['reusedFlow'] and not any(x['reuse'] for x in run['shots'])
            assert [x['spp'] for x in data['shots']]==[8,8,10,22,10,10,12,9]
            assert run['settings']['EB_SCALE']=='0' and run['settings']['EB_PATHS']=='1'
            if t=='candidate':
                assert run['settings']['EB_OPT']=='7'
                assert run['sources']['eblab']==load(results/'J/config.json')['build']
            data.update(before=run['before'],after=run['after'],sha=ver['sha'],flow=run['flow']['sha'],binary=run['sources']['eblab'])
            runs[key]=data
    return dict(rows=rows,runs=runs,names=shots67,quality=load(results/'motion.json') if (results/'motion.json').exists() else [])
data=collect()
if (results/'repeat.txt').exists():
    vals=[float(x) for x in re.findall(r'All:([0-9.]+)',(results/'repeat.txt').read_text())]
    assert len(vals)==1440
    data['repeat']=dict(mean=sum(vals)/len(vals),minimum=min(vals),frame=vals.index(min(vals)))
if (results/'audit/audit.json').exists():
    data['audit']=load(results/'audit/audit.json')
save(results/'review-data.json',data)
page=(root/'Tools/Review67.html').read_text()
(results/'Review.html').write_text(page.replace('/*EMBED*/',json.dumps(data).replace('</','<\\/')))
print([(k,round(r['seconds'],2)) for k,r in data['runs'].items()])
