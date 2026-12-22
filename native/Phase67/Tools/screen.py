"""Native matched frames. Keep every trial in a separate named directory."""
from job import *
import statistics
baseline=load(root/'Tools/budgets.json')['15']
plans={
    'A':(0,baseline),'B':(1,baseline),'C':(2,baseline),
    'D':(3,baseline),'E':(4,baseline),'F':(5,baseline),
    'G':(6,baseline),'H':(7,baseline),
    'I':(7,[6,6,6,18,8,8,9,7]),'I2':(7,[5,5,5,16,7,7,8,6])
}
def screen(name,opt,counts,reps=3):
    folder=results/name
    folder.mkdir()
    settings=dict(EB_OPT=str(opt),EB_COUNTS=','.join(map(str,counts)),EB_SCENE='12',
                  EB_TIER='1',EB_PATHS='1',EB_CULL='1',EB_SCREEN='1',EB_REPS=str(reps),EB_WEATHER='0',EB_SCALE='0')
    save(folder/'config.json',dict(settings=settings,build=sha(exe),shader=sha(resources/'River.metal')))
    sp.run([exe,'study6'],env={**{k:v for k,v in os.environ.items() if not k.startswith('EB_')},**settings},cwd=folder,check=True)
    data=load(folder/'screen.json')
    assert len(data)==reps*9
    def median(i,key):
        return statistics.median(r[key] for r in data if r['point']==i)
    ms=[round(median(i,'wall'),3) for i in range(9)]
    estimate=round(sum(n*t for n,t in zip(shots,ms))/1000,2)
    print(name,'medians',ms,'weighted sample seconds excluding encode and preparation',estimate,flush=True)
    save(folder/'timing.json',dict(ms=ms,weighted=estimate,metal=max(r['metal'] for r in data)))
if __name__=='__main__':
    for key in sys.argv[1:]:
        screen(key,*plans[key],reps=int(os.getenv('REPS',3)))
