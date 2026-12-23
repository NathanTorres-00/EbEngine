"""Compare decoded, matched GI histories against a restart on every frame."""
from pathlib import Path
import subprocess,json
import numpy as np
R=Path('Results')
def frames(n):
    capture=subprocess.Popen(['ffmpeg','-v','error','-i',str(R/n/'take.mp4'),'-vf','scale=320:180:flags=area,format=gray','-f','rawvideo','-'],stdout=subprocess.PIPE)
    data=np.frombuffer(capture.stdout.read(),np.uint8).reshape(24,180,320)
    assert capture.wait()==0
    return data.astype(float)
def audit(a,b,c):
    fresh,old,new=map(frames,[a,b,c])
    rows=[]
    for i in range(24):
        g=np.fromfile(R/c/f'guide-{i}.bin','<f4').reshape(180,320,8)
        assert np.isfinite(g).all()
        valid=g[:,:,4]!=0
        assert (g[:,:,5][valid]>=1).all()
        if not i:assert (g[:,:,5][valid]<=8.00001).all()
        if not i:continue
        rejected=g[:,:,7]==1
        row=dict(frame=i,active=int(valid.sum()),age=float(g[:,:,5][valid].mean()),travel=float(g[:,:,6][valid].mean()))
        for key,mask in [('rejected',valid&rejected),('kept',valid&~rejected)]:
            row[key]=dict(count=int(mask.sum()))
            for tag,source in [('old',old),('new',new)]:
                if mask.any():row[key][tag]=float(np.abs(source[i]-fresh[i])[mask].mean())
        rows.append(row)
    for k in ['rejected','kept']:
        print(k,{j:float(np.mean([x[k][j] for x in rows if j in x[k]])) for j in ['old','new','count']})
    Path(f'Evidence/{c}.json').write_text(json.dumps(rows,indent=2))
audit('History0','History1','History2')
audit('History0','History1','Fresh')
