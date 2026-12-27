"""Isolated cold masters. Each trial re-simulates, renders, joins, tags, decodes and verifies."""
from job import *
from guard import check
def environment():
    clean={k:v for k,v in os.environ.items() if not k.startswith('EB_')}
    return dict(clean,EB_GRAPH='4',EB_OPT='7')
def share(flow):
    # Every trial simulates its own water. Once verified, keep the bytes as an APFS clone of the identical build copy.
    if sha(flow)!=sha(build/'flow.bin'):return print('Flow differs from build copy',flush=True)
    link=flow.with_suffix('.shared')
    sp.run(['cp','-c',build/'flow.bin',link],check=True)
    assert sha(link)==sha(flow)
    link.replace(flow)
def trial(name, variant):
    check(2.95)
    if not variant.isalnum():raise ValueError(variant)
    evidence=results/variant
    config=load(evidence/'spec.json')
    active=config['env']
    for key in ['EB_SCENE','EB_CULL','EB_WEATHER','EB_SCALE','EB_PATHS','EB_TIER','EB_OPT','EB_GRAPH']:
        if active[key]!=load(root/'Evidence/inventory.json')['settings'][key]:raise ValueError(key)
    if active['EB_COUNTS']!=','.join(map(str,load(root/'Tools/budgets.json')['15'])) or active['EB_MSAA']!='1' or active['EB_TRACE']!='0':raise ValueError('sample counts differ from budgets.json, or trace settings')
    candidate=build/(os.getenv('EB_APP','Candidate')+'.app')
    if sha(candidate/'Contents/MacOS/eblab')!=config['hashes']['eblab']:raise ValueError('rebuild the study with current binary')
    env=environment()
    for k in ("EB_SCAN","EB_SETTLE","EB_LENS","EB_VEIL","EB_BOTANY"):
        if active.get(k)=="1":env[k]="1"
    if "EB_FLUX" in active:env["EB_FLUX"]=active["EB_FLUX"]
    if active.get("EB_INSERT")=="1":raise ValueError("review camera")
    env.update({k:active[k] for k in ['EB_BATCH','EB_PENDING','EB_MSAA','EB_HISTORY']})
    assert __debug__ and name.startswith('film') and name.isalnum()
    path=results/name
    path.mkdir() # an existing name is never resumed as a cold run
    (path/'Results').mkdir()
    (path/'build').mkdir()
    dest=path/'build/EB Valley Lab.app'
    sp.run(['cp','-cR',candidate,dest],check=True)
    for item in ['water','grass_path_2.raw']:
        (path/'build'/item).symlink_to(build/item)
    for shader in (root/'Metal').glob('*.metal'):
        pinned=evidence/shader.name
        if sha(pinned)!=config['hashes'][shader.name]:raise ValueError(shader.name)
        shutil.copy(pinned,dest/'Contents/Resources'/shader.name)
    save(path/'settings.json',config)
    (path/'Tools').mkdir()
    for f in ['run.sh','guard.py','job.py','finish.py','verify.py','summary.py','budgets.json']:
        shutil.copy(root/'Tools'/f,path/'Tools'/f)
    sp.run(['bash','Tools/run.sh','15'],cwd=path,env=env,check=True)
    sp.run(['python3','Tools/summary.py'],cwd=path,check=True)
    out=path/'Results/15'
    run=load(out/'run.json')
    assert run['sources']['eblab']==config['hashes']['eblab']
    assert not run['reusedFlow'] and not any(x['reuse'] for x in run['shots'])
    for f in (root/'Metal').glob('*.metal'):assert run['sources'][f.name]==config['hashes'][f.name],f.name
    solver=load(out/'solver.json')
    assert solver['dryLeaks']==0
    for i,n in enumerate(shots):
        d=load(out/f'shot{i}.json')
        assert d['architecture']==4 and not d['scaled'] and d['shift']==0 and len(d['frames'])==n
        assert d['spp']==load(root/'Tools/budgets.json')['15'][i]
    if variant!='FieldC':share(out.parent/'simulation15/flow.bin')
    print('MASTER',name,load(out/'delivery.json')['total'],flush=True)
if __name__=='__main__':
    trial(*sys.argv[1:])
