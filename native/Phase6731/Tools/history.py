"""S05. Error of each light-history rule against light recomputed from scratch every frame, per foliage, flower and river shot."""
import sys,json,subprocess as sp,numpy as np
from pathlib import Path
sys.path.insert(0,'../Phase6731A')
from motion import score
def frames(n):
    d=sp.check_output(['ffmpeg','-v','error','-i',f'Results/{n}/take.mp4','-vf','scale=480:270:flags=area,format=gray16le','-f','rawvideo','-'])
    return np.frombuffer(d,'<u2').reshape(24,270,480).astype(float)/257
out=[]
for s,name in ((2,'forest'),(3,'lupine'),(4,'river')):
    ref=frames(f'Indep{s}') # same test as Ref, with an unrelated random sequence
    row=dict(shot=s+1,name=name,reference=round(score(f'Results/Indep{s}/take.mp4')['mean'],2))
    for k in ('Keep','KeepRays','Guard'):
        d=frames(f'{k}{s}')-ref
        # bias: error that persists over the clip. flicker: frame to frame change of the error.
        row[k]=dict(error=round(float(np.abs(d[3:]).mean()),3),p99=round(float(np.percentile(np.abs(d[3:]),99)),2),
          bias=round(float(np.abs(d[3:].mean(0)).mean()),3),flicker=round(float(np.abs(np.diff(d[3:],axis=0)).mean()),3),
          steady=round(score(f'Results/{k}{s}/take.mp4')['mean'],2))
    out.append(row);print(json.dumps(row),flush=True)
Path('Evidence/history.json').write_text(json.dumps(out,indent=1))
