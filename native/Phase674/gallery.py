"""Generate local review with native frame links. No grading of the comparison images."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import statistics,json
from review_sections import denoising,history,paired,layers
R=Path('Results')
B=Path('../Phase6731/Results')
E=Path('Evidence')
def read(p):return json.loads(p.read_text())
def board(file,items,cols,w,h):
 out=Image.new('RGB',(w*cols,(h+44)*(len(items)//cols)),'#11282b')
 d=ImageDraw.Draw(out)
 for i,(caption,img) in enumerate(items):
  x=i%cols*w;y=i//cols*(h+44)
  d.text((x+12,y+11),caption,fill='#dbeadc',font=ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc',17))
  out.paste(img.convert('RGB').resize((w,h),Image.Resampling.LANCZOS),(x,y+44))
 out.save(R/file,quality=96)
items=[]
for id,name,box in [(3,'Lupine',(1430,390,2060,690)),(5,'Lip',(1100,105,2780,905)),(8,'Air bubbles',(1990,345,2620,645))]:
 for t,label in [('ReleaseE','Release E'),('FieldC','Study C')]:
  items.append((name+'    /    '+label,Image.open(B/t/f'shot-{id}.png').crop(box)))
board('DetailReview.jpg',items,2,588,280)
items=[]
for name,title in [('StoneCycles','Diffuse'),('CoatCycles','Water film'),('ThinCycles','Thin transmission')]:
 for t in ['Metal','Cycles','Error10']:
  items.append((title+'   /   '+t,Image.open(R/name/(t+'.ppm'))))
board('Calibration.png',items,3,298,298)
Image.open(R/'Flux.ppm').save(R/'Flux.png')
def motion(name):
 a,b=read(B.parent/'Evidence'/f'{name}.json')
 def tr(r):return f"<tr><th>{r['tag']}</th><td>{r['wall']:.2f} s</td><td>{r['motion']['mean']:.2f} dB</td><td>{r['motion']['worst']['frame']}</td><td>{r['motion']['worst']['db']:.2f} dB</td></tr>"
 return f'<video src="../../Phase6731/Results/{name}.mp4" controls muted loop preload=none></video><table><tr><th>Build</th><th>24 frames</th><th>Motion</th><th>Worst index</th><th>Worst score</th></tr>'+tr(a)+tr(b)+'</table>'
def row(x):
 a=x['baseline']['medianMS'];b=x['study']['medianMS']
 return f"""<tr><th><a href="../../Phase6731/Results/{x['tag']}/take.mp4">{x['subject']} ↗</a></th><td>{x['index']}</td><td>{x['samples']}</td><td>{a:.0f}</td><td>{b:.0f}</td><td>{b-a:+.0f}</td></tr>"""
def show():
 rows=read(E/'finalists.json')
 traces=read(E/'primary.json')
 panels=[]
 for i,subject in zip([2,3,4,5,8],['Forest','Lupine','Rock','Falls','Trout']):
  for n in [4,512]:
   panels.append((f'{subject} proxy   /   {n} spp',Image.open(B/f'LinearS{i}N0/path-320-{n}.png')))
  panels.append(('Material ID   /   pinhole',Image.open(R/f'ID{i}.ppm')))
 board('Primary.png',panels,3,320,180)
 tests=''.join(f"""<tr><th>{name}</th><td>{d['hits']}</td><td>{len(d['repeatDifferences'])}</td><td>{d['errors'][3]['rms']:.4f}</td><td>{d['errors'][-1]['rms']:.4f}</td><td>{sum(d['gpuMS'])/2000:.2f}</td></tr>""" for name,d in zip(['Forest','Lupine','Rock','Falls','Trout'],traces.values()))
 alloc=read(E/'allocation.json')
 film=read(E/'filmC.json')
 production=read(E/'rechecked.json')
 def per(i,name):
  base=sum(p['shots'][i]['seconds'] for p in production)/3
  actual=film['shots'][i]['seconds']
  return f"<tr><th>{name}</th><td>{film['shots'][i]['spp']}</td><td>{base:.2f}</td><td>{actual:.2f}</td><td>{actual-base:+.2f}</td></tr>"
 styles=(R/'Review.html').read_text().split('<style>')[1].split('</style>')[0]
 html=f"""<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>River Valley • Independent review</title><style>{styles}video{{background:#142c30}}details{{margin:20px 0}}summary{{font-weight:600}}.pixel{{image-rendering:pixelated}} a{{text-decoration-thickness:1px}}</style>
<small>EB ENGINE &nbsp; / &nbsp; 6.7.4 &nbsp; / &nbsp; M1 PRO</small>
<h1>Light under water</h1>
<p><b>Study C • independent review pending</b><br>Release E remains production. Its three verified 4K exports took 837.37, 835.03 and 843.73 seconds. Study C took <b>{film['seconds']:.2f} seconds</b> in one fresh 4K export. That is {abs(film['margin']):.2f} seconds {"under" if film['under900'] else "over"} the 900-second limit. A single trial cannot qualify a replacement.</p>
<a href="../../Phase6731/Results/filmE3/Results/15/River-Valley.mp4">Qualified film ↗</a> &nbsp; <a href="../../Phase6731/Results/filmFieldC1/Results/15/River-Valley.mp4">Study C full film ↗</a> &nbsp; <a href="Review.html">Earlier reference studies ↗</a>
<details open><summary>Cold export breakdown for all eight shots</summary>
<table><tr><th>Shot</th><th>Samples</th><th>E avg · s</th><th>C · s</th><th>Δ s</th></tr>{''.join(per(i,n) for i,n in enumerate(['Valley','Canopy','Forest','Lupine','River','Waterfall and dive','Flight','Sunset']))}</table>
<p>Release E is the mean of three earlier exports. Study C is a single cold export. Setup, simulation, joining and color tagging are counted in delivery, outside the shot times. Each film is 1,440 frames at 24 fps. Integrity verification follows delivery.</p></details>
{paired()}
<details><summary>Watch both complete exports in sync · 60 s</summary>
<video src="FullPair.mp4" muted controls playsinline loop preload="none"></video>
<p>Matched by presentation frame. Release E on the left and Study C on the right.</p></details>
<section><small>01 &nbsp; FIVE MATCHED CAMERAS</small><h2>Same 24 frames in each build</h2>
<video id="main" poster="DetailReview.jpg" src="Finalists.mp4" muted loop controls playsinline></video>
<button onclick="watch(1)">Play 1×</button><button onclick="watch(.5)">Half speed</button><button onclick="watch(.25)">Quarter speed</button>
<script>function watch(speed){{const player=document.getElementById('main');player.playbackRate=speed;player.play()}}</script>
<p>Release E on the left, Study C on the right. The comparison is scaled to 960 × 540 per side. Each link opens the full 4K study. Timing is the median wall time per frame in milliseconds. The reference frames come from a full export and the new ones from separate short runs.</p>
<table><tr><th>4K</th><th>Start</th><th>Samples</th><th>E</th><th>C</th><th>Δ ms</th></tr>{''.join(row(x) for x in rows)}</table>
<img src="DetailReview.jpg" alt="Lupine, crest and bubble details compared">
<details><summary>All five production stills</summary><img src="../../Phase6731/Results/ReleaseE-FieldC.jpg" alt="Release E and C"></details>
<details><summary>Close-up cameras against the previous experiment</summary><img src="../../Phase6731/Results/InsertOn-DetailC.jpg" alt="Previous study and C"></details></section>
<section><small>02 &nbsp; WATER IN MOTION</small><h2>Behind the falls</h2>
<p>The first continuous sheet reduced motion stability. Smoothing the smaller features brought the second version above the prior score. The sheet still uses ballistic motion with procedural breakup. The score measures predictability between frames, so softer images can score higher.</p>
{motion('Behind-VeilB')}
<details><summary>First attempt with greater flicker</summary>{motion('Behind-VeilA')}</details>
<h2>Refraction through bubbles</h2>
<p>The underwater camera reuses the unused reflection texture for a nearest-bubble mask. Two refracted interfaces sample scene color. Missing or offscreen rays fall back to the original background. Overlapping bubbles do not trace through one another.</p>
{motion('Fish-LensB')}
<details><summary>Unfiltered version</summary>{motion('Fish-LensA')}</details>
<h2>Light on the riverbed</h2>
<p>Moving surface normals redirect sunlight into four depth layers. The maps show 409,600 rays, 2,560,000 rays, their absolute difference amplified 20× and the next frame at the lower count. The same sun shadow controls direct light. This test covers the pool and leaves the older surface treatment outside it.</p>
<img class=pixel src="Flux.png" alt="Photon density at 75 cm and the next frame">
{motion('LensB-PhotonFilm')}
<p>PhotonFilm includes diagnostic map readback. This changes timing. All motion rows use the sum of 24 frame times without setup or close.</p></section>
<section><small>03 &nbsp; INDEPENDENT RENDERER CHECKS</small><h2>Metal and Blender Cycles</h2>
<p>128 × 128, 512 samples. Linear RGB RMS differences of 0.00187, 0.00422 and 0.00202. The film test uses a smooth dielectric coat over darkened diffuse stone. Thin transmission uses the same mesh to isolate the lobe. Neither test validates the complete layered production material.</p>
<img src="Calibration.png" alt="Metal, Cycles and amplified differences">
<h2>Camera and geometry checks</h2>
<p>4 and 512 samples per pixel, followed by the unjittered primary material IDs. At 320 × 180 these are small transport proxies. Their material approximations, static geometry and water treatment differ from the hybrid film. The error columns compare independent seeds in linear RGB. The last column gives mean GPU seconds for a 512-sample still.</p>
<img src="Primary.png" alt="Five proxy pairs and primary hit maps">
<table><tr><th>Camera</th><th>Hits</th><th>Different pixels</th><th>64 spp</th><th>512 spp</th><th>GPU s</th></tr>{tests}</table>
<p>Repeat differences are reported even when the intersection distance agrees. The ID view excludes the procedural water interface and camera-facing bubbles.</p>
<details><summary>Worst motion frames from the water studies</summary><img src="Worst.jpg" alt="Candidate worst interpolation frame beside matching control"></details>
{layers()}
{denoising(board)}
<h2>Adaptive sampling</h2><p>Across five seeds on the 96² room, adaptive sampling took 13.46 ms on average and reached 0.0692 RMS error. The closest fixed runs averaged 13.59 ms and 0.0794 RMS. Timings include the pilot and tile allocation. This comparison excludes pipeline compilation, file I/O and scene loading.</p>
<details><summary>Which tiles lost detail</summary><p>Blue, green and yellow indicate 8, 16 and 32 samples. The outlined tile has the largest increase in RMS relative to the closest timed fixed run. Paired mean signed change was {alloc['pairedBias']:.6f} with standard error {alloc['standardError']:.6f}. Five seeds cannot establish absence of bias.</p><img src="Allocation.png" alt="Every allocation map and the largest local regression for each seed"></details>
<a href="Review.html">See the room, cloud, rock and path studies ↗</a></section>{history()}</html>"""
 (R/'ReviewC.html').write_text(html)
if (E/'finalists.json').exists():show()
