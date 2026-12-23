from pathlib import Path
import json
import numpy as np
from Scene import scene
R=Path('Results')
ref=np.fromfile(R/'Second/frame-4096.bin','<f4').reshape(96,96,16)[:,:,:3]
def stats(a,ref):
    d=a-ref
    return dict(mean=a.mean(axis=(0,1)).tolist(),bias=d.mean(axis=(0,1)).tolist(),rmse=float(np.sqrt(np.mean(d*d))),abs95=float(np.percentile(abs(d),95)),abs99=float(np.percentile(abs(d),99)))
def show(name,a):
    pos=np.maximum(0,a)
    out=np.uint8(255*(pos/(1+pos))**(1/2.2))
    (R/(name+'.ppm')).write_bytes(f'P6\n{len(a)} {len(a)}\n255\n'.encode()+out.tobytes())
rows={}
for tag in ['Cornell','Second','Deep','Random','Direct','Beauty','Chrome','Glass','Copper']:
    m=json.loads((R/tag/'strict.json').read_text())
    w=m['width']
    timing=[l.split() for l in (R/tag/'log-0.txt').read_text().splitlines()]
    rows[tag]=[]
    for n,gpu,build,tree,mem,elapsed in timing:
        data=np.fromfile(R/tag/f'frame-{n}.bin','<f4').reshape(w,w,16)
        a=data[:,:,:3]
        r=dict(samples=int(n),gpuMS=float(gpu),buildMS=float(build),tree=int(tree),metal=int(mem),wall=float(elapsed),invalid=int(data[:,:,7].sum()))
        if int(n)>1:r['meanSE']=float(np.sqrt(np.maximum(0,data[:,:,4:7])/((int(n)-1)*int(n))).mean())
        if w==96 and tag!='Second':r.update(stats(a,ref))
        rows[tag].append(r)
        if tag=='Cornell' and n in ('1','16','256'):show(n,a)
    show(tag,a)
    if tag=='Cornell':
        raw=a.copy()
        print('max',a.max())
    print(tag,round(float(a.mean()),5),r.get('rmse'))
if (R/'BlackCycles/rgb.bin').exists():
    c=np.fromfile(R/'BlackCycles/rgb.bin','<f4').reshape(96,96,4)[:,:,:3]
    rows['Cycles']=dict(**stats(c,raw),**json.loads((R/'BlackCycles/metadata.json').read_text()))
    print(rows['Cycles'])
    show('Cycles',c)
    show('Difference',abs(c-raw)*10)
    diff=c-raw
    diff.tofile(R/'signed.bin')
    abs(diff).tofile(R/'absolute.bin')
    y=diff.mean(axis=-1)
    show('Heatmap',np.stack([np.maximum(y,0),np.zeros_like(y),np.maximum(-y,0)],-1)*30)
assert (R/'Restart/frame-256.bin').read_bytes()==(R/'Cornell/frame-256.bin').read_bytes()
Path('Evidence/convergence.json').write_text(json.dumps(rows,indent=1))
