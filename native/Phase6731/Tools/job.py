"""Run from Phase671. Each directory owns its own shot checkpoints."""
from pathlib import Path
from guard import check
import time, os, sys, subprocess as sp, hashlib, json, shutil
clock = time.monotonic
root = Path.cwd()
build = root/'build'
app = build/'EB Valley Lab.app/Contents'
exe = app/'MacOS/eblab'
resources = app/'Resources'
results = root/'Results'
shots = [192]*6+[168,120]
def sha(p):
    h = hashlib.sha256()
    with p.open('rb') as f:
        for block in iter(lambda:f.read(4194304), b''):
            h.update(block)
    return h.hexdigest()
def load(p):
    return json.loads(p.read_text())
def save(p,obj):
    tmp = p.with_suffix('.tmp')
    tmp.write_text(json.dumps(obj,indent=2))
    tmp.replace(p)
def status():
    return {cmd:sp.getoutput(cmd) for cmd in ('sysctl vm.swapusage','pmset -g batt','df -h .','memory_pressure -Q')}
def run(name,cache):
    check(2.95)
    folder = results/name
    folder.mkdir(exist_ok=True)
    before=status()
    t=clock()
    budgets=load(root/'Tools/budgets.json')
    tier=1
    conf={'EB_SCENE':'12','EB_CULL':'1','EB_WEATHER':'0','EB_SCALE':'0','EB_PATHS':'1','EB_TIER':str(tier)}
    conf["EB_OPT"]=os.environ.get("EB_OPT","7")
    conf["EB_GRAPH"]=os.environ.get("EB_GRAPH","3")
    conf["EB_CLIP"]="0"
    for key in ("EB_BOTANY","EB_LENS","EB_VEIL","EB_FLUX","EB_SETTLE","EB_SCAN","EB_MSAA","EB_HISTORY","EB_BATCH","EB_PENDING"):
        if key in os.environ:conf[key]=os.environ[key]
    sources={p.name:sha(p) for p in [exe,build/'water',Path(__file__),*sorted(resources.glob('*'))] if p.is_file() and p.name!='flow.bin'}
    assert sources['grass_path_2.raw']==sha(build/'grass_path_2.raw')
    key=[sources['water'],sources['grass_path_2.raw']]
    flow=cache/'flow.bin'
    manifest=cache/'cache.json'
    cache.mkdir(exist_ok=True)
    hit=manifest.exists() and flow.exists() and load(manifest)['key']==key and load(manifest)['sha']==sha(flow)
    if not hit:
        shutil.copy(build/'grass_path_2.raw',cache)
        with (folder/'solver.json').open('w') as out:
            sp.run([build/'water',cache,cache/'new.bin'],stdout=out,check=True)
        (cache/'new.bin').replace(flow)
        save(manifest,dict(key=key,sha=sha(flow)))
    assert flow.stat().st_size==1440*192*256*16
    prep=clock()-t
    print(name,'prepared',prep,'cache hit',hit,flush=True)
    records=[]
    for i,n in enumerate(shots):
        a=clock()
        tag='shot'+str(i)
        video=folder/(tag+'.mp4')
        meta=folder/(tag+'.json')
        spec=dict(conf,EB_SHOT=str(i),EB_SHIFT='0', EB_SAMPLES=str(budgets[name][i]))
        identity=hashlib.sha256(json.dumps([sources,spec,load(manifest)],sort_keys=True).encode()).hexdigest()
        reuse=meta.exists() and video.exists() and load(meta)['key']==identity and load(meta)['sha']==sha(video)
        if not reuse:
            check(1+.12*(8-i)) # shots still to write, then the joined film
            with (folder/'progress.log').open('a') as out:
                sp.run([exe,'film'],env=dict(os.environ,**spec,EB_FLOW=str(flow)),cwd=folder,stdout=out,check=True)
            data=load(folder/'take.json')
            assert [f['index'] for f in data['frames']]==list(range(sum(shots[:i]),sum(shots[:i+1])))
            probe=sp.check_output(['ffprobe','-v','error','-show_entries','stream=nb_frames','-of','csv=p=0',folder/'take.mp4'])
            assert int(probe)==n
            (folder/'take.mp4').replace(video)
            save(meta,dict(data,key=identity,sha=sha(video)))
        records.append(dict(shot=i,reuse=reuse,seconds=clock()-a,elapsed=clock()-t))
        print(name,records[-1],flush=True)
    a=clock()
    check(1)
    (folder/'list.txt').write_text(''.join(f'file shot{i}.mp4\n' for i in range(8)))
    sp.run(['ffmpeg','-loglevel','error','-y','-f','concat','-i','list.txt','-c','copy','-bsf:v','h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-movflags','+faststart','joined.mp4'],cwd=folder,check=True)
    (folder/'joined.mp4').replace(folder/'River-Valley.mp4')
    end=clock()
    log=dict(seconds=end-t,join=end-a,setup=prep,reusedFlow=hit,shots=records,sources=sources,flow=load(manifest),before=before,after=status(),settings=conf)
    save(folder/('run-'+str(time.time_ns())+'.json'),log)
    save(folder/'run.json',log)
    print(name,'complete',end-t,flush=True)
if __name__=='__main__':
    from finish import finish
    for name in sys.argv[1:]:
        if name != '15':raise ValueError(name)
        run(name,results/('simulation'+name))
        finish(results/name)
