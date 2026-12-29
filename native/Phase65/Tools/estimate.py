from job import load,results,shots
from statistics import median
for name in ['15','30','55']:
 p=results/('test'+name)/'study.json'
 if not p.exists(): continue
 data=load(p)
 times=[median(r['ms'] for r in data if r['shot']==i) for i in range(len(data)//3)]
 print(name, [round(t) for t in times], 'minutes including estimated setup and encoding',round((sum(t*n for t,n in zip(times,shots))/1000+110)/60,2))
