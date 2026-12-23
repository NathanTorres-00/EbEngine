"""Independent cross-run evidence. Run after the last measurement."""
from job import *
import math
def verify(name):
    base=results/name
    folder=base/'Results/15'
    metrics=load(base/'Results/metrics.json')['15']
    tag=load(folder/'delivery.json')
    summary=load(folder/'verified.json')
    job=load(folder/'run.json')
    cfg=load(base/'settings.json')
    assert job['flow']['sha']==load(root/'Evidence/inventory.json')['flow']['sha']
    assert job['sources']['eblab']==cfg['hashes']['eblab']
    assert tag['sha']==summary['sha']==sha(folder/'River-Valley.mp4')
    assert len(load(folder/'luma.json'))==1440 and summary['decoded']==1440 and not summary['identical']
    assert not job['reusedFlow'] and not any(x['reuse'] for x in job['shots'])
    assert math.isclose(metrics['seconds'],job['seconds']+tag['tagSeconds'])
    count=0
    for i in range(8):
        data=load(folder/f'shot{i}.json')
        assert data['spp']==load(root/'Tools/budgets.json')['15'][i] and not data['scaled']
        assert not any(x['invalidLinear'] for x in data['frames'])
        count+=len(data['frames'])
    assert count==1440
    # Checkpoint recovery is deliberately separate from qualifying time.
    shot=folder/'shot4.mp4'
    assert sha(shot)==load(shot.with_suffix('.json'))['sha']
    decoded=sp.check_output(['ffmpeg','-v','error','-xerror','-i',shot,'-vf','scale=96:54:flags=area,format=gray','-f','rawvideo','-'])
    hashes=[hashlib.sha256(decoded[i:i+5184]).hexdigest() for i in range(0,len(decoded),5184)]
    assert hashes==load(folder/'luma.json')[768:960]
    return dict(name=name,sha=tag['sha'],frames=count,bytes=summary['bytes'],invalidLinear=0,restoredShot=4,
                stream=summary['stream'],maxTimestampError=summary['maxTimestampError'],sources=job['sources'],flow=job['flow'],
                **metrics)
if __name__=='__main__':
    if not __debug__:raise RuntimeError('enable assertions')
    if sys.argv[1]=='--one':
        save(root/f'Evidence/master-{sys.argv[2]}.json',verify(sys.argv[2]));sys.exit()
    rows=[load(root/f'Evidence/master-{n}.json') for n in sys.argv[1:]]
    assert rows and all(x['sources']==rows[0]['sources'] for x in rows)
    slow=max(x['seconds'] for x in rows)
    save(root/'Evidence/qualification.json',dict(masters=rows,slowest=slow,under900=len(rows)==3 and slow<900,
        under840=len(rows)==3 and slow<840,independentReview='Claude reviewed Codex work; Codex review of the lupine budget and projection rewrite pending'))
    print([(x['name'],round(x['seconds'],2),x['thermal']) for x in rows])
