"""Independent accounting for GPU photon maps. Use the valid interior only."""
import numpy as np,json
from pathlib import Path
R=Path('../Phase6731/Results')
def decode(tag,scale,t):
 a=np.fromfile(R/tag/f'flux-{t}.bin','<u4').reshape(256,256,4).astype(float)/(4096*scale*scale)
 for axis in [0,1]:a=(np.roll(a,1,axis)+2*a+np.roll(a,-1,axis))/4
 return a[44:-44,44:-44]
def rms(a):return float(np.sqrt(np.mean(a*a)))
a,b=decode('Photon2',2,1115),decode('Photon5',5,1115)
clip=np.stack([decode('PhotonFilm',2,i) for i in range(1104,1128)])
assert np.array_equal(clip[11],a) and np.isfinite(clip).all()
rows=[]
for i in range(4):
 p=a[:,:,i];q=b[:,:,i]
 rows.append(dict(depth=.25*(i+1),mean=float(q.mean()),std=float(q.std()),sampleRMS=rms(p-q),motionRMS=rms(np.diff(clip[:,:,:,i],axis=0)),p99=float(np.percentile(abs(p-q),99))))
print(rows)
Path('Evidence/flux.json').write_text(json.dumps(rows,indent=2))
img=np.concatenate([a[:,:,2],b[:,:,2],abs(a[:,:,2]-b[:,:,2])*20,clip[12,:,:,2]],axis=1)
rgb=np.stack([img*.36,img*.58,img*.68],axis=-1)
Path('Results/Flux.ppm').write_bytes(b'P6\n672 168\n255\n'+np.uint8(np.clip(rgb,0,1)*255).tobytes())
