from pathlib import Path
import json,numpy as np
rows=[]
for i in (2,4,7):
    data={}
    for tag in ['OldCaps','Grading','Linear']:
        d=np.memmap(f'Results/{tag}/linear-{i}.f16',dtype='<f2',mode='r',shape=(2160,3840,4))
        rgb=d[:,:,:3]
        invalid=int((~np.isfinite(rgb)).sum())
        data[tag]=dict(max=float(rgb.max()),over16=int((rgb>16).sum()),negative=int((rgb<0).sum()),invalid=invalid)
        assert invalid==0
        if tag=='Grading':pre=rgb
        if tag=='Linear':
            diff=np.abs(pre.astype('f4')-rgb.astype('f4'))
            data[tag].update(meanDelta=float(diff.mean()),peakDelta=float(diff.max()),different=int((diff>0).sum()))
    rows.append(dict(point=i,data=data))
    print(i,data,flush=True)
Path('Evidence/linear.json').write_text(json.dumps(rows,indent=2))
