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
p.add_argument('--watershed',action='store_true')
p.add_argument('--flux',type=int,choices=range(1,7))
p.add_argument('--capture-flux',action='store_true')
p.add_argument('--botany',action='store_true')
p.add_argument('--settle',action='store_true')
p.add_argument('--insert',action='store_true')
p.add_argument('--scan',action='store_true')
p.add_argument('--path',type=int,choices=range(8))
p.add_argument('--width',type=int,default=512)
p.add_argument('--spp',type=int,default=8)
p.add_argument('--probe',action='store_true')
p.add_argument('--seed',type=int,default=0)
p.add_argument('--sustain',type=int,default=0)
p.add_argument('--ids',action='store_true')
p.add_argument('--snapshot',action='store_true')
p.add_argument('--repair',action='store_true')
p.add_argument('--trace',action='store_true')
p.add_argument('--first',type=int)
a=p.parse_args()
if app.parent.resolve()==(build/"Release.app").resolve() and (a.path is not None or a.scan or a.insert or a.features>=131072):p.error("Use WaterStudy for the new shaders")
if os.getenv("EB_APP")=="WaterStudy" and not a.features&131072:p.error("WaterStudy requires camera-facing bubbles")
if a.ids and a.watershed:p.error("select one path mode")
if not 0<=a.seed<2**32 or (a.seed and not a.watershed):p.error("seed requires --watershed and uint32")
if a.sustain and (a.path is None or not 1<=a.sustain<=192 or a.spp!=1 or a.first is None or a.first<0 or a.first+a.sustain>shots[a.path]): p.error("sustain needs --path --spp 1 and a valid --first")
if not a.tag.isalnum():p.error('alphanumeric tag required')
if a.probe and (a.path is None or a.width>1024 or a.sustain):p.error("probe requires a path still up to 1024 pixels")
if (a.probe or a.spp>64) and os.getenv('EB_APP')!='ReferenceStudy':p.error("ReferenceStudy required")
check(.4+1.5*a.snapshot+.65*a.diagnostic+(a.width**2*9/16*240/2**30 if a.path is not None else 0))
folder=results/a.tag;folder.mkdir()
counts=list(map(int,a.counts.split(',')))
assert len(counts)==8 and min(counts)>0
env=dict({k:v for k,v in os.environ.items() if not k.startswith('EB_')},EB_HISTORY=str(a.history),EB_DIAGNOSTIC=str(int(a.diagnostic)),EB_SNAPSHOT=str(int(a.snapshot)),EB_MSAA=str(a.msaa),EB_GRAPH='4',EB_SCENE='12',EB_WEATHER='0',EB_CULL=str(a.cull),EB_OPT='7',EB_TIER='1',EB_SCALE='0',EB_PATHS='1',EB_BATCH=str(a.batch),EB_PENDING=str(a.pending),EB_REPS=str(a.reps),EB_SCREEN='1',EB_POINTS=a.points,EB_COUNTS=a.counts,EB_TRACE=str(int(a.trace)))
if a.capture_flux and not a.flux:p.error("capture requires --flux")
if a.flux:
    a.features|=4194304
    env['EB_FLUX']=str(a.flux)
    if a.capture_flux:env['EB_FLUX_CAPTURE']='1'
elif a.features&4194304:p.error("flux feature requires --flux")
if a.botany:env['EB_BOTANY']='1'
if a.features & 7340032 or a.settle or a.botany:
    if os.getenv("EB_APP") not in ("OpticsStudy","ReferenceStudy") or not a.features&131072:p.error("optics requires OpticsStudy and crest geometry")
    if a.features&1048576:env['EB_LENS']='1'
    if a.features&2097152:env['EB_VEIL']='1'
    if a.settle:env['EB_SETTLE']='1'
if a.insert:env['EB_INSERT']='1'
if a.scan:env['EB_SCAN']='1'
if a.path is not None:
    frame=a.first if a.first is not None else [146,96,96,96,96,96,84,60][a.path]
    assert 0<=frame<shots[a.path] and 320<=a.width<=4096 and 1<=a.spp<=2048 and a.clip is None
    if a.probe:env["EB_PROBE"]="1"
    env.update(EB_SUSTAIN=str(a.sustain),EB_PATH_SHOT=str(a.path),EB_PATH_FRAME=str(frame))
if a.clip is not None:
    env.update(EB_SHOT=str(a.clip),EB_CLIP='24',EB_SAMPLES=str(counts[a.clip]))
    if a.first is not None:env.update(EB_START=str(a.first))
for f in (root/'Metal').glob('*.metal'):
    source=(root/'Repairs'/f.name if a.repair and f.name=='Material.metal' else f).read_text()
    if f.name=='Valley.metal' and a.flux:
        source=(root.parent/'Phase674/Valley/Photons.metal').read_text()+'\n'+source
    if f.name=='Transport.metal':
        source=source.replace('#include "Reference.metal"',(root.parent/'Phase674/Valley/Reference.metal').read_text() if a.watershed else '')
        if a.probe:source+='\n'+(root.parent/'Phase674/Valley/Primary.metal').read_text()
    if f.name=='River.metal':
        source=f'#define STUDY_SEED {a.seed}u\n#define STUDY_WATERSHED {int(a.watershed)}\n#define STUDY_IDS {int(a.ids)}\n#define EXPOSURE {a.exposure}\n#define EB_FEATURES {a.features}\n#define EB_AO {a.ao}\n#define EB_VOLUME {a.volume}\n#define EB_SPRAY {a.spray}\n'+source
    (resources/f.name).write_text(source)
    (folder/f.name).write_text(source)
save(folder/'spec.json',dict(options=vars(a),env={k:v for k,v in env.items() if k.startswith('EB_')},hashes={x.name:sha(x) for x in [exe,*resources.glob('*.metal')]}))
with (folder/'render.log').open('w') as log:
    args=['valleypath',str(a.width),str(a.spp),'0'] if a.path is not None else ['film' if a.clip is not None else 'study6']
    sp.run([exe,*args],cwd=folder,env=env,stdout=log,stderr=sp.STDOUT,check=True)
print(a.tag,'done',flush=True)
