from job import results, shots, load, save, sha
import statistics as stats
import math

def summarize(m):
    folder=results/m
    run=load(folder/'run.json')
    delivery=load(folder/'delivery.json')
    verify=load(folder/'verified.json')
    assert delivery['sha']==verify['sha']==sha(folder/'River-Valley.mp4')
    assert verify['sequence'] and verify['decoded']==1440 and not verify['identical']
    assert not run['reusedFlow'] and not any(row['reuse'] for row in run['shots'])
    assert delivery['job']==run['seconds']
    frames=[]
    per=[]
    for i,n in enumerate(shots):
        meta=load(folder/f'shot{i}.json')
        assert meta['spp']==load(results.parent/'Tools/budgets.json')[m][i]
        a=meta['frames']
        assert len(a)==n
        frames.extend(a)
        per.append(dict(seconds=run['shots'][i]['seconds'],spp=meta['spp'],gpu=stats.mean(r['gpu'] for r in a),p95=sorted(r['ms'] for r in a)[math.ceil(.95*n)-1]))
    assert [r['index'] for r in frames]==list(range(1440))
    vals=sorted(r['ms'] for r in frames)
    seconds=delivery['total']
    # Reconstruct cumulative cost within shots, including process launch and checkpoint overhead.
    offsets=[]
    for i,shot in enumerate(run['shots']):
        take=load(folder/f'shot{i}.json')
        t=shot['elapsed']-shot['seconds']+take['ready']
        for row in take['frames']:
            t+=row['ms']/1000
            offsets.append(t)
    means={k:stats.mean(r[k] for r in frames) for k in ['gpu','wait','render','read','pipe','ms']}
    thermal=sorted(set(r['thermalState'] for r in frames))
    windows=[]
    for start in [0,seconds-600]:
        inside=[r['ms'] for r,t in zip(frames,offsets) if start<=t<start+600]
        windows.append(dict(count=len(inside),mean=stats.mean(inside)))
    return dict(seconds=seconds,margin=60*int(m)-seconds,mean=means,quantiles=[vals[math.ceil(q*1440)-1] for q in [.5,.95,.99,1]],shots=per,thermal=thermal,windows=windows,rss=max(r['peakRSSBytes'] for r in frames),metal=max(r['metal'] for r in frames),setup=run['setup'],finish=run['join']+delivery['tagSeconds'])
if __name__=='__main__':
    s={m:summarize(m) for m in ['15','30','55'] if (results/m/'verified.json').exists()}
    save(results/'metrics.json',s)
    for m,d in s.items():print(m,d['seconds'],d['margin'],d['thermal'],d['quantiles'])
