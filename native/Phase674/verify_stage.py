"""Read-only cross-checks on rendered evidence, with versioned summary."""
from pathlib import Path
import math,json,hashlib,subprocess as sp,statistics as st
from html.parser import HTMLParser
from PIL import Image
B=Path('../Phase6731/Results')
R=Path('Results')
def read(p):return json.loads(p.read_text())
def dot(a,b):return sum(x*y for x,y in zip(a,b))
def unit(a):return [x/math.sqrt(dot(a,a)) for x in a]
def ray(c,x,y):
 _,f,r,u,*_=c['camera']
 return unit([f[i]+x*r[i]/r[3]+y*u[i]/u[3] for i in range(3)])
def tests(c):
 assert c['version']==1 and c['flowByteOffset']==c['tick']*192*256*16
 assert c['tick']==round(c['time']*24) and c['seedBase']==c['tick']*8
 _,f,r,u,*_=c['camera']
 errors=[]
 for (x,y),v in zip([(0,0),(-1,1),(1,-1)],c['probeDirections']):
  d=ray(c,x,y)
  errors.append(math.dist(d,v))
  plane=[z*c['focus']/dot(d,f) for z in d]
  for axis in (r,u):
   lens=[z*c['apertureRadius'] for z in axis[:3]]
   q=unit([a-b for a,b in zip(plane,lens)])
   hit=[a+z*c['focus']/dot(q,f) for a,z in zip(lens,q)]
   errors.append(math.dist(plane,hit))
 assert max(errors)<1.e-5
 return max(errors)
checks={}
for i in [2,3,4,5,8]:
 a=read(B/'Habitat'/f'scene-{i}.json')
 b=read(B/('RefTrout' if i==8 else f'RefValley{i}')/'camera.json')
 assert all(a[k]==b[k] for k in ['camera','focus','apertureRadius','time','tick','flowByteOffset','route'])
 checks[i]=dict(tick=a['tick'],probeMax=tests(a),insertMax=tests(read(B/'InsertOn'/f'scene-{i}.json')))
hits={}
for t in ['BankIDs','NoBankIDs']:
 x=memoryview((B/t/'path-512-1.f32').read_bytes()).cast('f')
 assert len(x)==512*288*4 and set(x[::4])<={0,1}
 hits[t]=int(sum(x[::4]))
assert hits['BankIDs']>0 and hits['NoBankIDs']==0
assert read(B/'BankIDs/camera.json')==read(B/'NoBankIDs/camera.json')
frames={}
for video in ['Habitat','Water','UVOrbit','Temporal','Inserts']:
 path=R/(video+'.mp4')
 meta=json.loads(sp.check_output(['ffprobe','-loglevel','error','-show_streams','-of','json',path]))['streams'][0]
 frames[video]=int(meta['nb_frames'])
 assert frames[video]==(120 if video=='Inserts' else 144 if video in ('Habitat','Water') else 24) and meta['avg_frame_rate']=='24/1'
 sp.run(['ffmpeg','-v','error','-xerror','-i',path,'-f','null','-'],check=True)
class Audit(HTMLParser):
 def handle_starttag(self,tag,attrs):
  for k,v in attrs:
   if k in ('href','src') and not v.startswith('https://'):assert (R/v).is_file(),v
Audit().feed((R/'Review.html').read_text())
report=dict(camera=checks,scanHits=hits,decoded=frames)
Path('Evidence/stage.json').write_text(json.dumps(report,indent=2))
print(report)
