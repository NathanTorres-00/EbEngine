"""R08/09. Isolated single-bounce lighting and closed dielectric validation."""
import json, math, statistics as stats, struct, subprocess as sp, sys
from pathlib import Path

def execute(path):
    sp.run(['python3','../Phase6731/Tools/guard.py','.08'],check=True)
    path.mkdir()
    core=Path('Trace.metal').read_text().split('kernel void trace(')[0].replace('#include "Conductor.metal"',Path('Conductor.metal').read_text())
    dielectric=Path('../Phase6731/Metal/Transport.metal').read_text().split('float dielectric(')[1].split('float ball(')[0]
    (path/'tests.metal').write_text(core+'float dielectric('+dielectric+Path('Interfaces.metal').read_text()+Path('LabChecks.metal').read_text())
    sp.run('swiftc -O -module-cache-path build/modules LabChecks.swift -o build/opticprobeLayers'.split(),check=True)
    sp.run(['build/opticprobeLayers',path],check=True)

def fresnel(n,m,c):
    q=1-(n/m)**2*(1-c*c)
    if q<=0:return 1
    t=math.sqrt(q)
    return .5*(((n*c-m*t)/(n*c+m*t))**2+((n*t-m*c)/(n*t+m*c))**2)

def expected(k,c):
    if k==2:
        t=math.sqrt(max(0,1-1.333**2*(1-c*c)))
        return [1,1,1,fresnel(1.333,1,c),t or -c,1.333**2 if t else 1,0,11 if t else 20]
    if k in (3,4,5):return [1,1,1,0 if k==3 else 1,c,1,0,{3:9,4:29,5:39}[k]]
    if k==6:return [1,1,1,fresnel(1,1.333,c),-c,1,0,10]
    if k==7:return [1,1,1,0,c,1,0,21]
    ext=1.333 if k==1 else 1
    water=math.sqrt(1-(ext/1.333)**2*(1-c*c)) if k==8 else 1
    glass=math.sqrt(1-(ext/1.5)**2*(1-c*c))
    prev=1.333 if k in (1,8) else 1
    T=(1-fresnel(1.5,prev,glass))**2
    if k==8:T*=(1-fresnel(1,1.333,c))**2
    rgb=[math.exp(-.17*a/glass-(.54*b/water if k==8 else 0)) for a,b in zip([.6,.15,.08],[.35,.08,.025])]
    return rgb+[T,c,1,(ext/1.5)**2,21 if k==1 else 11]

def check(path,reportName):
    raw=(path/'slabs.bin').read_bytes()
    assert len(raw)==4096*9*32
    meta=json.loads((path/'timing.json').read_text())
    cases={}
    for k,label in enumerate(['glass','submergedGlass','waterExit','invalidExit','wrongOrder','overflow','reflection','matchedIOR','nested']):
        errors=[0.]*8
        mismatch=[]
        for j in range(4096):
            actual=struct.unpack_from('<8f',raw,(4096*k+j)*32)
            assert all(map(math.isfinite,actual))
            target=expected(k,(j+.5)/4096)
            if actual[-1]!=target[-1]:mismatch.append(j)
            errors=[max(e,abs(x-y)) for e,x,y in zip(errors,actual,target)]
        cases[label]=dict(maxErrors=errors,mismatches=mismatch)
        print(label,max(errors),len(mismatch))
    modes={}
    count=32768
    with (path/'samples.bin').open('rb') as f:
        for seed,mode,ms in meta['times']:
            values=struct.unpack(f'<{count}f',f.read(count*4))
            assert min(values)>=0 and all(map(math.isfinite,values)) and ms>0
            a=sum(values)/count
            v=sum((x-a)**2 for x in values)/(count-1)
            modes.setdefault(int(mode),[]).append(dict(seed=seed,mean=a,variance=v,ms=ms))
        assert not f.read()
    report=dict(device=meta['device'],slabs=cases,slabMS=meta['slab'],subjects={},groupsPerRun=count,drawsPerGroupPerTechnique=128)
    for mode,rows in sorted(modes.items()):
        assert len(rows)==16
        t=stats.median(x['ms'] for x in rows)
        m=stats.mean(x['mean'] for x in rows)
        se=stats.stdev(x['mean'] for x in rows)/4
        # Normalized uncertainty if independent launches fill a 10 ms GPU budget.
        sigma=math.sqrt(stats.mean(x['variance'] for x in rows)/count*t/10)
        label=['window','sky','sun'][mode//3]
        key=['cosine','importance','pairedMIS'][mode%3]
        report['subjects'].setdefault(label,{})[key]=dict(estimate=m,standardError=se,medianMS=t,projectedStd10ms=sigma,runs=rows)
        print(label,key,round(m,6),round(se,6),round(t,4))
    with (Path('Evidence')/(reportName+'.json')).open('x') as f:json.dump(report,f,indent=2)
    assert all(not r['mismatches'] and max(r['maxErrors'])<.002 for r in cases.values())
    assert all(abs(d['estimate']-1)<6*d['standardError']+.0002 for s in report['subjects'].values() for d in s.values())
if __name__=='__main__':
    if not __debug__ or not sys.argv[1].isalnum():raise ValueError('Enable assertions and use an alphanumeric label')
    folder=Path('Results')/sys.argv[1]
    if not folder.exists():execute(folder)
    label=sys.argv[2] if len(sys.argv)>2 else folder.name
    assert label.isalnum()
    check(folder,label)
