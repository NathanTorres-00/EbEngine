"""Split the strict bounce loop into one dispatch per depth for a matched work experiment."""
from pathlib import Path
import json, subprocess as sp,sys,struct
R=Path('Results')
def generate(shader):
 start,body=shader.split('  for(uint k=0;k<=c.depth;k++){')
 bounce,end=body.split('  float3 diff=')
 assert bounce.rstrip().endswith('o=p;\n  }')
 bounce=bounce.rstrip()[:-1]
 src=start.replace('kernel void trace','''struct State {float3 o,d,throughput,L,direct;float prev;uint inside;};
kernel void trace''').replace('uint2 xy [[thread_position_in_grid]]','''device State *states [[buffer(4)]],device uint *active [[buffer(5)]],
 device uint *next [[buffer(6)]],device atomic_uint *counts [[buffer(7)]],
 constant uint &k [[buffer(8)]],uint slot [[thread_position_in_grid]]''').replace('uint i=xy.x+xy.y*c.width;', '''if(k && slot>=atomic_load_explicit(counts+k,memory_order_relaxed))return;
 uint i=k?active[slot]:slot;
 uint2 xy=uint2(i%c.width,i/c.width);''')+'''
  if(k){State a=states[i];o=a.o;d=a.d;throughput=a.throughput;L=a.L;direct=a.direct;prev=a.prev;inside=a.inside!=0;}
  bool alive=false;
  do {'''+bounce+'''
   alive=true;
  }while(false);
  if(alive){
   states[i]=State{o,d,throughput,L,direct,prev,uint(inside)};
   next[atomic_fetch_add_explicit(counts+k+1,1u,memory_order_relaxed)]=i;
   out[i]=r;
   return;
  }
  float3 diff='''+end
 return src
host=Path('main.swift').read_text().split('// Study textures')[0]+Path('Wave.swift').read_text()
Path('build/wave.swift').write_text(host)
sp.run('swiftc -O -module-cache-path build/modules build/wave.swift -o build/wavetrace'.split(),check=True)
if len(sys.argv)==1:sys.exit()
sp.run(['python3','../Phase6731/Tools/guard.py','.1'],check=True)
out=R/sys.argv[1]
out.mkdir()
records={}
for tag in ('Cornell','Glass','Copper'):
 base=R/tag
 m=json.loads((base/'strict.json').read_text())
 assert m['mis']
 src=generate((base/'Trace.metal').read_text())
 folder=out/tag
 folder.mkdir()
 (folder/'Trace.metal').write_text(src)
 (folder/'mesh.bin').write_bytes((base/'mesh.bin').read_bytes())
 cmd=[Path('build/wavetrace').resolve(),str(m['width']),'0','16',str(m['seed']),str(m['depth']),'1',str(int(m['mesh'][:8],16))]
 log=sp.check_output(cmd,cwd=folder,text=True)
 def data(f):return memoryview((f/'frame-16.bin').read_bytes()).cast('f')
 a,b=data(folder),data(base)
 assert len(a)==len(b) and all(n==16 for n in a[3::16]) and not any(a[7::16])
 err=max(abs(x-y) for i,(x,y) in enumerate(zip(a,b)) if i%16<3)
 records[tag]=dict(waveMS=float(log.split()[0]),raysByDepth=list(map(int,log.split()[1:])),maxRGB=err,originalMS=float(next(l.split()[1] for l in (base/'log-0.txt').read_text().splitlines() if l.startswith('16 '))))
 print(tag,records[tag])
Path('Evidence/wave.json').write_text(json.dumps(records,indent=2))
