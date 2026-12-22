"""Run a fresh native export in an isolated directory for every timing."""
from job import *
from screen import plans,baseline
import argparse
def trial(label,control,opt,counts):
    origin=root.parent/'Phase66' if control else root
    out=results/label
    out.mkdir()
    (out/'Results').mkdir()
    (out/'build').symlink_to(os.path.relpath(origin/'build',out))
    shutil.copytree(origin/'Tools',out/'Tools',ignore=shutil.ignore_patterns('__pycache__'))
    save(out/'Tools/budgets.json',{'15':counts})
    save(out/'config.json',dict(control=control,opt=opt,counts=counts))
    env={k:v for k,v in os.environ.items() if not k.startswith('EB_')}
    if not control:env['EB_OPT']=str(opt)
    sp.run(['bash','Tools/run.sh','15'],cwd=out,env=env,check=True)
    validate(out)
def validate(out):
    sp.run(['python3','Tools/summary.py'],cwd=out,check=True)
    folder=out/'Results/15'
    run=load(folder/'run.json')
    assert not run['reusedFlow'] and not any(s['reuse'] for s in run['shots'])
    assert load(folder/'solver.json')['dryLeaks']==0
    assert run['settings']['EB_PATHS']=='1' and run['settings']['EB_SCALE']=='0'
    for i in range(8):
        data=load(folder/f'shot{i}.json')
        assert not data['scaled'] and data['shift']==0 and data['device']=='Apple M1 Pro'
    print('AGENT_LOOP_WAKE_qualification',out.name,load(folder/'delivery.json')['total'],flush=True)
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('jobs',nargs='+',help='control2, control3, or candidate1:J etc')
    for name in parser.parse_args().jobs:
        label,sep,key=name.partition(':')
        if sep:
            config=load(results/key/'config.json')['settings']
            trial(label,False,int(config['EB_OPT']),list(map(int,config['EB_COUNTS'].split(','))))
        else:
            assert label.startswith('control')
            trial(label,True,0,baseline)
