"""Assemble local evidence without altering the cold masters or the raw studies."""
from pathlib import Path
import json,statistics as st
from PIL import Image, ImageDraw,ImageFont
R=Path('Results')
E=Path('Evidence')
B=Path('../Phase6731/Results')
def load(p):return json.loads(p.read_text())
def save(tag,data):(E/(tag+'.json')).write_text(json.dumps(data,indent=2))
def montage(name,pics,w,h,cols):
 out=Image.new('RGB',(w*cols,(h+40)*((len(pics)+cols-1)//cols)),'#142426')
 draw=ImageDraw.Draw(out)
 font=ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc',16)
 for i,(caption,im) in enumerate(pics):
  x,y=i%cols*w,i//cols*(h+40)
  draw.text((x+12,y+10),caption,font=font,fill='#d3ece3')
  out.paste(im.convert('RGB').resize((w,h),Image.Resampling.LANCZOS),(x,y+40))
 out.save(R/name,quality=96)
for tag in ['Reconstruction','Caustic','Spectrum']:
 Image.open(R/(tag+'.ppm')).save(R/(tag+'.png'))
montage('Validation.png',[(tag,Image.open(R/'StoneCycles'/(tag+'.ppm'))) for tag in ['Metal','Cycles','Error10']],256,256,3)
pics=[]
paths={}
for k,name in zip(['2','3','4','5','Trout'],['Forest','Lupine','River','Waterfall','Trout']):
 paths[name]={}
 for version in ['Ray','RefValley']:
  tag='RefTrout' if k=='Trout' and version=='RefValley' else version+k
  d=B/tag
  config=load(d/'spec.json')['options']
  n=load(d/'path-512.json')[-1]
  paths[name][tag]=dict(gpuMS=n['gpuMS'],spp=n['spp'],first=config.get('first'),shot=config['path'],memory=n['metalBytes'])
  pics.append((f"{name} proxy   /   {tag}   /   {n['spp']} spp   /   {n['gpuMS']:.0f} ms GPU",Image.open(d/(n['name']+'.png'))))
montage('Paths.jpg',pics,512,288,2)
save('paths',paths)
pics=[]
for k,box in [(5,(1030,100,2710,880)),(8,(2100,340,2660,600))]:
 for tag in ['ReleaseE','CascadeB','Habitat']:
  p=B/tag/f'shot-{k}.png'
  if p.exists():pics.append((tag,Image.open(p).crop(box)))
montage('WaterDetail.jpg',pics,472,219,len(pics)//2)
timings=[]
for i in [1,2,3]:
 f=B/f'filmE{i}/Results/15'
 job=load(f/'delivery.json')
 assert job['sha']==load(f/'verified.json')['sha'] and job['total']<900
 timings.append(job)
save('production',timings)
rows=load(B/'Sustain4K/sustain.json')
assert list(range(len(rows)))==[x['frame'] for x in rows]
measure=[]
for n in [24,120,192]:
 if len(rows)<n:continue
 records=rows[:n]
 ms=[x['gpuMS'] for x in records]
 measure.append(dict(frames=n,gpuMean=st.mean(ms),gpuMedian=st.median(ms),p95=sorted(ms)[int(.95*n)],wall=sum(x['wall'] for x in records),metalMax=max(x['metalBytes'] for x in records),maxThermal=max(x['thermal'] for x in records)))
save('sustain',measure)
m=measure[-1]
version='Habitat' if (R/'Habitat.mp4').exists() else 'Water'
clips=load(E/(version+'.json'))
def shot(x):
 return f"""<tr><th><a href="../../Phase6731/Results/{x['tag']}/take.mp4">{x['name']} ↗</a></th><td>{x['first']}</td><td>{x['spp']}</td><td>{x['base']['medianMS']:.0f}</td><td>{x['study']['medianMS']:.0f}</td><td>{x['study']['medianMS']-x['base']['medianMS']:+.0f}</td></tr>"""
pairs=load(E/'seeds.json')
def row(name,data):
 return '<tr><th>'+name+'</th>'+''.join(f"<td>{x['rms']:.4f}</td>" for x in data['checkpoints'])+f"<td>{data['gpu64']:.0f}</td></tr>"
page=f"""<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1">
<title>River Valley • 6.7.4</title><style>
body{{background:#081719;color:#ecf2ea;font:17px/1.54 system-ui;margin:5vw auto;padding:0 4vw;max-width:1140px}}
h1,h2{{font-family:Georgia,serif;font-weight:400;line-height:1.05}}h1{{font-size:clamp(42px,8vw,94px);margin:26px 0}}h2{{font-size:38px;margin:24px 0}}
p{{max-width:78ch;color:#b6c9c4}}a,b,summary{{color:#a5e8ce}}small{{letter-spacing:.13em;color:#eec881}}
section{{padding:36px 0;border-top:1px solid #345052;margin-top:42px}}img,video{{width:100%;height:auto;display:block;margin:16px 0}}video.square{{max-width:480px}}
button{{background:#cae9d7;color:#122522;border:0;padding:11px 16px;border-radius:6px;cursor:pointer;margin:4px}}
table{{width:100%;font-variant-numeric:tabular-nums;font-size:clamp(11px,1.55vw,16px);border-collapse:collapse}}td,th{{border-bottom:1px solid #304342;text-align:right;padding:10px 2px}}th:first-child{{text-align:left}}a{{text-underline-offset:4px}}summary{{cursor:pointer}}</style>
<small>EB ENGINE  /  6.7.4  /  APPLE M1 PRO</small><h1>River Valley</h1>
<p><b>Production • Release E</b> &nbsp; 4K · 24 fps · 60 seconds. Three cold exports took {' / '.join(format(t['total'],'.2f') for t in timings)} seconds. The experiments below are separate. They have no qualified full-film time.</p>
<a href="../../Phase6731/Results/filmE3/Results/15/River-Valley.mp4">Watch the qualified master ↗</a> &nbsp; <a href="../../Phase6731/Results/Review.html">Earlier review ↗</a>
<section><small>01 &nbsp; MOTION</small><h2>Same frame, two builds</h2>
<video id="reel" src="{version}.mp4" muted loop controls playsinline preload=auto></video>
<button onclick="playAt(1)">Play 1×</button><button onclick="playAt(.5)">Half speed</button><button onclick="playAt(.25)">Quarter speed</button>
<script>function playAt(v){{let f=document.getElementById('reel');f.playbackRate=v;f.play()}}</script>
<p>Six one-second excerpts, each scaled to 960 × 540 per side. Five scenes include two views across the falls. Click a scene below for the native study. Median wall milliseconds per frame compare the same 24 frame indices in different sessions. Cold clip startup and thermal conditions can affect these numbers.</p>
<table><tr><th>4K study</th><th>Start</th><th>Samples</th><th>E · ms</th><th>Study · ms</th><th>Δ ms</th></tr>{''.join(map(shot,clips))}</table>
<img src="WaterDetail.jpg" alt="Crest and bubble crops"><p>Connected launch sheet at the lip. Camera-facing bubble disks approximate the curved surface. The last version opens the center to show geometry behind the bubble. No refractive displacement.</p>
<details><summary>Five full-frame still comparisons</summary><img src="../../Phase6731/Results/ReleaseE-Habitat.jpg" alt="Matched production views"></details>
<h2>Five closer views</h2>
<video id="insert" src="Inserts.mp4" controls muted loop></video>
<button onclick="speed(1)">Play 1×</button><button onclick="speed(.25)">Quarter speed</button>
<script>function speed(v){{let f=document.getElementById('insert');f.playbackRate=v;f.play()}}</script>
<p>New camera positions for inspection. The stone fills too much of the foreground. From behind the waterfall, gaps still reveal individual ribbons. The water comparison above uses the first crest study for the fall and dive, and the later open-center bubbles in the trout view.</p>
<details><summary>Insert cameras with and without scan and material changes</summary><img src="../../Phase6731/Results/InsertOff-InsertOn.jpg" alt="Matched review cameras"><p>Both use the connected crest. With the scanned mesh the river camera recorded 2,244 primary hits. Disabling it reduced that count to zero.</p></details>
<h2>Speed trial</h2><video src="../../Phase6731/Results/Flower-LeanBloom.mp4" controls muted loop></video>
<p>Left, 44 samples in 28.53 s. Right, 28 samples in 19.44 s. Interpolation PSNR fell from 40.55 to 39.99 dB. Each clip covers 24 frames. No full-film extrapolation qualifies for release.</p>
<details><summary>All nine speed probes</summary><img src="../../Phase6731/Results/Matched-Lean.jpg" alt="Spatial sample reduction"></details>
<a href="Water.mp4">First hybrid pass</a> · <a href="../../Phase6731/Results/CascadeB-BankScan.jpg">Scan placement</a></section>
<section><small>02 &nbsp; MATERIALS</small><h2>Water on fractured stone</h2>
<img src="Granite.jpg" alt="Dry, damp, wet"><img src="Close.jpg" alt="Dry and wet macro">
<p>Poly Haven · Rock Boulder Cracked · Dimitrios Savva and Dario Barresi · CC0. A stand-in for granite. The rock study uses scanned textures and procedural wetness. In the valley the same mesh uses the world-projected rock shader.</p>
<video class=square src="UVOrbit.mp4" controls muted loop></video>
<details><summary>Independent diffuse check</summary><img src="Validation.png" alt="Metal, Cycles and tenfold error"><p>128² · 512 spp · linear RGB RMSE 0.00187. This check isolates diffuse response and excludes the wet layer.</p></details></section>
<section><small>03 &nbsp; RAY TRANSPORT</small><h2>One sample already exceeds budget</h2>
<p>At 3840 × 2160, the river camera averaged <b>{m['gpuMean']:.0f} ms GPU</b> over {m['frames']} frames. The entire film has 625 ms per frame including encoding. Six path iterations, frozen geometry, moving camera and flow, one sample per pixel. This test excludes full material parity and displaced bubbles.</p>
<details><summary>Five proxy views with GPU times</summary><img src="Paths.jpg" alt="Old and revised exploratory paths"><p>The left proxy uses 8 samples and the right uses 32. These small renders expose missing effects and noise. The tracer approximates the production materials, lighting and water.</p></details>
<h2>How much noise remains?</h2>
<p>Linear RGB RMS difference between two independent seeds at 512 × 288. Decreasing values show lower sampling noise. Shared errors in the material model remain invisible to this test. The last column gives the second run’s cumulative GPU time.</p>
<table><tr><th>Proxy</th><th>1 spp</th><th>4 spp</th><th>16 spp</th><th>64 spp</th><th>64 spp · ms</th></tr>{''.join(row(name,data) for name,data in pairs.items())}</table>
<img src="Reconstruction.png" alt="Sampling comparison"><p>16 spp • filtered • adaptive • pilot excluded from final estimate • independent 4096 spp • sample allocation. Equal sample counts in replay, timing unproven.</p>
<video src="Temporal.mp4" controls muted loop></video><p>Lupine luma crop at quarter resolution. From left to right, 22 samples, previous-frame filter, two-sided filter, and 44 samples.</p>
<a href="Reference.png">Cornell validation</a> · <a href="Transport.png">Material probes</a></section>
<section><small>04 &nbsp; LIGHT IN MEDIA</small><h2>Cloud, water and spectrum</h2>
<img src="Clouds.png" alt="WDAS cloud and supplied reference">
<p>WDAS Cloud © 2017 Disney Enterprises, Inc. Photo reference by Kevin Udy. Cloud adaptations shared under <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>. Supplied Mitsuba reference. The diffusion estimate remains approximate.</p>
<img src="Caustic.png" alt="Refracted photon density"><p>Flat surface and two river instants. The sample density still changes the result too much for production.</p>
<img src="Spectrum.png" alt="Spectral comparisons"><p>Controlled spectral probes. These tests do not change the production color pipeline.</p></section></html>"""
(R/'Review.html').write_text(page)
