"""Install verified Blender round trips into an isolated copy of the existing renderer."""
from pathlib import Path
import hashlib, json, os, shutil, subprocess as sp, sys
root=Path.cwd()
prev=root.parent/'Phase671'
pack=root/'Results/pack'
build=root/'build'
app=build/'EB Valley Lab.app'
res=app/'Contents/Resources'
binary=app/'Contents/MacOS/eblab'
def load(f):return json.loads(f.read_text())
def digest(path):
    h=hashlib.sha256()
    with path.open('rb') as f:
        for block in iter(lambda:f.read(4194304),b''):h.update(block)
    return h.hexdigest()
def files():
    from library import validate
    validate()
    d=load(pack/'static.json')
    parts={**d['tree']['parts'],**d['stone']['parts']}
    assert set(parts)=={'ash-leaves','ash-body','ash-branch','stone-body'}
    for name,row in parts.items():
        source=pack/(name+'.bin')
        assert digest(source)==row['sha']==digest(root.parent.parent/'public/field'/source.name)
        yield source
def install():
    build.mkdir(exist_ok=True)
    origin=prev/'build/Queue.app'
    if not origin.exists():origin=prev/'build/EB Valley Lab.app'
    assert not app.exists()
    assets=list(files())
    sp.run(['cp','-cR',origin,app],check=True)
    for source in assets:
        shutil.copyfile(source,res/source.name)
    sp.run(['codesign','--verify',app],check=True)
    for file in ['water','grass_path_2.raw']:
        shutil.copy(prev/'build'/file,build/file)
    print('Installed',digest(binary),flush=True)
def trial(label):
    assert __debug__ and label.isalnum()
    assets=list(files())
    for a in assets:assert digest(res/a.name)==digest(a)
    path=root/'Results'/label
    path.mkdir()
    (path/'build').symlink_to('../../build')
    (path/'Results').mkdir()
    (path/'Tools').mkdir()
    for name in ['run.sh','job.py','finish.py','verify.py','summary.py','budgets.json']:
        shutil.copy(prev/'Tools'/name,path/'Tools'/name)
    env=dict({k:v for k,v in os.environ.items() if not k.startswith('EB_')},EB_GRAPH='4',EB_OPT='7')
    sp.run(['bash','Tools/run.sh','15'],cwd=path,env=env,check=True)
    sp.run(['python3','Tools/summary.py'],cwd=path,check=True)
    out=path/'Results/15'
    run=load(out/'run.json')
    for a in assets:assert run['sources'][a.name]==digest(a)
    assert run['sources']['eblab']==digest(binary)
    for i in range(8):
        row=load(out/f'shot{i}.json')
        assert row['architecture']==4 and not row['scaled'] and row['device']=='Apple M1 Pro'
    # Link identical cache entries only after cold rendering, decoding and verification.
    shared=prev/'Results/control1/Results/simulation15/flow.bin'
    flow=out.parent/'simulation15/flow.bin'
    assert digest(flow)==digest(shared)
    link=flow.with_suffix('.shared')
    os.link(shared,link)
    link.replace(flow)
    print('AGENT_LOOP_WAKE_master',label,load(out/'delivery.json')['total'],flush=True)
if __name__=='__main__':
    for name in sys.argv[1:]:
        if name=='install':install()
        else:trial(name)
