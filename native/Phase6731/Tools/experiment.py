"""One isolated study per name. Keeps inputs and raw evidence together."""
from job import *
from guard import check
app=build/(os.getenv("EB_APP","Candidate")+".app")/"Contents"; exe=app/"MacOS/eblab"; resources=app/"Resources"
import argparse
p=argparse.ArgumentParser()
p.add_argument('tag')
p.add_argument('--points',default='0,1,2,3,4,5,6,7,8')
p.add_argument('--reps',type=int,default=1)
p.add_argument('--msaa',type=int,choices=[1,2],default=1)
p.add_argument('--clip',type=int)
p.add_argument('--counts',default='8,8,10,22,10,10,12,9')
p.add_argument('--batch',type=int,default=2)
p.add_argument('--pending',type=int,default=3)
p.add_argument('--cull',type=int,default=1)
p.add_argument('--ao',type=int,default=4)
p.add_argument('--volume',type=int,default=5)
p.add_argument('--spray',type=int,default=6)
p.add_argument('--features',type=int,default=0)
p.add_argument('--history',type=int,choices=[0,1,2],default=1)
p.add_argument('--diagnostic',action='store_true')
p.add_argument('--exposure',type=float,default=2.1)
p.add_argument('--snapshot',action='store_true')
p.add_argument('--repair',action='store_true')
p.add_argument('--trace',action='store_true')
p.add_argument('--first',type=int)
a=p.parse_args()
if not a.tag.isalnum():p.error('alphanumeric tag required')
check(.4+1.5*a.snapshot+.65*a.diagnostic)
folder=results/a.tag;folder.mkdir()
counts=list(map(int,a.counts.split(',')))
assert len(counts)==8 and min(counts)>0
env=dict({k:v for k,v in os.environ.items() if not k.startswith('EB_')},EB_HISTORY=str(a.history),EB_DIAGNOSTIC=str(int(a.diagnostic)),EB_SNAPSHOT=str(int(a.snapshot)),EB_MSAA=str(a.msaa),EB_GRAPH='4',EB_SCENE='12',EB_WEATHER='0',EB_CULL=str(a.cull),EB_OPT='7',EB_TIER='1',EB_SCALE='0',EB_PATHS='1',EB_BATCH=str(a.batch),EB_PENDING=str(a.pending),EB_REPS=str(a.reps),EB_SCREEN='1',EB_POINTS=a.points,EB_COUNTS=a.counts,EB_TRACE=str(int(a.trace)))
if a.clip is not None:
    env.update(EB_SHOT=str(a.clip),EB_CLIP='24',EB_SAMPLES=str(counts[a.clip]))
    if a.first is not None:env.update(EB_START=str(a.first))
for f in (root/'Metal').glob('*.metal'):
    source=(root/'Repairs'/f.name if a.repair and f.name=='Material.metal' else f).read_text()
    if f.name=='River.metal':
        source=f'#define EXPOSURE {a.exposure}\n#define EB_FEATURES {a.features}\n#define EB_AO {a.ao}\n#define EB_VOLUME {a.volume}\n#define EB_SPRAY {a.spray}\n'+source
    (resources/f.name).write_text(source)
    (folder/f.name).write_text(source)
save(folder/'spec.json',dict(options=vars(a),env={k:v for k,v in env.items() if k.startswith('EB_')},hashes={x.name:sha(x) for x in [exe,*resources.glob('*.metal')]}))
with (folder/'render.log').open('w') as log:
    sp.run([exe,'film' if a.clip is not None else 'study6'],cwd=folder,env=env,stdout=log,stderr=sp.STDOUT,check=True)
print(a.tag,'done',flush=True)
