"""Replay the worst decoded frame of each shot and each cut boundary on both renderers."""
from stages import *
repeat='--repeat' in sys.argv
out=results/('repeat' if repeat else 'audit')
out.mkdir(exist_ok=True)
points=sorted({p['index'] for pair in load(results/'motion.json') for p in pair['shots']}|
              {sum(shots[:i])+delta for i in range(1,8) for delta in [-1,0]}|{0,1439})
if repeat: points=[779]
variants=[('control',previous),('graph',root)]
if repeat:variants=[('control',previous),('queue',root),('graph',root)]
for name,project in variants:
    folder=out/name
    bundle=folder/'Audit.app/Contents'
    (bundle/'MacOS').mkdir(parents=True,exist_ok=True)
    content=project/'build/EB Valley Lab.app/Contents'
    if not (bundle/'Resources').exists():(bundle/'Resources').symlink_to(content/'Resources')
    shutil.copy(content/'Info.plist',bundle)
    runner=bundle/'MacOS/eblab'
    source=(project/'Lab/Film.swift').read_text()
    for old,new in [('[146,96,96,96,96,96,84,60,155]',str(points)),
                    ('id == 8 ? 5 : id','cuts.lastIndex(where: { $0 <= points[id] })!'),
                    ('frame(shotID, points[id],','frame(shotID, points[id]-cuts[shotID],'),
                    ('"shot-"+String(id)+','"shot-"+String(points[id])+')]:
        assert source.count(old)==1
        source=source.replace(old,new)
    if name=='graph':
        source=source.replace('let shotID = cuts.lastIndex',"""
        if id+1 < points.count {
          let future = points[id+1]
          let s = cuts.lastIndex(where: { $0 <= future })!
          r.nextCamera = expedition(s,future-cuts[s])
        } else { r.nextCamera = nil }
        let shotID = cuts.lastIndex""").replace('try writeJSON(records,"screen.json")','precondition(r.preparedHits == points.count-1)')
    (folder/'Audit.swift').write_text(source)
    sp.run(['swiftc','-j','4','-module-cache-path',build/'modules','-O',*[p for p in (project/'Lab').glob('*.swift') if p.name!='Film.swift'],folder/'Audit.swift',project/'build/scene.o','-lc++','-o',runner],check=True)
    settings=dict(environment(4 if name=='queue' else 5),EB_COUNTS=','.join(map(str,baseline)),EB_SCREEN='1',EB_REPS='1',
                  EB_FLOW=str(results/'control1/Results/simulation15/flow.bin'))
    for run in range(4 if repeat else 1):
        sp.run([runner,'study6'],cwd=folder,env=settings,check=True)
        if repeat:
            (folder/'shot-779.png').replace(folder/f'run{run}.png')
if repeat:
    sys.exit(0)
summary={}
for i in points:
    def rgb(k):
        return sp.check_output(['ffmpeg','-loglevel','error','-i',out/k/f'shot-{i}.png','-pix_fmt','rgb24','-f','rawvideo','-'])
    a,b=rgb('control'),rgb('graph')
    assert len(a)==len(b)==3840*2160*3
    peak=channels=0
    for j in range(0,len(a),4096):
        u,v=a[j:j+4096],b[j:j+4096]
        if u!=v:
            delta=[abs(x-y) for x,y in zip(u,v) if x!=y]
            peak=max(peak,max(delta))
            channels+=len(delta)
    summary[i]=dict(peak=peak,channels=channels)
    print(i,summary[i],flush=True)
save(results/'audit.json',summary)
