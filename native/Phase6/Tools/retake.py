"""Retain the frozen benchmark. Change only the plunge in the viewing edition."""
from job import (results, build, exe, resources, sp, clock, sha, load, save, os, shutil, status)
from finish import finish
import sys, json, hashlib

def revise(offset):
    source=results/'cold'
    target=results/'master'
    target.mkdir(exist_ok=True)
    flow=results/'simulation/flow.bin'
    before=status()
    t=clock()
    base=load(source/'run.json')
    for p in [exe,build/'water',*resources.iterdir()]:
        if p.is_file() and p.name!='flow.bin' and base['sources'][p.name]!=sha(p):
            raise ValueError('Build mismatch '+str(p))
    if sha(flow)!=base['flow']['sha']:raise ValueError('River cache mismatch')
    prep=clock()-t
    records=[]
    for i in range(8):
        a=clock()
        tag=f'shot{i}'
        video=target/(tag+'.mp4')
        meta=target/(tag+'.json')
        data=load(source/meta.name)
        if i!=5:
            if sha(source/video.name)!=data['sha']:raise ValueError(tag)
            shutil.copyfile(source/video.name,video)
        else:
            spec=dict(base['settings'],EB_SHOT='5', EB_SHIFT=str(offset),EB_SAMPLES='8')
            with (target/'progress.log').open('a') as log:
                sp.run([exe,'film'],cwd=target,env=dict(os.environ,**spec,EB_FLOW=str(flow)),stdout=log,check=True)
            data=load(target/'take.json')
            assert [f['index'] for f in data['frames']]==list(range(960,1152))
            (target/'take.mp4').replace(video)
            data.update(sha=sha(video),key=hashlib.sha256(json.dumps([base['sources'],spec,base['flow']],sort_keys=True).encode()).hexdigest())
        save(meta,data)
        records.append(dict(shot=i,reuse=i!=5,seconds=clock()-a,elapsed=clock()-t))
    a=clock()
    shutil.copyfile(source/'list.txt',target/'list.txt')
    sp.run(['ffmpeg','-loglevel','error','-y','-f','concat','-i','list.txt','-c','copy','-movflags','+faststart','joined.mp4'],cwd=target,check=True)
    (target/'joined.mp4').replace(target/'River-Valley.mp4')
    end=clock()
    save(target/'run.json',dict(base,seconds=end-t,join=end-a,setup=prep,reusedFlow=True,shots=records,before=before,after=status(),diveShift=offset))
    finish(target)

if __name__=='__main__':revise(float(sys.argv[1]) if len(sys.argv)>1 else .31)
