"""Create or independently verify the review manifest on this Mac. Default is read-only."""
from pathlib import Path
from html.parser import HTMLParser
import hashlib,subprocess,json,sys,math,copy,re
R=Path('Results')
B=Path('../Phase6731/Results')
E=Path('Evidence')
manifest=E/'review-manifest.json'
if not __debug__:raise RuntimeError('Assertions required')
if sys.argv[1:] not in ([],['--freeze']):raise ValueError('Expected --freeze or no arguments')
def load(p):return json.loads(p.read_text())
def sha(p):
 h=hashlib.sha256()
 with p.open('rb') as f:
  for block in iter(lambda:f.read(4194304),b''):h.update(block)
 return h.hexdigest()
def validate(spec,anchor):
 if spec['hashes']!=anchor['hashes']:raise ValueError('different executable or shader')
 for k in anchor['env'].keys()-{'EB_REPS'}:
  if spec['env'][k]!=anchor['env'][k]:raise ValueError(k)
 if set(spec['env'])-set(anchor['env'])-{'EB_SHOT','EB_CLIP','EB_SAMPLES','EB_START'}:raise ValueError('unrecognized setting')
 if spec['options']['insert'] or spec['options']['trace'] or spec['options']['capture_flux']:raise ValueError('instrumented camera')
class Links(HTMLParser):
 def handle_starttag(self,tag,attrs):
  for k,v in attrs:
   if k in ('src','href','poster') and not v.startswith('https://'):
    assert (R/v).is_file(),v
    media.add(R/v)
media=set()
Links().feed((R/'ReviewC.html').read_text())
for name,n in dict(Finalists=120,ForestC=24,LupineC=24,RockC=24,FallsC=24,TroutC=24,FullPair=1440,Evolution=1440,PathStudy=360,RiverStudy=360).items():
 p=R/(name+'.mp4')
 meta=json.loads(subprocess.check_output(['ffprobe','-loglevel','error','-show_streams','-of','json',p]))['streams'][0]
 assert int(meta['nb_frames'])==n and meta['avg_frame_rate']=='24/1'
 media.add(p)
for doc in ('CLAUDE-REVIEW.md','Q508.md','ACCEPTANCE.md'):
 for link in re.findall(r'\]\(([^)]+)\)',Path(doc).read_text()):
  target=Path(link.split('#')[0])
  if target!=manifest:assert target.is_file(),target
anchor=load(B/'FieldC/spec.json')
for category,key,value in [('hashes','eblab','changed'),('env','EB_COUNTS','0'),('options','insert',True),('env','EB_SCALE','1')]:
 bad=copy.deepcopy(anchor)
 bad[category][key]=value
 try:validate(bad,anchor)
 except ValueError:pass
 else:raise AssertionError('negative control accepted')
fixtures=set()
for row in load(E/'finalists.json'):
 folder=B/row['tag']
 spec=load(folder/'spec.json')
 validate(spec,anchor)
 take=load(folder/'take.json')
 assert take['spp']==row['samples']==int(spec['env']['EB_SAMPLES']) and len(take['frames'])==24
 assert spec['env']['EB_CLIP']=='24' and int(spec['env']['EB_SHOT'])==take['shot']
 assert int(spec['env']['EB_START'])+192*take['shot']==row['index'] and take['shot']<=5
 for key,h in spec['hashes'].items():
  if key.endswith('.metal'):assert sha(folder/key)==h
 assert [f['index'] for f in take['frames']]==list(range(row['index'],row['index']+24))
 assert all(f['invalidLinear']==0 and math.isfinite(f['ms']) for f in take['frames'])
 for key in ['take.mp4','spec.json','take.json','render.log']:fixtures.add(folder/key)
for name in ['FieldC','DetailC']+[f'LinearS{i}N{n}' for i in (2,3,4,5,8) for n in (0,7617)]:
 folder=B/name
 spec=load(folder/'spec.json')
 for p in folder.glob('*.metal'):assert sha(p)==spec['hashes'][p.name],p
 if name.startswith('Linear'):
  assert spec['options']['spp']==512 and spec['options']['probe'] and spec['options']['watershed']
  assert spec['options']['seed']==int(name.split('N')[1])
  for f in ('hits.bin','primary.bin','path-320-512.f32','camera.json'):assert (folder/f).is_file()
 fixtures.update(p for p in folder.iterdir() if p.is_file())
for case in ('Fish','LensA','LensB','PhotonFilm','Behind','VeilA','VeilB'):
 fixtures.update(B/case/file for file in ('spec.json','take.mp4','take.json'))
for exe,tag in [('OpticsStudy','FieldC'),('ReferenceStudy','LinearS2N0')]:
 path=B.parent/'build'/(exe+'.app')/'Contents/MacOS/eblab'
 assert sha(path)==load(B/tag/'spec.json')['hashes']['eblab']
 fixtures.add(path)
candidate=B/'filmFieldC1/Results/15'
for entry in load(E/'history.json'):
 movie=Path(entry['source'])
 assert sha(movie)==entry['sha'],movie
 fixtures.update(movie.parent/k for k in ('verified.json','delivery.json'))
assert load(E/'history.json')[3]['sha']==load(E/'filmC.json')['sha']
assert load(candidate.parent.parent/'settings.json')==anchor
assert sha(candidate.parent/'simulation15/flow.bin')==load(E/'paired.json')['flow']==load(E/'filmC.json')['flow']['sha']
for idx in range(8):
 checkpoint=candidate/f'shot{idx}.mp4'
 assert sha(checkpoint)==load(checkpoint.with_suffix('.json'))['sha']
for row in load(E/'SlabValidation.json')['slabs'].values():
 assert not row['mismatches'] and max(row['maxErrors'])<.002
assert sum(len(r['mismatches']) for r in load(E/'Layers.json')['slabs'].values())==4
for device in ('cpu','metal'):
 cases=load(E/f'oidn-{device}.json')['cases']
 assert len(cases)==30 and len({(r['camera'],r['seed'],r['spp']) for r in cases})==30
 for row in cases:
  assert (R/f'OIDN-{device}'/f"{row['camera']}-{row['seed']}-{row['spp']}.f32").stat().st_size==320*180*12
fixtures.update([candidate.parent.parent/'settings.json',candidate.parent/'metrics.json'])
fixtures.update((candidate.parent.parent/'Tools').glob('*.*'))
for folder in (R/'OIDN-cpu',R/'OIDN-metal',R/'Layers',R/'LayersB'):
 assert folder.is_dir()
 fixtures.update(p for p in folder.iterdir() if p.is_file())
for case in ('ForestC','LupineC','RockC','FallsC','TroutC'):
 fixtures.update((B/case).glob('*.metal'))
for case in ('ReleaseE','InsertOn'):
 fixtures.update(B/case/f'shot-{i}.png' for i in (2,3,4,5,8))
fixtures.update(p for p in (R/'Paired').glob('*/*') if p.is_file())
fixtures.add(R/'MetalsB.bin')
for room in ('Cornell','Second'):
 fixtures.update(R/room/name for name in ('frame-4096.bin','strict.json','mesh.bin','Trace.metal'))
for film in ('filmE3','filmFieldC1'):
 app=B/film/'build/EB Valley Lab.app/Contents'
 fixtures.add(app/'MacOS/eblab')
 fixtures.update((app/'Resources').glob('*.metal'))
fixtures.update([R/'HistoryLabels.png',R/'PairTitle.png'])
fixtures.update(R.glob('PathStudy??.png'))
fixtures.update(candidate/p for p in ['delivery.json','run.json','verified.json','solver.json','luma.json'])
fixtures.update(candidate.glob('shot*.json'))
for i in (1,2,3):
 d=B/f'filmE{i}/Results/15'
 assert load(d/'delivery.json')['total']<900
 assert load(d/'verified.json')['sha']==load(d/'delivery.json')['sha']==load(E/'rechecked.json')[i-1]['sha']
 if i!=3:assert sha(d/'River-Valley.mp4')==load(d/'delivery.json')['sha']
 fixtures.update(d/name for name in ['delivery.json','run.json','verified.json'])
for tag in ('Coat','Thin','StoneDiffuse'):
 fixtures.update(R/tag/file for file in ['mesh.bin','frame-512.bin','run.json','Trace.metal'])
for tag in ('CoatCycles','ThinCycles','StoneCycles'):fixtures.add(R/tag/'linear.bin')
for d in (B/'PhotonFilm',B/'Photon2',B/'Photon5'):fixtures.update(d.glob('flux-*.bin'))
for d in (R/'PackedA',):
 for name in ('runs.json','Trace.metal','partial.bin','adaptive.bin','control.bin','fixed-*.bin','mesh.bin'):fixtures.update(d.glob('*/'+name))
for p in ('Behind-VeilA','Behind-VeilB','Fish-LensA','Fish-LensB','LensB-PhotonFilm','InsertOn-DetailC','ReleaseE-FieldC'):
 fixtures.add(B.parent/'Evidence'/(p+'.json'))
for folder in (Path('Valley'),Path('Field'),Path('Media'),B.parent/'Lab',B.parent/'Core',B.parent/'Metal',B.parent/'Repairs',B.parent/'Tools',Path('.')):
 fixtures.update(p for p in folder.iterdir() if p.suffix in ('.py','.swift','.metal','.h','.cpp','.sh'))
fixtures.update(p for p in E.glob('*.json') if p!=manifest)
fixtures.update([R/'ReviewC.html',R/'Review.html',B.parent/'Tools/budgets.json'])
# Resolve equivalent local links before hashing. The production file is verified by review_checks.py.
import os
inputs=sorted(set(Path(os.path.normpath(p)) for p in media|fixtures if p.name!='River-Valley.mp4'))
record={str(p):sha(p) for p in inputs}
result=dict(candidate=hashlib.sha256(json.dumps(anchor,sort_keys=True).encode()).hexdigest(),files=record)
for file in media:
 if file.suffix=='.mp4' and file.name!='River-Valley.mp4':
  subprocess.run(['ffmpeg','-v','error','-threads','3','-xerror','-i',file,'-f','null','-'],check=True)
if sys.argv[1:]==['--freeze']:
 with manifest.open('x') as f:json.dump(result,f,indent=2)
else:
 expected=load(manifest)
 assert expected==result, [k for k in set(record)|set(expected['files']) if record.get(k)!=expected['files'].get(k)]
print('Verified',len(record),'files, candidate',result['candidate'])
