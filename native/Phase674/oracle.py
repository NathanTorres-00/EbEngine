"""Independent double-precision intersection and camera checks."""
import json,hashlib
import numpy as np
from pathlib import Path
from Scene import scene
base=Path('Results/Cornell')
w=96
i=np.arange(w*w,dtype=np.uint32)
def mix(x):
    x=np.asarray(x,dtype=np.uint32)
    x=(x^(x>>16))*np.uint32(0x7feb352d)
    x=(x^(x>>15))*np.uint32(0x846ca68b)
    return x^(x>>16)
with np.errstate(over='ignore'):
    salt=int(json.loads((base/'strict.json').read_text())['mesh'][:8],16)
    key=mix(i^mix(19)^salt)
    def u(n):return ((mix(key^mix(n))>>9)+.5)/8388608
    d=np.stack([((i%w+u(0))/w-.5)*.68, (.5-(i//w+u(1))/w)*.68, np.ones(len(i))],-1)
d/=np.linalg.norm(d,axis=-1,keepdims=True)
o=np.array([0,1,-3.2])
hits=np.zeros((len(i),4))
for idx,t in enumerate(scene()):
    a,b,c=np.array(t['points'])
    e=b-a;f=c-a
    p=np.cross(d,f)
    det=p@e
    q=np.cross(o-a,e)
    uv=p@(o-a)/det
    v=d@q/det
    dist=(f@q)/det
    valid=(dist>.00002)&(uv>=0)&(v>=0)&(uv+v<=1)&((hits[:,0]==0)|(dist<hits[:,0]))
    hits[valid]=np.stack([dist,uv,v,np.full(len(i),idx+1)],-1)[valid]
metal=np.fromfile(base/'frame-1.bin','<f4').reshape(-1,16)[:,12:]
delta=np.max(abs(hits-metal),axis=0)
print('max hit errors',delta,'ID mismatches',sum(hits[:,3]!=metal[:,3]))
assert delta[3]==0 and max(delta[:3])<.0002
folder=Path('../Phase6731/Results/Capture')
cameras=[]
for f in sorted(folder.glob('scene-*.json')):
    m=json.loads(f.read_text())
    eye,forward,right,up,*_=np.array(m['camera'])
    assert m['tick']==round(m['time']*24) and m['flowByteOffset']==m['tick']*192*256*16
    for (x,y),ray in zip([(0,0),(-1,1),(1,-1)],m['probeDirections']):
        z=np.dot(ray,forward[:3])
        xy=np.array([np.dot(ray,axis[:3])*axis[3]/z for axis in (right,up)])
        assert max(abs(xy-[x,y]))<1e-6
    cameras.append(m)
assert len(cameras)==9
def digest(p):
    h=hashlib.sha256()
    with p.open('rb') as f:
        for b in iter(lambda:f.read(2**22),b''):h.update(b)
    return h.hexdigest()
Path('Evidence/oracle.json').write_text(json.dumps(dict(rays=len(i),maxError=delta.tolist(),snapshot={p.name:digest(p) for p in folder.glob('*.bin')},cameras=cameras),indent=1))
