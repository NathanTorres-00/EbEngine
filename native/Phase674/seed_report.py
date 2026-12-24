"""Compare independent camera samples in linear space, before tone mapping."""
import json
from pathlib import Path
import numpy as np
root=Path('../Phase6731/Results')
def load(p):return json.loads(p.read_text())
def raw(tag,n):
 a=np.fromfile(root/tag/f'path-512-{n}.f32','<f4').reshape(288,512,4)
 assert np.isfinite(a).all() and (a[:,:,3]==1).all()
 return a[:,:,:3].astype(float)
rows={}
for i,name in zip([2,3,4,5,8],['Forest','Lupine','River','Falls','Trout']):
 tag=f'Zero{i}'
 other=f'Seed{i}'
 a,b=[load(root/t/'camera.json') for t in (tag,other)]
 assert all(a[k]==b[k] for k in a if k!='samples')
 assert load(root/other/'spec.json')['options']['seed']==324508639
 result=[]
 for n in [1,4,16,64]:
  delta=raw(tag,n)-raw(other,n)
  result.append(dict(spp=n,rms=float(np.sqrt(np.mean(delta**2))),bias=delta.mean((0,1)).tolist(),p99=float(np.percentile(abs(delta),99))))
 rows[name]=dict(checkpoints=result,gpu64=load(root/other/'path-512.json')[-1]['gpuMS'])
 print(name,[(x['spp'],round(x['rms'],5)) for x in result])
Path('Evidence/seeds.json').write_text(json.dumps(rows,indent=2))
