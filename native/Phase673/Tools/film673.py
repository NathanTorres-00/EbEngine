"""Isolated cold masters. Each trial re-simulates, renders, joins, tags, decodes and verifies."""
from job import *
def environment():
    clean={k:v for k,v in os.environ.items() if not k.startswith('EB_')}
    return dict(clean,EB_GRAPH='4',EB_OPT='7')
def trial(name):
    assert __debug__ and name.startswith('film') and name.isalnum()
    path=results/name
    path.mkdir() # an existing name is never resumed as a cold run
    (path/'Results').mkdir()
    (path/'build').symlink_to('../../build')
    (path/'Tools').mkdir()
    for f in ['run.sh','job.py','finish.py','verify.py','summary.py','budgets.json']:
        shutil.copy(root/'Tools'/f,path/'Tools'/f)
    sp.run(['bash','Tools/run.sh','15'],cwd=path,env=environment(),check=True)
    sp.run(['python3','Tools/summary.py'],cwd=path,check=True)
    out=path/'Results/15'
    run=load(out/'run.json')
    assert run['sources']['eblab']==sha(exe)
    for f in (root/'Metal').glob('*.metal'):assert run['sources'][f.name]==sha(f),f.name
    solver=load(out/'solver.json')
    assert solver['dryLeaks']==0
    for i,n in enumerate(shots):
        d=load(out/f'shot{i}.json')
        assert d['architecture']==4 and not d['scaled'] and d['shift']==0 and len(d['frames'])==n
        assert d['spp']==load(root/'Tools/budgets.json')['15'][i]
    # The simulation is deterministic. Keep one copy after the whole trial has been verified.
    flow=out.parent/'simulation15/flow.bin'
    shared=build/'flow.bin'
    if sha(flow)==sha(shared):
        link=flow.with_suffix('.shared');os.link(shared,link);link.replace(flow)
    else:print('Flow differs from build copy',flush=True)
    print('MASTER',name,load(out/'delivery.json')['total'],flush=True)
if __name__=='__main__':
    for name in sys.argv[1:]:trial(name)
