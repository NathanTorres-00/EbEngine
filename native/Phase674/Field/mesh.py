"""Expand the packed 6.7.2 scan, with a seamless metric detail displacement."""
from pathlib import Path
import sys
import numpy as np
b=Path('../../public/field/stone-body.bin').read_bytes()
nv=int.from_bytes(b[:4],'little')
v=np.frombuffer(b,'<f4',nv*8,4).reshape(-1,8)
faces=np.frombuffer(b,'<u4',offset=4+nv*32).reshape(-1,3)
assert faces.max()<nv
mesh=v[faces]
for _ in range(int(sys.argv[1])):
 a,b,c=mesh.transpose(1,0,2)
 u,v,w=(a+b)*.5,(b+c)*.5,(c+a)*.5
 mesh=np.stack([a,u,w,u,b,v,w,v,c,u,v,w],axis=1).reshape(-1,3,8)
points=mesh.reshape(-1,8)
pos=points[:,:3].copy()
n=points[:,3:6]
n/=np.maximum(1.e-8,np.linalg.norm(n,axis=1)[:,None])
if int(sys.argv[1]):
 x,y,z=pos.T
 height=.005*np.sin(62*x+38*y)*np.sin(52*z-27*x)+.0018*np.sin(157*y+111*x+95*z)
 pos+=height[:,None]*pos/np.maximum(1.e-6,np.linalg.norm(pos,axis=1)[:,None])
np.column_stack((pos,points[:,6],n,points[:,7])).astype('<f4').tofile(sys.argv[2])
