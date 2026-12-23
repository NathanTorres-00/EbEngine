"""Build the local review directly from raw reports. Scores remain separate by workload."""
from pathlib import Path
import json,statistics
from compare import names
R=Path('Results'); E=Path('Evidence')
def read(path):return json.loads(path.read_text())
def save(key,obj):(E/(key+'.json')).write_text(json.dumps(obj,indent=2))
html=['''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>River Valley · Measurement book</title>
<style>
body{background:#101d1d;color:#edf0e5;max-width:1120px;margin:auto;padding:4vw;font:16px/1.55 -apple-system,sans-serif}
h1,h2{font:normal clamp(34px,4.8vw,66px)/1.1 Georgia;margin:24px 0}h2{font-size:34px;margin-top:52px}a,small,b{color:#ade3c5}a{margin-right:14px}p{max-width:80ch}
section,details{border-top:1px solid #57746e;padding:15px 0}summary{cursor:pointer}table{font-variant-numeric:tabular-nums;width:100%;text-align:right;border-collapse:collapse}td,th{padding:8px;border-bottom:1px solid #273d3a}td:first-child,th:first-child{text-align:left}img,video{display:block;width:100%;margin:12px 0}div{overflow:auto}.row{display:grid;grid-template-columns:1fr 1fr;gap:3px}.row a{margin:0}small{letter-spacing:.07em}
</style><small>EB ENGINE &nbsp; / &nbsp; M1 PRO &nbsp; / &nbsp; 6.7.3.1 + 6.7.4</small>
<h1>River Valley</h1><p>Experimental builds. The original film remains the production baseline. The stabilized film keeps every sample and doubles the lupine to 44.</p>
<nav><a href="#motion">Motion</a><a href="#stills">4K comparisons</a><a href="#cost">Pass timings</a><a href="#trace">Path tracing</a></nav>
<h2>Cold exports · previous control</h2><p>60 seconds at 3840 × 2160 and 24 fps. All three master hashes verified again. Film 4 decoded end to end. Unassigned time includes process boundaries. Tagging is included in delivery.</p>''']
def table(labels,rows):
 html.append('<div><table><tr>'+''.join('<th>'+x+'</th>' for x in labels.split('|'))+'</tr>')
 for row in rows:html.append('<tr>'+''.join('<td>'+str(x)+'</td>' for x in row)+'</tr>')
 html.append('</table></div>')
table('Master|Job s|Unassigned s|Tag s|Delivery s',[[x['name']]+[round(x[k],2) for k in ['job','unattributed','tag','seconds']] for x in read(E/'inventory.json')['qualified']])
html.append('''<h2 id="motion">Matched motion</h2><p>Each loop plays 24 frames at 24 fps. Both halves are reduced to 960 × 540 for display. Links open the original 4K clips. Frame-loop time excludes startup and drain. Mean GPU time omits the first frame. Motion scores use 10 predicted frames at 1080p. More detail can also lower this score.</p>''')
if (E/'qualification.json').exists():
 q=read(E/'qualification.json')
 html.append('<h2>Corrected 4K exports</h2>')
 table('Master|Delivery s|Margin to 900 s|p95 ms|Peak Metal GB|Decoded',[[f'<a href="{x["name"]}/Results/15/River-Valley.mp4">{x["name"]}</a>',round(x['seconds'],2),round(x['margin'],2),round(x['quantiles'][1],1),round(x['metal']/1e9,2),x['frames']] for x in q['masters']])
 if (R/'FilmPair.mp4').exists():html.append('<p>Original left · corrected right · 24 fps</p><video controls muted loop preload="metadata" src="FilmPair.mp4"></video>')
if (E/'history.json').exists():
 html.append('<h2>Which light history is right?</h2><p>Error against light recomputed from scratch every frame with unrelated random numbers. Lasting error is what remains after averaging 21 frames. The guarded rule is the most accurate, yet scores as less steady, because the steadiness score rewards smeared light.</p>')
 table('Shot|Rule|Mean error|Lasting error|Flicker|Steadiness dB',[[x['name'],label]+[x[k][m] for m in ('error','bias','flicker','steady')] for x in read(E/'history.json') for k,label in (('Keep','6.7.3'),('Guard','6.7.3.1'))])
html.append('<h2>Lighting history</h2><p>Average absolute luma differences against a fresh restart. A cell represents twelve by twelve pixels. The test shares the first sample with the restart.</p>')
def err(tag,kind,key):return round(statistics.mean(r[kind][key] for r in read(E/(tag+'.json'))),3)
table('River grid|Previous|Rejection only|Extra rays',[[k,err('Fresh',k,'old'),err('History2',k,'new'),err('Fresh',k,'new')] for k in ('kept','rejected')])
html.append('<h2>Scene-linear capture</h2><p>Peak scene values before display. The second and third captures use different output transforms. Minor differences between runs remain visible in the linear deltas.</p>')
table('View|Original|Repaired|Invalid|Mean absolute delta',[[names[x['point']],x['data']['OldCaps']['max'],x['data']['Linear']['max'],x['data']['Linear']['invalid'],'%.2g'%x['data']['Linear']['meanDelta']] for x in read(E/'linear.json')])
for name,title in [('History1-Fresh','River · previous vs adaptive lighting'),('History1-History2','River · previous vs strict rejection'),('History0-History2','River · full restart vs strict rejection'),('ClipB4-FinalRiver','River · combined trial'),('UnderA-FinalDive','Dive · combined trial'),('ClipB3-FinalLupine','Lupine · combined trial'),('UnderA-Crossing','Dive · shared surface'),('SubB-Trout','Underwater · shared surface'),('UnderA-UnderB','Dive · eight-step shafts'),('SubB-SubX','Underwater · eight-step shafts'),('Film3-Lupine44','Lupine · 22 vs 44 samples'),('Film4-Dense4','River · film samples vs four times as many'),('SamplesA-SamplesB','Lupine · 4 vs 8 contact samples'),('SprayA-SprayB','Falls · 6 vs 10 spray samples'),('ClipB3-ClipX3','Lupine · lower sample budget'),('ClipB4-ClipX4','River · lower sample budget'),('ClipB5-ClipX5','Falls · lower sample budget')]:
 f=E/(name+'.json')
 if not f.exists():continue
 html.append(f'<section><b>{title}</b><video controls loop muted playsinline preload="metadata" src="{name}.mp4"></video>')
 rows=[]
 for side,x in zip(['Left','Right'],read(f)):
  rows.append([f'<a href="{x["tag"]}/take.mp4">{side} · {x["tag"]}</a>',x['spp'],round(x['wall'],2),round(x['setup']+x['close'],2),round(x['gpu'],1),round(x['motion']['mean'],3)])
 table('Source|spp|Loop s|Setup + drain s|GPU ms|Motion dB',rows)
 html.append('</section>')
html.append('''<h2 id="stills">Native 4K studies</h2><p>Open a pair and select an image for full resolution. Times are wall milliseconds for isolated stills with restarted light history. RGB PSNR measures difference, without assigning preference. Fine uses twice the film sample count. Tile allocates 4 to 16 contact taps. Adaptive and Pilot are fixed per-shot reductions.</p>''')
for file in sorted(E.glob('*-*.json')):
 if file.stem.startswith('master-'):continue
 rows=read(file)
 if 'point' not in rows[0] or file.stem=='Rebuild-IDs':continue
 a,b=file.stem.split('-')
 html.append(f'<details{" open" if file.stem in ("Control-ReleaseE",) else ""}><summary>{a} &nbsp; / &nbsp; {b}</summary>')
 table('View|Left ms|Right ms|PSNR dB|Peak / 255',[[x[k] for k in ('name','before','after','psnr','peak')] for x in rows])
 for x in rows:
  html.append('<div class="row">')
  for tag in (a,b):
   pic=f'{tag}/shot-{x["point"]}.png'
   html.append(f'<a href="{pic}"><img loading="lazy" src="{pic}" alt="{tag} {x["name"]}"></a>')
  html.append('</div>')
 html.append('</details>')
html.append('''<h2 id="cost">Serialized GPU diagnostics</h2><p>Average milliseconds across two trials per view. The indirect stage restarts with eight rounds here. In continuous motion, history reuse changes its cost.</p>''')
profile=read(R/'Profile/screen.json')
save('profile',profile)
table('View|Geometry|Indirect|Water resolve|Reflection',[[names[i]]+[round(statistics.mean(x['passes'].get(k,0) for x in profile if x['point']==i),2) for k in ['geometry','indirect','water','reflection']] for i in [0,3,4,5,8]])
timings={p.parent.name:read(p) for p in sorted(R.glob('*/screen.json'))}
save('screens',timings)
save('options',{p.parent.name:read(p) for p in R.glob('*/spec.json') if (p.parent/'screen.json').exists() or (p.parent/'take.json').exists()})
html.append('<h2>Submission scheduling</h2><p>Two repeats on the lupine and river views. Batch tests use three pending buffers. Pending tests use batches of four.</p>')
table('Variant|Mean ms|Peak pending|Peak Metal MB',[[k,round(statistics.mean(x['wall'] for x in v),1),max(x['peakPending'] for x in v),round(max(x['metal'] for x in v)/1e6,1)] for k,v in timings.items() if k.startswith(('Batch','Pending'))])
html.append('''<h2 id="trace">Native reference pilot</h2><p>The Cornell fixture isolates light transport. Its images use a common display curve. Error is measured on the original linear values. The 96 × 96 fixture and 256 × 256 material studies are enlarged here.</p>''')
base=Path('../../Phase674')
for pic in ['Reference','Progress','Bounce','Transport']:
 html.append(f'<img loading="lazy" alt="{pic}" src="{base}/Results/{pic}.png">')
data=read(R/base/'Evidence/convergence.json')
table('Metal · 96²|GPU ms|RMSE vs independent 4096|Mean standard error',[[x['samples'],round(x['gpuMS'],2),round(x['rmse'],5),round(x['meanSE'],5) if 'meanSE' in x else '—'] for x in data['Cornell']])
html.append('<p>CPU Cycles vs Metal, 4096 samples each. Linear RGB RMSE %.6f. The black world, box filter and diffuse emitter are matched. Glass and mirror remain exploratory.</p></html>'%data['Cycles']['rmse'])
(R/'Review.html').write_text('\n'.join(html))
