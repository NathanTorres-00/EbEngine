"""Reconstruct primary hits in float64 and test independent ray seeds on identical geometry."""
from pathlib import Path
import sys,json,hashlib
import numpy as np
B=Path('../Phase6731/Results')
R=Path('Results')
def load(p):return json.loads(p.read_text())
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def check(d,i):
 c=load(d/'camera.json')
 target=load(B/'FieldC'/f'scene-{i}.json')
 assert all(c[key]==target[key] for key in ['camera','apertureRadius','focus','route','time','tick','flowByteOffset'])
 assert c['samples']==512 and c['size']==[320,180]
 raw=np.fromfile(d/'primary.bin','<f4').reshape(180,320,8)
 assert np.isfinite(raw).all()
 hit=raw[:,:,0]>0
 rays=raw[hit].astype(float)
 tri=np.fromfile(d/'hits.bin','<f4').reshape(-1,3,8).astype(float)
 assert len(tri)==len(rays) and np.isfinite(tri).all()
 o,f,r,u=np.asarray(c['camera'][:4])
 yy,xx=np.where(hit)
 q=((xx+.5)/160-1)[:,None]*r[:3]/r[3]+(1-(yy+.5)/90)[:,None]*u[:3]/u[3]+f[:3]
 q/=np.linalg.norm(q,axis=1)[:,None]
 w=np.stack([1-rays[:,2]-rays[:,3],rays[:,2],rays[:,3]],axis=1)
 interp=(tri*w[:,:,None]).sum(axis=1)
 point=o[:3]+rays[:,1:2]*q
 residual=np.linalg.norm(point-interp[:,:3],axis=1)
 attr=np.abs(interp[:,[3,7,4,5]]-rays[:,4:]).max()
 assert residual.max()<.0002 and attr<.0001 and w.min()>-.0001
 # Independent plane solve on each reported triangle, excluding grazing rays.
 n=np.cross(tri[:,1,:3]-tri[:,0,:3],tri[:,2,:3]-tri[:,0,:3])
 dot=(q*n).sum(axis=1)
 stable=np.abs(dot)>.05*np.linalg.norm(n,axis=1)
 dist=((tri[:,0,:3]-o[:3])*n).sum(axis=1)[stable]/dot[stable]
 zerr=abs(dist-rays[stable,1])
 assert np.percentile(zerr,99.9)<.0002
 ids=np.zeros((180,320,3),np.uint8)
 material=np.rint(interp[:,3]).astype(int)
 ids[hit]=((material[:,None]+1)*np.array([79,103,37]))%255
 (R/f'ID{i}.ppm').write_bytes(b'P6\n320 180\n255\n'+ids.tobytes())
 return dict(hits=len(tri),misses=int((~hit).sum()),triangles=len(np.unique(rays[:,0])),maxPointMetres=float(residual.max()),p999DepthMetres=float(np.percentile(zerr,99.9)),maxAttribute=float(attr),testedDepth=int(stable.sum()),hitsSHA=sha(d/'hits.bin'),primarySHA=sha(d/'primary.bin'))
def result(i):
 a,b=[B/f'LinearS{i}N{n}' for n in (0,7617)]
 row=check(a,i)
 other=check(b,i)
 left,right=[np.fromfile(d/'primary.bin','<f4').reshape(-1,8) for d in (a,b)]
 diff=np.flatnonzero((left!=right).any(axis=1))
 row['repeat']=other
 row['repeatDifferences']=[dict(pixel=int(p),a=left[p].tolist(),b=right[p].tolist()) for p in diff]
 row['bitExact']=row['primarySHA']==other['primarySHA'] and row['hitsSHA']==other['hitsSHA']
 # Preserve differing primitive IDs and normals. Separately test depth and material agreement.
 assert np.array_equal(left[:,1],right[:,1]) and np.array_equal(left[:,4],right[:,4])
 def read(d,n):
  arr=np.fromfile(d/f'path-320-{n}.f32','<f4').reshape(180,320,4)
  assert np.isfinite(arr).all() and (arr[:,:,3]==1).all()
  return arr[:,:,:3].astype(float)
 row['errors']=[]
 for n in [1,4,16,64,128,256,512]:
  delta=read(a,n)-read(b,n)
  row['errors'].append(dict(n=n,rms=float(np.sqrt(np.mean(delta**2))),p99=float(np.percentile(abs(delta),99))))
 row['gpuMS']=[load(d/'path-320.json')[-1]['gpuMS'] for d in (a,b)]
 print(i,row['hits'],row['maxPointMetres'],row['errors'][-1])
 return row
if len(sys.argv)>1:print(check(B/'LinearS2N0',2))
else:Path('Evidence/primary.json').write_text(json.dumps({i:result(i) for i in [2,3,4,5,8]},indent=2))
