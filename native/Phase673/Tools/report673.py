"""Matched 4K pairs from the masters, a synchronized film, evidence and the local review page."""
from job import *
masters=['film2','film3','film4']
names=['Valley','Descent','Forest','Lupine','River','Waterfall','Trout','Flight','Dusk']
frames=[96,288,480,672,864,1030,None,1236,1380]
old=root.parent/'Phase672/Results/film1/Results/15'
folder=lambda n:results/n/'Results/15'
rows=[]
for n in masters:
    m=load(folder(n).parent/'metrics.json')['15'];v=load(folder(n)/'verified.json');r=load(folder(n)/'run.json')
    assert v['decoded']==1440 and v['sequence'] and not v['identical'] and not r['reusedFlow']
    assert not any(s['reuse'] for s in r['shots'])
    rows.append(dict(name=n,seconds=m['seconds'],under900=m['seconds']<=900,sha=v['sha'],bytes=v['bytes'],metal=m['metal'],
        rss=m['rss'],thermal=m['thermal'],quantiles=m['quantiles'],shots=m['shots'],build=r['sources']['eblab'],
        shaders={k:h for k,h in r['sources'].items() if k.endswith('.metal')},flow=r['flow']['sha']))
assert len({(r['build'],json.dumps(r['shaders']),r['flow']) for r in rows})==1
prior=[load(root.parent/f'Phase672/Results/film{i}/Results/metrics.json')['15'] for i in (1,2,3)]
new=folder(masters[0])
(results/'pairs').mkdir(exist_ok=True)
# The camera dives under the waterfall late in that shot.
frames[6]=int(os.environ.get('TROUT','1130'))
for name,f in zip(names,frames):
    sp.run(['ffmpeg','-y','-v','error','-ss',f'{f/24:.6f}','-i',old/'River-Valley.mp4','-ss',f'{f/24:.6f}','-i',new/'River-Valley.mp4',
      '-filter_complex','[0]scale=1920:-1[a];[1]scale=1920:-1[b];[a][b]hstack','-frames:v','1','-q:v','2',results/f'pairs/{name}.jpg'],check=True)
if not (results/'comparison.mp4').exists():
    sp.run(['ffmpeg','-y','-v','error','-i',old/'River-Valley.mp4','-i',new/'River-Valley.mp4','-filter_complex',
      '[0]scale=1280:-1[a];[1]scale=1280:-1[b];[a][b]hstack','-c:v','libx264','-preset','veryfast','-crf','17','-color_trc','bt709',
      '-color_primaries','bt709','-colorspace','bt709','-movflags','+faststart',results/'comparison.mp4'],check=True)
count=int(sp.check_output(['ffprobe','-v','error','-count_packets','-show_entries','stream=nb_read_packets','-of','csv=p=0',results/'comparison.mp4']))
assert count==1440
first=load(results/'film1/Results/metrics.json')['15']
data=dict(masters=rows,previous=[p['seconds'] for p in prior],previousMetal=[p['metal'] for p in prior],
  earlierCandidate=dict(seconds=first['seconds'],sha=load(folder('film1')/'verified.json')['sha']),
  materials=load(results/'materials/materials.json'),motion=load(results/'clips/shimmer.json'),
  motionBefore=load(results/'clips/first.json'),commit=sp.getoutput('git rev-parse HEAD'))
(root/'Evidence').mkdir(exist_ok=True)
save(root/'Evidence/qualification.json',data)
pics=''.join(f'<h2>{n}</h2><a href="pairs/{n}.jpg"><img loading="lazy" src="pairs/{n}.jpg" alt="{n}, 6.7.2 left and 6.7.3 right"></a>' for n in names)
body=''.join(f'<tr><td><a href="{r["name"]}/Results/15/River-Valley.mp4">Run {i+1}</a><td>{p["seconds"]:.1f}<td>{r["seconds"]:.1f}<td>{900-r["seconds"]:.1f}<td>{r["metal"]/1e9:.2f}</tr>' for i,(r,p) in enumerate(zip(rows,prior)))
(results/'Review.html').write_text(f'''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>River Valley 6.7.3</title>
<style>:root{{color-scheme:dark}}body{{background:#111513;color:#eceee9;font:16px/1.5 -apple-system,system-ui,sans-serif;max-width:1500px;margin:auto;padding:24px}}img,video{{width:100%;display:block;border-radius:6px}}a{{color:#a8d8b4}}h2{{margin:36px 0 10px;font-size:20px}}table{{border-collapse:collapse;font-variant-numeric:tabular-nums}}td,th{{padding:8px 18px 8px 0;text-align:right;border-bottom:1px solid #333b36}}td:first-child,th:first-child{{text-align:left}}</style>
<h1>River Valley 6.7.3</h1><p>6.7.2 on the left, 6.7.3 on the right, same frame of the finished films.</p>
<table><tr><th>Cold 4K master<th>6.7.2 s<th>6.7.3 s<th>Under 900 s by<th>Metal GB</tr>{body}</table>
<h2>Synchronized film</h2><video src="comparison.mp4" controls preload="metadata"></video>{pics}
<h2>Materials under one fixed light</h2><p>Columns: dry rock, wet rock, snow and cliff, bark, leaf, petal, trout scale, grass. Rows: 6.7.2 shader, 6.7.3 shader, base colour, normal, roughness with wetness and occlusion, ambient light.</p><img src="materials/materials.png" alt="Material spheres and channel views">
<p><a href="../Evidence/qualification.json">Full data</a></p></html>''')
print([round(r['seconds'],2) for r in rows],data['previous'])
