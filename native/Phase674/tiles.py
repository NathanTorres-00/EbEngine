from pathlib import Path
import subprocess as sp,json,hashlib,statistics,sys,struct,math
root=Path('Results')/sys.argv[1]
assert sys.argv[1].isalnum()
source=Path('main.swift').read_text().split('// Study textures')[0]+Path('Tiles.swift').read_text()
Path('build/tiles.swift').write_text(source)
sp.run('swiftc -O -module-cache-path build/modules build/tiles.swift -o build/tiletrace'.split(),check=True)
root.mkdir()
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
summary=[]
for seed in [19,482,218,531,90]:
 d=root/str(seed)
 d.mkdir()
 fixture=Path('Results/Cornell')
 m=json.loads((fixture/'strict.json').read_text())
 assert sha(fixture/'mesh.bin')==m['mesh'] and sha(fixture/'Trace.metal')==m['shader']
 (d/'mesh.bin').write_bytes((fixture/'mesh.bin').read_bytes())
 shader=(fixture/'Trace.metal').read_text().replace('uint2 xy [[thread_position_in_grid]]){','''device const uint *tiles [[buffer(4)]],uint2 lane [[threadgroup_position_in_grid]],uint2 local [[thread_position_in_threadgroup]]){
 uint side=c.width/8,packedID=tiles[lane.x],t=packedID&65535u;
 uint2 xy=local+8*uint2(t%side,t/side);''')
 shader=shader.replace('s<c.last;', 's<(c.last?c.last:(packedID>>16));')
 (d/'Trace.metal').write_text(shader)
 sp.run(['python3','../Phase6731/Tools/guard.py','.05'],check=True)
 sp.run([Path('build/tiletrace').resolve(),'96','0','16',str(seed),'8','1',str(int(m['mesh'][:8],16))],cwd=d,check=True)
 if seed==19:assert sha(d/'control.bin')==sha(fixture/'frame-16.bin')
 ref=Path('Results', 'Cornell' if seed==482 else 'Second','frame-4096.bin')
 def rgb(p):return [x for i,x in enumerate(memoryview(p.read_bytes()).cast('f')) if i%16<3]
 truth=rgb(ref)
 report=json.loads((d/'runs.json').read_text())
 row=dict(seed=seed,controlSHA=sha(d/'control.bin'),partialSHA=sha(d/'partial.bin'),shader=sha(d/'Trace.metal'))
 for key in ['control','adaptive']:
  records=[r for r in report['passes'] if 'adaptive' in r and r['adaptive']==(key=='adaptive')]
  delta=[x-y for x,y in zip(rgb(d/(key+'.bin')),truth)]
  row[key]={k:statistics.median(r[k] for r in records) for k in ['gpu','pilotGPU','wallMS']}
  row[key].update(rms=math.sqrt(sum(x*x for x in delta)/len(delta)),bias=sum(delta)/len(delta))
 durations={count:statistics.median(r['wallMS'] for r in report['passes'] if r.get('count')==count) for count in (16,18,20,22,24,28)}
 count=min(durations,key=lambda x:abs(durations[x]-row['adaptive']['wallMS']))
 row['closestFixed']=dict(spp=count,wallMS=durations[count],rms=math.sqrt(statistics.mean((x-y)**2 for x,y in zip(rgb(d/f'fixed-{count}.bin'),truth))),curve=durations)
 summary.append(row)
 print(seed,row['control']['rms'],row['adaptive']['rms'])
Path('Evidence/packed.json').write_text(json.dumps(summary,indent=2))
