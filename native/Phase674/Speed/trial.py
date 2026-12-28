"""Run from native/Phase6731. Every trial uses the frozen Study C resources."""
import os,sys,time,json,hashlib,subprocess as sp,statistics as st
from pathlib import Path
sys.path.insert(0,'Tools')
from guard import check
def read(p):return json.loads(p.read_text())
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
base=Path('Results/FieldC')
def run(tag,app,points,trace=False,repeat=1,frames=0):
    assert tag.isalnum() and app.isalnum()
    check(.6)
    folder=Path('Results')/tag
    config=read(base/'spec.json')
    bundle=Path('build')/(app+'.app')/'Contents'
    exe=(bundle/'MacOS/eblab').resolve()
    resources=bundle/'Resources'
    env={k:v for k,v in os.environ.items() if not k.startswith('EB_')}
    env.update(config['env'])
    env.update(EB_REPS=str(repeat),EB_TRACE=str(int(trace)),EB_POINTS=points,EB_FLOW=str(Path('build/flow.bin').resolve()))
    if frames:env.update(EB_CLIP=str(frames),EB_SHOT=points,EB_SAMPLES=env['EB_COUNTS'].split(',')[int(points)])
    folder.mkdir()
    hashes={'eblab':digest(exe)}
    for p in base.glob('*.metal'):
        src=resources/p.name
        hashes[p.name]=digest(src)
        (folder/p.name).write_bytes(src.read_bytes())
    if app=='OpticsStudy':assert hashes==config['hashes']
    config['hashes']=hashes
    config['app']=app
    config['options'].update(tag=tag,points=points,trace=trace,reps=repeat)
    config['env']={k:v for k,v in env.items() if k.startswith('EB_') and k!='EB_FLOW'}
    (folder/'spec.json').write_text(json.dumps(config,indent=2))
    with (folder/'render.log').open('x') as f:
        sp.run([exe,'film' if frames else 'study6'],env=env,cwd=folder,stdout=f,stderr=sp.STDOUT,check=True)
    if frames:
        records=read(folder/'take.json')['frames']
        print(tag,round(st.median(x['ms'] for x in records)),sum(r['invalidLinear'] for r in records))
    else:
        rows=read(folder/'screen.json')
        print(tag,[(r['point'],round(r['wall']),{k:round(v) for k,v in r['passes'].items() if v>4}) for r in rows],flush=True)
if __name__=='__main__':run(*sys.argv[1:4],*(int(a) for a in sys.argv[4:]))
