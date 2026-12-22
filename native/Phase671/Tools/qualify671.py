"""Isolate every cold trial. Deduplicate generated caches only after verification."""
from stages import *
import math

def verify(name):
    folder=results/name/'Results'
    master=folder/'15'
    record=load(master/'run.json')
    settings=record['settings']
    isGraph=not name.startswith('control')
    assert settings['EB_OPT']=='7' and settings['EB_PATHS']=='1' and settings['EB_SCALE']=='0'
    assert len(record['shots'])==8 and not record['reusedFlow'] and not any(s['reuse'] for s in record['shots'])
    assert record['sources']['eblab']==sha(exe if isGraph else control)
    assert load(master/'solver.json')['dryLeaks']==0
    assert sha(master/'River-Valley.mp4')==load(master/'verified.json')['sha']
    assert load(master/'verified.json')['decoded']==1440
    for i,n in enumerate(shots):
        d=load(master/f'shot{i}.json')
        assert len(d['frames'])==n and d['device']=='Apple M1 Pro'
        assert not d['scaled'] and d['shift']==0 and d['spp']==baseline[i]
        if isGraph:
            assert d['architecture']==int(settings['EB_GRAPH'])
            if d['architecture']==5:
                assert d['preparedHits']==n-1
            assert d['outputSlots']==(2 if d['architecture']>=3 else 1)
            for f in d['frames']:
                assert f['peakPending']<=d['limit'] and f['planBuilds']<=2
                assert f['submissions']==math.ceil(baseline[i]/d['batch'])
                assert f['gpu']>0 and f['gpu']<=f['gpuSum']+f['render']
    m=load(folder/'metrics.json')['15']
    assert m['seconds']==load(master/'delivery.json')['total']
    assert record['flow']==load(results/'control1/Results/15/run.json')['flow'] or record['flow']['sha']==load(results/'control1/Results/15/run.json')['flow']['sha']
    print('VERIFIED',name,m['seconds'],flush=True)
    return m

def archiveFlow(name):
    file=results/name/'Results/simulation15/flow.bin'
    canonical=results/'control1/Results/simulation15/flow.bin'
    if file.samefile(canonical):return
    assert sha(file)==sha(canonical)
    # Fresh directories never consult this archive. A rebuild replaces a directory entry.
    link=file.with_suffix('.verified')
    os.link(canonical,link)
    link.replace(file)

def trial(name,level):
    assert name.startswith(('graph','control','pipeline')) and name.isalnum()
    path=results/name
    path.mkdir()
    origin=previous if name.startswith('control') else root
    (path/'Results').mkdir()
    (path/'build').symlink_to(os.path.relpath(origin/'build',path))
    shutil.copytree(origin/'Tools',path/'Tools',ignore=shutil.ignore_patterns('__pycache__'))
    sp.run(['bash','Tools/run.sh','15'],cwd=path,env=environment(level),check=True)
    sp.run(['python3','Tools/summary.py'],cwd=path,check=True)
    verify(name)
    archiveFlow(name)

if __name__=='__main__':
    for name in sys.argv[1:]:
        trial(name,int(os.getenv('EB_GRAPH','4')))
