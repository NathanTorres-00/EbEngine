"""Cold sequence with the original water, checkpoint hashing, join, and verification."""
from trial import *
from load import measure
from build import change
import shutil
here=Path('../Phase674/Speed')
def workerJob():
    original=Path('Tools/job.py').read_text()
    # The new simulation is always run and timed. Share only verified identical
    # blocks with the original immutable data after producing its digest.
    original=change(original,'    check(2.95)','    check(2.45)')
    original=change(original,'    prep=clock()-t',"""    if not hit:
        source=build/'reference.bin'
        h=load(manifest)['sha']
        if sha(source)!=h:raise RuntimeError("Fresh water changed")
        clone=cache/'twin.bin'
        sp.run(['cp','-c',source.resolve(),clone],check=True)
        if sha(clone)!=h:raise RuntimeError("Clone failed verification")
        clone.replace(flow)
    prep=clock()-t""")
    seq=(here/'sequence.py').read_text()
    block=seq[seq.index('def process'):seq.index('def pilot')]
    s=change(original,'def run(name,cache):',block+'def run(name,cache):')
    s=change(s,'    for i,n in enumerate(shots):','''    conf['EB_COUNTS']=','.join(map(str,budgets[name]))
    env=dict(os.environ,**conf,EB_FLOW=str(flow))
    requested=[]
    def commands():
        for i in range(len(shots)):
            if i in requested:yield i
    worker=process(exe,folder,env,commands())
    for i,n in enumerate(shots):''')
    start=s.index('            check(1+.12')
    end=s.index('            data=load',start)
    s=s[:start]+'''            if shutil.disk_usage('.').free/(1<<30)<16+.14*(8-i):raise RuntimeError("Storage reserve")
            requested.append(i)
            completed=next(worker)
            assert completed==i
'''+s[end:]
    s=change(s,'    a=clock()\n    check(1)','    assert next(worker,None) is None\n    a=clock()\n    check(1)')
    compile(s,'job.py','exec')
    return s
def deliver(name,tag):
    assert name.isalnum() and tag.isalnum() and name.startswith('filmStay')
    check(2.45)
    if '"AppleClamshellState" = Yes' in sp.check_output(['ioreg','-r','-k','AppleClamshellState','-d','1'],text=True):
        raise SystemExit('Open the lid before starting a timing run.')
    pilot=Path('Results')/tag
    settings=read(pilot/'spec.json')
    config=read(base/'spec.json')
    assert settings['env']==config['env']
    assert settings['app'].isalnum() and settings['app'].startswith('StayC')
    src=Path('build')/(settings['app']+'.app')
    dest=Path('Results')/name
    code=workerJob()
    dest.mkdir()
    for d in ('Tools','Results','build'):(dest/d).mkdir()
    for f in ('run.sh','guard.py','finish.py','verify.py','summary.py','budgets.json'):shutil.copy(Path('Tools')/f,dest/'Tools')
    (dest/'Tools/job.py').write_text(code)
    for f in ('water','grass_path_2.raw'):(dest/'build'/f).symlink_to((Path('build')/f).resolve())
    (dest/'build/reference.bin').symlink_to((Path('build')/'flow.bin').resolve())
    app=dest/'build/EB Valley Lab.app'
    sp.run(['cp','-cR',src,app],check=True)
    for k,h in settings['hashes'].items():
        assert digest(app/'Contents'/('MacOS' if k=='eblab' else 'Resources')/k)==h
    shutil.copy(pilot/'spec.json',dest/'settings.json')
    env={k:v for k,v in os.environ.items() if not k.startswith('EB_')}
    env.update(settings['env'])
    state=measure(5)
    print(state,flush=True)
    (dest/'idle.json').write_text(json.dumps(state))
    sp.run(['bash','Tools/run.sh','15'],cwd=dest,env=env,check=True)
    sp.run(['python3','Tools/summary.py'],cwd=dest,env=env,check=True)
    from qualification import verify
    result=verify(name)
    assert all(result['sources'][k]==v for k,v in settings['hashes'].items())
    (dest/'checked.json').write_text(json.dumps(result,indent=2))
    print('AGENT_LOOP_WAKE_speed',name,result['seconds'],flush=True)
if __name__=='__main__':
    if not __debug__:raise RuntimeError('Assertions required')
    deliver(*sys.argv[1:])
