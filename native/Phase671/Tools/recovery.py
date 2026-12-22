"""Force a real process interruption during the final shot and validate replay."""
from qualify671 import *
import signal
path=results/'recovery'
source=results/'graph1'
path.mkdir()
(path/'build').symlink_to(os.path.relpath(build,path))
shutil.copytree(source/'Tools',path/'Tools')
folder=path/'Results/15'
folder.mkdir(parents=True)
cache=path/'Results/simulation15'
cache.mkdir()
for filename in ['flow.bin','cache.json']:
    os.link(source/'Results/simulation15'/filename,cache/filename)
for i in range(7):
    for suffix in ['.json','.mp4']:
        name=f'shot{i}'+suffix
        os.link(source/'Results/15'/name,folder/name)
level=int(load(source/'Results/15/run.json')['settings']['EB_GRAPH'])
cmd=['python3','Tools/job.py','15']
proc=sp.Popen(cmd,env=environment(level),cwd=path,start_new_session=True)
deadline=clock()+100
while proc.poll() is None and clock()<deadline:
    log=folder/'progress.log'
    if log.exists() and '7 24 ' in log.read_text():break
    time.sleep(.2)
if proc.poll() is None:
    os.killpg(proc.pid,signal.SIGTERM)
    proc.wait(timeout=15)
assert proc.returncode!=0 and '7 24 ' in log.read_text() and not (folder/'shot7.json').exists()
sp.run(['bash','Tools/run.sh','15'],cwd=path,env=environment(level),check=True)
r=load(folder/'run.json')
assert r['reusedFlow'] and [s['reuse'] for s in r['shots']]==[True]*7+[False]
v=load(folder/'verified.json')
assert v['decoded']==1440 and v['sequence'] and not v['identical']
save(results/'recovery.json',dict(interruptedShot=7,afterFrames=24,reused=7,rendered=1,
    decoded=v['decoded'],elapsed=load(folder/'delivery.json')['total'],sha=v['sha']))
print('PASS interrupted final shot recovered',flush=True)
