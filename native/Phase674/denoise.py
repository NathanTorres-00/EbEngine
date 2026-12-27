"""Replay native linear proxies with Blender's local OIDN 2 library, RGB only."""
from pathlib import Path
import ctypes as c
import json, statistics, sys, time, hashlib, subprocess
import numpy as np

ROOT=Path('../Phase6731/Results')
LIB=Path('/Applications/Blender.app/Contents/Resources/lib/libOpenImageDenoise.dylib')
lib=c.CDLL(str(LIB))
P,Z,S,I=c.c_void_p,c.c_size_t,c.c_char_p,c.c_int
def api(name,output,*args):
    fn=getattr(lib,'oidn'+name)
    fn.argtypes=args
    fn.restype=output
    return fn
new=api('NewDevice',P,I)
error=api('GetDeviceError',I,P,c.POINTER(S))
commit=api('CommitDevice',None,P)
info=api('GetDeviceInt',I,P,S)
buffer=api('NewBuffer',P,P,Z)
filter_rt=api('NewFilter',P,P,S)
attach=api('SetFilterImage',None,P,S,P,I,Z,Z,Z,Z,Z)
setting=api('SetFilterBool',None,P,S,c.c_bool)
prepare=api('CommitFilter',None,P)
execute=api('ExecuteFilter',None,P)
upload=api('WriteBuffer',None,P,Z,Z,P)
download=api('ReadBuffer',None,P,Z,Z,P)
free=api('ReleaseBuffer',None,P)
close=api('ReleaseFilter',None,P)
release=api('ReleaseDevice',None,P)
def check(device):
    msg=S()
    code=error(device,c.byref(msg))
    if code:raise RuntimeError((code,msg.value))
def read(i,seed,n):
    a=np.fromfile(ROOT/f'LinearS{i}N{seed}'/f'path-320-{n}.f32','<f4').reshape(180,320,4)
    assert np.isfinite(a).all() and (a[:,:,3]==1).all()
    return a[:,:,:3].copy()
def metrics(img,ref):
    delta=img.astype(float)-ref
    grid=np.sqrt((delta**2).reshape(9,20,16,20,3).mean(axis=(1,3,4)))
    row,col=np.unravel_index(grid.argmax(),grid.shape)
    edge=np.linalg.norm(np.diff(ref,axis=1),axis=2)
    strong=edge>np.quantile(edge,.9)
    contrast=np.linalg.norm(np.diff(img,axis=1),axis=2)
    return dict(rms=float(np.sqrt((delta**2).mean())),bias=float(delta.mean()),
                edgeRatio=float(contrast[strong].mean()/edge[strong].mean()),
                worstRMS=float(grid.max()),xy=[int(col*20),int(row*20)])
def run(kind):
    start=time.perf_counter()
    dev=new({'cpu':1,'metal':5}[kind])
    check(dev)
    if not dev:raise RuntimeError('No OIDN device')
    commit(dev)
    check(dev)
    result=dict(backend=kind,version=info(dev,b'version'),librarySHA=hashlib.sha256(LIB.read_bytes()).hexdigest(),cases=[])
    size=180*320*12
    source=buffer(dev,size)
    dest=buffer(dev,size)
    filt=filter_rt(dev,b'RT')
    check(dev)
    for key,buf in [(b'color',source),(b'output',dest)]:
        attach(filt,key,buf,3,320,180,0,0,0) # OIDN_FORMAT_FLOAT3
    setting(filt,b'hdr',True)
    prepare(filt)
    check(dev)
    result['setupMS']=1000*(time.perf_counter()-start)
    def apply(img):
        out=np.full_like(img,np.nan)
        t=time.perf_counter()
        upload(source,0,size,img.ctypes.data)
        execute(filt)
        download(dest,0,size,out.ctypes.data)
        elapsed=1000*(time.perf_counter()-t)
        check(dev)
        assert np.isfinite(out).all()
        return elapsed,out
    result['firstMS']=apply(read(2,0,4))[0]
    output=Path('Results')/('OIDN-'+kind)
    output.mkdir(exist_ok=False)
    for i in [2,3,4,5,8]:
        for seed,other in [(0,7617),(7617,0)]:
            ref=read(i,other,512)
            times={a['spp']:a['gpuMS'] for a in json.loads((ROOT/f'LinearS{i}N{seed}'/'path-320.json').read_text())}
            for n in [4,16,64]:
                img=read(i,seed,n)
                runs=[apply(img) for _ in range(5)]
                ms=statistics.median(t for t,_ in runs)
                out=min(runs,key=lambda r:abs(r[0]-ms))[1]
                out.tofile(output/f'{i}-{seed}-{n}.f32')
                result['cases'].append(dict(camera=i,seed=seed,spp=n,raw=metrics(img,ref),filtered=metrics(out,ref),
                  filterMS=ms,runsMS=[t for t,_ in runs],traceGPUms=times[n],maxRepeatDelta=float(max(np.abs(out-a).max() for _,a in runs))))
    close(filt)
    free(source)
    free(dest)
    release(dev)
    with Path('Evidence/oidn-'+kind+'.json').open('x') as f:json.dump(result,f,indent=2)
    for n in (4,16,64):
        rows=[d for d in result['cases'] if d['spp']==n]
        print(kind,n,*(round(statistics.mean(d[k]['rms'] for d in rows),5) for k in ('raw','filtered')),round(statistics.median(d['filterMS'] for d in rows),2))
if __name__=='__main__':
    if not __debug__:raise RuntimeError('Enable assertions')
    subprocess.run(['python3','../Phase6731/Tools/guard.py','.05'],check=True)
    run(sys.argv[1])
