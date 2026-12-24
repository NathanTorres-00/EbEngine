"""Bidirectional block reprojection on decoded luma. Diagnostic only."""
import numpy as np, subprocess as sp,json,time
from pathlib import Path
src=Path('../Phase6731/Results')
def frames(tag):
 f=src/tag/'take.mp4'
 assert json.loads(f.with_suffix('.json').read_text())['frames'][0]['index']==660
 raw=sp.check_output(['ffmpeg','-v','error','-i',f,'-vf','scale=960:540:flags=area,format=gray','-f','rawvideo','-'])
 return np.frombuffer(raw,np.uint8).reshape(24,540,960).astype(np.float32)
def align(cur,source):
 # 12x12 blocks. Discard wrapped borders and reject pixel residuals over 10 codes.
 h,w=cur.shape
 best=np.full((h//12,w//12),np.inf)
 result=cur.copy()
 for j in (0,-1,1,-2,2):
  for i in (0,-1,1,-2,2,-3,3):
   a=np.roll(source,(j,i),(0,1))
   cost=np.abs(cur-a).reshape(h//12,12,w//12,12).mean((1,3))
   mask=(cost<best).repeat(12,0).repeat(12,1)
   best=np.minimum(best,cost)
   result[mask]=a[mask]
 result[:3]=cur[:3];result[-3:]=cur[-3:]
 result[:,:3]=cur[:,:3];result[:,-3:]=cur[:,-3:]
 return (result-cur)*np.maximum(0,1-abs(result-cur)/10.)
def stats(a):
 err=a[1:-1]-ref[1:-1]
 return dict(rmse=float(np.sqrt(np.mean(err**2))),p99=float(np.percentile(abs(err),99)),delta=float(np.std(np.diff(err,axis=0))))
raw=frames('FinalLupine')
ref=frames('Lupine44')
start=time.monotonic()
one=raw.copy()
two=raw.copy()
for k in range(1,23):
 d=align(raw[k],raw[k-1])
 one[k]+=d*.5
 two[k]+=(d+align(raw[k],raw[k+1]))/3
rows=dict(cpuSeconds=time.monotonic()-start,raw=stats(raw),causal=stats(one),offline=stats(two))
print(rows)
Path('Evidence/temporal.json').write_text(json.dumps(rows,indent=2))
out=Path('Results/Temporal.mp4')
if not out.exists():
 data=np.concatenate([a[:,72:472,280:680] for a in (raw,one,two,ref)],axis=2)
 sp.run(['ffmpeg','-v','error','-n','-f','rawvideo','-pix_fmt','gray','-s','1600x400','-r','24','-i','-','-c:v','libx264','-pix_fmt','yuv420p','-crf','12',out],input=data.round().astype(np.uint8).tobytes(),check=True)
