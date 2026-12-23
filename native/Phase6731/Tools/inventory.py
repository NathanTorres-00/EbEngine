from job import *
old=root.parent/'Phase673'
runs=load(old/'Evidence/qualification.json')['masters']
source=old/'Results/film3/Results/15/run.json'
b=load(source)
files={x.name:x for x in (resources.iterdir())}
files.update({'water':build/'water','job.py':root/'Tools/job.py','eblab':exe})
for f in (old/'Metal').glob('*.metal'):files[f.name]=f
got={n:sha(files[n]) for n in b['sources']}
diff=[n for n in got if got[n]!=b['sources'][n]]
print('different rebuild inputs',diff,flush=True)
assert sha(build/'flow.bin')==b['flow']['sha']
report=[]
for entry in runs:
 d=old/'Results'/entry['name']/'Results/15'
 movie=d/'River-Valley.mp4'
 assert sha(movie)==entry['sha']
 runinfo=load(d/'run.json')
 assert not runinfo['reusedFlow'] and not any(s['reuse'] for s in runinfo['shots'])
 frames=0; account=runinfo['setup']+runinfo['join']
 for i in range(8):
  r=load(d/f'shot{i}.json')
  frames+=len(r['frames'])
  account+=r['ready']+r['close']+sum(x['ms'] for x in r['frames'])/1000
 assert frames==1440
 report.append(dict(name=entry['name'],sha=entry['sha'],seconds=entry['seconds'],tag=load(d/'delivery.json')['tagSeconds'],job=runinfo['seconds'],unattributed=runinfo['seconds']-account))
 print(report[-1],flush=True)
sp.run(['ffmpeg','-v','error','-xerror','-i',str(movie),'-f','null','-'],check=True)
save(root/'Evidence/inventory.json',dict(qualified=report,decoded=entry['name'],sources=got,delta=diff,flow=b['flow'],settings=b['settings'],freeGiB=shutil.disk_usage('.').free/2**30))
