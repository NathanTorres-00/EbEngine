"""Stage controls are separate executables. Every frame retains the same native sample counts."""
from job import *
from statistics import median
baseline=load(root/'Tools/budgets.json')['15']
previous=root.parent/'Phase67'
control=previous/'build/EB Valley Lab.app/Contents/MacOS/eblab'
stages={'Base':0,'Graph':1,'Depth':2,'Writer':3,'Queue':4,'Trace':3,'Pipeline':5}
def environment(level):
    clean={k:v for k,v in os.environ.items() if not k.startswith('EB_')}
    return dict(clean,EB_SCENE='12',EB_CULL='1',EB_WEATHER='0',EB_SCALE='0',EB_PATHS='1',
                EB_TIER='1',EB_OPT='7',EB_GRAPH=str(level))
def study(key):
    level=stages[key]
    binary=exe if level else control
    directory=results/key
    directory.mkdir()
    reps=3 if key=='Trace' else 5
    env=dict(environment(level),EB_COUNTS=','.join(map(str,baseline)),EB_SCREEN='1',
             EB_REPS=str(reps),EB_TRACE=str(int(key=='Trace')))
    sp.run([binary,'study6'],cwd=directory,env=env,check=True)
    records=load(directory/'screen.json')
    assert len(records)==9*reps
    def med(i,k):return median(r[k] for r in records if r['point']==i)
    timing=[med(i,'wall') for i in range(9)]
    summary=dict(build=sha(binary),seconds=sum(n*t for n,t in zip(shots,timing))/1000,
                 ms=timing,metal=max(r['metal'] for r in records),reps=reps)
    if level:
        summary.update(memoryless=records[0]['transient'],surface=records[0]['surfaces'],
                       maxPending=max(x['peakPending'] for x in records))
        assert summary['maxPending']<= (3 if level>=4 else 2)
        if key=='Trace':
            summary['passes']=[{k:median(r['passes'][k] for r in records if r['point']==i)
                                for k in records[i]['passes']} for i in range(9)]
    save(directory/'timing.json',summary)
    print('AGENT_LOOP_WAKE_stage',key,round(summary['seconds'],2),summary['metal'],flush=True)
def clip(key):
    level=stages[key]
    folder=results/key/'clip'
    folder.mkdir()
    env=dict(environment(level),EB_SHOT='5',EB_SHIFT='0',EB_SAMPLES='10',EB_CLIP='24')
    t=clock()
    sp.run([exe,'film'],cwd=folder,env=env,check=True)
    elapsed=clock()-t
    d=load(folder/'take.json')
    assert [f['index'] for f in d['frames']]==list(range(1044,1068))
    assert d['spp']==10 and not d['scaled']
    assert d['outputSlots']==(2 if level>=3 else 1)
    if level==5: assert d['preparedHits']==23
    t=sum(f['ms'] for f in d['frames'])
    save(folder/'stats.json',dict(elapsed=elapsed,prepared=d.get('preparedHits',0),animation=d.get('animationBytes'),framesMS=t/24,writer=d['writerBytes'],
          meanPipe=sum(f['pipe'] for f in d['frames'])/24,
          backpressure=max(f['slotWait'] for f in d['frames'])))
    print('Clip',key,round(t/24,2),round(elapsed,2),flush=True)
if __name__=='__main__':
    for key in sys.argv[1:]:
        if key.startswith('clip-'):clip(key[5:])
        else:study(key)
