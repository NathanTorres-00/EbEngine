"""Replay disjoint sample ranges. No changes to the strict integrator."""
from pathlib import Path
import json,numpy as np
r=Path('Results')
def read(n,tag='Cornell'):
 return np.fromfile(r/tag/f'frame-{n}.bin','<f4').reshape(96,96,16).astype(float)
ref=read(4096,'Second')[:,:,:3]
pilot=read(4)
# Including the pilot, allocate 54 low and 27 high for a mean of 16.
var=np.sqrt(pilot[:,:,4:7].mean(axis=2).clip(0)/3)
rank=var.reshape(12,8,12,8).mean((1,3)).argsort(axis=None).argsort().reshape(12,12)
count=np.where(rank<54,8,np.where(rank>=117,32,16)).repeat(8,0).repeat(8,1)
assert count.mean()==16
fixed=read(16)[:,:,:3]
adaptive=sum(read(i)[:,:,:3]*(count==i)[:,:,None] for i in (8,16,32))
fresh=(adaptive*count[:,:,None]-pilot[:,:,:3]*4)/(count[:,:,None]-4)
def smooth(data):
 ids=pilot[:,:,15]
 acc=np.zeros_like(data)
 w=np.zeros((96,96,1))
 for x in range(-2,3):
  for y in range(-2,3):
   def shift(a):return np.roll(a,(x,y),(0,1))
   valid=(shift(ids)==ids)
   if x:valid[:x if x>0 else 0]=False
   if x<0:valid[x:]=False
   if y>0:valid[:,:y]=False
   if y<0:valid[:,y:]=False
   weight=valid[:,:,None]*np.exp(-.5*(x*x+y*y)-8*((data-shift(data))**2).mean(axis=2,keepdims=True))
   acc+=weight*shift(data)
   w+=weight
 return acc/w
rows={}
panels=[]
for key,a in dict(raw=fixed,filtered=smooth(fixed),adaptive=adaptive,fresh=fresh,reference=ref).items():
 err=a-ref
 rows[key]=dict(rmse=float(np.sqrt((err**2).mean())),bias=float(err.mean()),worstTile=float(np.sqrt((err**2).reshape(12,8,12,8,3).mean((1,3,4))).max()))
 panels.append((a.clip(0)/(1+a.clip(0)))**(1/2.2))
panels.append(np.repeat(count[:,:,None]/32,3,2))
(r/'Reconstruction.ppm').write_bytes(b'P6\n576 96\n255\n'+np.uint8(255*np.concatenate(panels,axis=1)).tobytes())
Path('Evidence/reconstruction.json').write_text(json.dumps(rows,indent=2))
print(rows)
