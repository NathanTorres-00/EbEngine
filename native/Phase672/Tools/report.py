import statistics,json
from film import load,root,files,digest
from library import validate
validate()
out=root/'Results'
d={k:load(out/(k+'.json')) for k in ['quality','native','motion','preview']}
d.update({k:load(out/'pack'/(k+'.json')) for k in ['rig','static','maps']})
d['glb']=load(out/'glb/metrics.json')
d['masters']=[]
assert len(d['motion'])==3 and int(d['preview']['nb_read_frames'])==1440
for n in range(1,4):
    folder=out/f'film{n}/Results'
    run=load(folder/'15/run.json')
    m=load(folder/'metrics.json')['15']
    v=load(folder/'15/verified.json')
    assert v['decoded']==1440 and v['sequence'] and not v['identical'] and not run['reusedFlow'] and not any(s['reuse'] for s in run['shots'])
    assert all(run['sources'][p.name]==digest(p) for p in files())
    assert digest(folder/'15/River-Valley.mp4')==v['sha']
    old=load(root.parent/f'Phase671/Results/graph{n}/Results/metrics.json')['15']
    d['masters'].append(dict(seconds=m['seconds'],previous=old['seconds'],sha=v['sha'],metal=m['metal'],rss=m['rss'],p95=m['quantiles'][1],thermal=m['thermal'],under900=m['seconds']<900,build=run['sources']['eblab']))
assert d['quality']['stone']==[0] and d['quality']['tree']==[0] and len(d['quality']['rig'])==24 and d['native']['maxPoseMetres']<1e-5
def compare(a,b):
    l,r=[(out/(k+'0.rgba')).read_bytes() for k in (a,b)]
    assert len(l)==len(r)==960*720*4
    changed=[abs(x-y) for x,y in zip(l,r) if x!=y]
    return dict(channels=len(changed),peak=max(changed,default=0),mae=sum(changed)/(960*720*3))
d['glb']['rgb']=compare('stoneNative','stoneGLB')
d['glb']['diffuseEqual']=digest(out/'pack/stone-body-diff.jpg')==digest(out/'glb/stone-body-diff.jpg')
assert d['glb']['diffuseEqual']
rows={}
for key in ['stoneDetailNative','stoneDetailMapped','treeDetailNative','treeDetailMapped','stoneDetailGLB','rigNative']:
    ms=[x for x in d['native']['draws'] if x['key']==key and (x['frame']<0 or key=='rigNative')]
    assert len(ms)==(24 if key=='rigNative' else 9)
    rows[key]=dict(gpu=statistics.median(r['gpuMS'] for r in ms),buffers=ms[0]['buffers'])
d['summary']=rows
d['skin']=statistics.median(d['native']['skinMS'])
(root/'Evidence/qualification.json').write_text(json.dumps(d,indent=2))
template=(root/'Tools/Review.html').read_text()
(out/'Review.html').write_text(template.replace('__DATA__',json.dumps(d)))
print(rows,d['glb'],d['skin'],d['native']['maxPoseMetres'])
