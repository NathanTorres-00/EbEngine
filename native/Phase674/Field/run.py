from pathlib import Path
import argparse,sys,struct,math,time,subprocess as sp,json,hashlib
from PIL import Image
sys.path.insert(0,'../Phase6731/Tools')
from guard import check
p=argparse.ArgumentParser()
p.add_argument('tag')
for name,val in dict(size=384,spp=128,seed=721,levels=2,depth=4).items():p.add_argument('--'+name,type=int,default=val)
for name,val in dict(moisture=0.,angle=.24,zoom=1.,shutter=0.).items():p.add_argument('--'+name,type=float,default=val)
p.add_argument('--diffuse',action='store_true')
p.add_argument('--calibration',choices=['wet','thin'])
a=p.parse_args()
if a.calibration and (a.moisture or a.diffuse):p.error("calibration uses its own material")
assert a.tag.isalnum() and 0<a.size<=1536 and 0<a.spp<=8192 and 0<=a.levels<=5 and 1<=a.depth<=16
check(.18+3700*4**a.levels*96/2**30+a.size**2*64/2**30)
d=Path('Results')/a.tag
d.mkdir()
py=next(Path('/Applications/Blender.app/Contents/Resources').glob('*/python/bin/python3.13'))
mesh=Path(f'build/rock-{a.levels}.bin')
if not mesh.exists() or mesh.stat().st_mtime<max(Path('Field/mesh.py').stat().st_mtime,Path('../../public/field/stone-body.bin').stat().st_mtime):
 sp.run([py,'Field/mesh.py',str(a.levels),str(mesh)],check=True)
sp.run(['cp','-c',mesh,d/'mesh.bin'],check=True)
for target,src in [('albedo','diff'),('normal','nor_gl')]:
 f=Path('build')/(target+'.rgba')
 jpg=Path('../../public/field/stone-body-'+src+'.jpg')
 if not f.exists() or jpg.stat().st_mtime>f.stat().st_mtime:f.write_bytes(Image.open(jpg).convert('RGBA').resize((1024,1024)).tobytes())
 sp.run(['cp','-c',f,d/f.name],check=True)
headers=Path('Trace.metal').read_text().split('kernel void trace(')[0].replace('#include "Conductor.metal"',Path('Conductor.metal').read_text())
params=''.join(f'#define {k.upper()} ({getattr(a,k):.8f}f)\n' for k in ['angle','zoom','moisture','shutter'])
source=Path('Field/Stone.metal').read_text()
if a.diffuse or a.calibration:
 Image.frombytes('RGBA',(1024,1024),(d/'albedo.rgba').read_bytes()).save(d/'texture.png')
 source=source.replace('k<c.depth','k<=c.depth').replace('bool rock=h.type!=intersection_type::none&&h.distance<t;', 'bool rock=h.type!=intersection_type::none; t=100;').replace('beta*dome(d)','beta*float3(.51,.64,.81)')
 source=source[:source.index('   float3 l=disk')]+'''   if(k==c.depth)break;
   beta*=base;
   d=cosineRay(g,sample1(key,dim+2),sample1(key,dim+3));
   o=p+g*.00005;
'''+source[source.index('  }\n  float3 diff='):]
 if a.calibration:
  params+=f'#define CALIBRATION {1 if a.calibration=="wet" else 2}\n'
  source=source[:source.index('   if(k==c.depth)break;')]+Path('Field/calibration.metal').read_text()+source[source.index('  }\n  float3 diff='):]
(d/'Trace.metal').write_text(headers+params+source)
exe=Path('build/fieldtrace').resolve()
hashes={f.name:hashlib.sha256(f.read_bytes()).hexdigest() for f in [exe,*d.iterdir()]}
t=time.monotonic()
with (d/'log.txt').open('w') as f:sp.run([exe,str(a.size),'0',str(a.spp),str(a.seed),str(a.depth),'1','731'],cwd=d,check=True,stdout=f,stderr=f)
elapsed=time.monotonic()-t
spp,gpu,build,tree,mem=map(float,(d/'log.txt').read_text().splitlines()[-1].split())
data=(d/f'frame-{a.spp}.bin').read_bytes()
assert len(data)==a.size**2*64
pixels=bytearray();hits=0;ids=set();mask=bytearray()
for row in struct.iter_unpack('<16f',data):
 assert row[3]==a.spp and not row[7] and all(map(math.isfinite,row))
 if row[15]:hits+=1;ids.add(int(row[15]))
 mask.append(int(row[13]*255))
 for x in row[:3]:
  x*=1.65
  pixels.append(round(255*(x/(1+x))**(1/2.2)))
assert hits>0 and max(ids)<=mesh.stat().st_size//96
Image.frombytes('RGB',(a.size,a.size),bytes(pixels)).save(d/'display.png')
Image.frombytes('L',(a.size,a.size),bytes(mask)).save(d/'wet.png')
record=dict(options=vars(a),gpuMS=gpu,wall=elapsed,buildMS=build,tree=tree,metal=mem,triangles=mesh.stat().st_size//96,hits=hits,unique=len(ids),hashes=hashes)
(d/'run.json').write_text(json.dumps(record,indent=2))
print(a.tag,round(gpu,2),hits,len(ids),flush=True)
