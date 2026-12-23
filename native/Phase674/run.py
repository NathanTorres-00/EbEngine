import argparse,sys,struct,subprocess,json,hashlib,time,array,math
from pathlib import Path
from Scene import scene
sys.path.insert(0,'../Phase6731/Tools')
from guard import check
p=argparse.ArgumentParser(allow_abbrev=False)
p.add_argument('name')
p.add_argument('--kind',choices=['diffuse','glass','mirror','metal'],default='diffuse')
p.add_argument('--width',type=int,default=128)
p.add_argument('--depth',type=int,default=8)
p.add_argument('--seed',type=int,default=19)
p.add_argument('--bsdf',action='store_true')
p.add_argument('--samples',type=int,default=256)
p.add_argument('--resume',type=int,default=0)
a=p.parse_args()
if not (a.name.isalnum() and 0<a.width<=512 and 0<a.depth<=32 and 0<=a.resume<a.samples<=65536 and 0<=a.seed<2**32):p.error('invalid configuration')
check(.1+17*a.width*a.width*64/2**30)
base=Path('Results')/a.name
def sha(data):return hashlib.sha256(data).hexdigest()
mesh=b''.join(struct.pack('<8f',*v,t['mode'],*t['rgb'],0) for t in scene(a.kind) for v in t['points'])
shader=Path('Trace.metal').read_bytes().replace(b'#include "Conductor.metal"',Path('Conductor.metal').read_bytes())
exe=Path('build/ebtrace').resolve()
meta=dict(version=1,kind=a.kind,width=a.width,depth=a.depth,seed=a.seed,mis=not a.bsdf,mesh=sha(mesh),shader=sha(shader),app=sha(exe.read_bytes()),linear='Rec.709',history=False,denoise=False,clamp=None)
if not a.resume:
 base.mkdir()
 (base/'mesh.bin').write_bytes(mesh)
 (base/'Trace.metal').write_bytes(shader)
 (base/'strict.json').write_text(json.dumps(meta,indent=2))
else:
 if json.loads((base/'strict.json').read_text())!=meta or (base/'mesh.bin').read_bytes()!=mesh or (base/'Trace.metal').read_bytes()!=shader:raise ValueError('stale inputs')
 if sha((base/f'frame-{a.resume}.bin').read_bytes())!=(base/f'{a.resume}.sha').read_text():raise ValueError('damaged checkpoint')
start=time.monotonic()
with (base/f'log-{a.resume}.txt').open('x') as log:
 proc=subprocess.Popen([exe,*map(str,[a.width,a.resume,a.samples,a.seed,a.depth,int(not a.bsdf),int(meta['mesh'][:8],16)])],cwd=base,stdout=subprocess.PIPE,text=True)
 for line in proc.stdout:
  n=int(line.split()[0])
  data=(base/f'frame-{n}.bin').read_bytes()
  f=memoryview(data).cast('f')
  if len(f)!=a.width*a.width*16 or not all(math.isfinite(x) for x in f) or any(f[7::16]) or any(x!=n for x in f[3::16]):raise ValueError('invalid radiance or missing pixels')
  (base/f'{n}.sha').write_text(sha(data))
  print(line.strip(),time.monotonic()-start,file=log,flush=True)
 if proc.wait():raise RuntimeError('Metal failure')
print(a.name,line.strip(),flush=True)
