from trial import *
from load import measure
def process(exe,folder,env,shots):
    with sp.Popen([exe,'sequence'],env=env,cwd=folder,stdin=sp.PIPE,stdout=sp.PIPE,stderr=sp.STDOUT,text=True) as worker, (folder/'progress.log').open('a') as log:
        try:
            for i in shots:
                print(i,file=worker.stdin,flush=True)
                for line in worker.stdout:
                    log.write(line)
                    log.flush()
                    if line.strip()==f'complete-shot {i}':break
                else:raise RuntimeError(f'Shot {i} failed. See {folder}/progress.log')
                yield i
            worker.stdin.close()
            if worker.wait()!=0:raise RuntimeError('Worker failed')
        finally:
            if worker.poll() is None:worker.terminate()
def pilot(name,app,count):
    assert name.isalnum() and app.isalnum() and 2<=count<=24
    check(.6)
    folder=Path('Results')/name
    folder.mkdir()
    spec=read(base/'spec.json')
    exe=Path('build',app+'.app','Contents/MacOS/eblab').resolve()
    spec['hashes']['eblab']=digest(exe)
    spec['app']=app
    spec['options']['tag']=name
    for path in base.glob('*.metal'):
        resource=exe.parent.parent/'Resources'/path.name
        spec['hashes'][path.name]=digest(resource)
        (folder/path.name).write_bytes(resource.read_bytes())
    (folder/'spec.json').write_text(json.dumps(spec,indent=2))
    env={k:v for k,v in os.environ.items() if not k.startswith('EB_')}
    env.update(spec['env'],EB_CLIP=str(count),EB_FLOW=str(Path('build/flow.bin').resolve()))
    record=dict(idle=measure(4),count=count,shots=[])
    t=time.monotonic()
    for i in process(exe,folder,env,range(8)):
        data=read(folder/'take.json')
        frames=data['frames']
        assert data['shot']==i and data['preparedHits']==count-1 and len(frames)==count
        assert not any(x['invalidLinear'] for x in frames)
        for ext in ('json','mp4'):(folder/('take.'+ext)).rename(folder/f'shot{i}.{ext}')
        ms=st.mean(x['ms'] for x in frames[1:])
        record['shots'].append(dict(index=i,first=frames[0]['ms'],mean=ms))
        print(i,round(ms),flush=True)
    record['elapsed']=time.monotonic()-t
    record['projected']=record['elapsed']+sum((length-count)*d['mean']/1000 for length,d in zip([192]*6+[168,120],record['shots']))+9
    print(record['elapsed'],record['projected'])
    (folder/'pilot.json').write_text(json.dumps(record,indent=2))
if __name__=='__main__':pilot(sys.argv[1],sys.argv[2],int(sys.argv[3]))
