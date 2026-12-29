import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
process.chdir(fileURLToPath(new URL('Results/',import.meta.url)))
const read = name=>JSON.parse(readFileSync(name+'.json','utf8'))
const m=read('motion-4'),error=read('error'),paths=read('path-3840')
const films=['','run2/','run3/'].map(p=>read(p+'orbit-3840'))
const lens=read('still-timings')
const fmt=n=>n.toFixed(2)
const seconds=films.map(f=>f.exportSeconds).sort((a,b)=>a-b)
const price=k=>fmt(m[k].gpu.p50)+' ms'
const name={base:'Phase 1 fill',bounce:'Probe lighting',direct:'Sun only',optics:'Surface optics',mist:'Light shafts',lens:'36 steps + lens',fast:'12 steps + lens',scaled:'MetalFX spatial'}
const keyList=['direct','base','bounce','optics','mist','lens','fast','scaled']
const card=(a,b,x,y)=>`<div class="pair">${[[a,x],[b,y]].map(([k,label])=>`<figure><a href="${k}.png"><img loading="lazy" alt="${label||name[k]}" src="${k}.png"></a><figcaption>${label || name[k]+' · '+price(k)}</figcaption></figure>`).join('')}</div>`
function stats(k){
 const x=m[k]
 assert.equal(x.frames.length,24)
 assert(x.frames.every(n=>n>0))
 return `<tr><td><a href="${k}.png">${name[k]}</a></td><td>${price(k)}</td><td>${fmt(x.gpu.p95)} ms</td><td>${fmt(x.wall.p50)} ms</td><td><div class="bar" style="width:${x.gpu.p50/1.7}%"></div></td></tr>`
}
for(const f of films)assert.deepEqual([f.frames.length,f.fps,f.width,f.samples],[120,24,3840,16])
const doc=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Riverbend · Phase 2</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#121917;color:#f7f5e9;font:16px/1.6 system-ui,sans-serif}main{width:min(1350px,92%);margin:4vw auto 10vw}nav,figcaption,.row{display:flex;gap:1.25em;flex-wrap:wrap;align-items:center}nav{justify-content:space-between;border-bottom:1px solid #456057;padding-bottom:16px}nav a,small,dt{letter-spacing:.07em;font:600 12px ui-monospace,monospace;text-transform:uppercase;color:#aed2c2}
a{color:#efc990;text-decoration-thickness:1px;text-underline-offset:4px}h1,h2,h3{font-weight:500;letter-spacing:-.045em;line-height:1.04}h1{font-size:clamp(48px,8vw,112px);margin:.44em 0 .23em}h2{font-size:clamp(34px,4.2vw,56px);margin:.38em 0}h3{font-size:26px}.crop{aspect-ratio:1120/390;max-width:1120px;margin-top:18px}section{margin:76px 0;border-top:1px solid #38413b;padding-top:30px}p{color:#cad4c9;max-width:850px}header p{font-size:21px}img,video{width:100%;display:block;aspect-ratio:16/9;background:#212f29;object-fit:contain}video{aspect-ratio:auto;margin:20px 0}figure{margin:0}figcaption{padding:9px 0;color:#d9e6d9;font-size:14px}.pair{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:25px 0}dl{display:grid;grid-template-columns:repeat(4,1fr);gap:15px;margin:2.5em 0}dd{margin:0;font-size:clamp(22px,3vw,40px);letter-spacing:-.04em;font-variant-numeric:tabular-nums}select,button{font:inherit;color:#fff;background:#263b32;border:1px solid #587869;padding:7px 14px;border-radius:6px}button{cursor:pointer}.bar{height:9px;background:#bfdfbd}.scroll{overflow:auto}table{width:100%;border-collapse:collapse;white-space:nowrap;font-variant-numeric:tabular-nums}td,th{text-align:right;padding:10px;border-bottom:1px solid #354039}td:first-child,th:first-child{text-align:left}td:nth-child(5){width:23%}th{font-size:13px;color:#accebc;font-weight:500}details{padding:10px 0}summary{cursor:pointer;color:#efc990}#wipe{position:relative;margin-top:20px}#wipe img:nth-child(2){position:absolute;inset:0;clip-path:inset(0 50% 0 0)}input{width:100%;accent-color:#b6ddb3}
@media(max-width:670px){dl{grid-template-columns:1fr 1fr}.pair{grid-template-columns:1fr}main{width:94%}header p{font-size:17px}}
</style>
<main>
<nav><small>EB Light Lab &nbsp; / &nbsp; Phase 02</small><div class="row"><a href="#light">Light</a><a href="#paths">Paths</a><a href="#motion">Motion</a><a href="#bench">Benchmarks</a></div></nav>
<header><h1>Riverbend in sunlight</h1><p>One M1 Pro, one camera move, two generations of lighting. Watch the left bank as the light filters through the canopy.</p></header>
<video playsinline controls loop preload="metadata" poster="finalPair.png" src="film-pair.mp4"></video>
<div class="row"><small>Left · Phase 1 &nbsp; / &nbsp; Right · Phase 2</small><a href="orbit-3840.mp4">Original 4K film</a><a href="final64.png">64-sample 4K still</a><a href="lab.png">Lab controls</a></div>
<dl><div><dt>4K · 120 frames</dt><dd>${fmt(seconds[1])} s</dd></div><div><dt>4K · 64× PNG</dt><dd>${fmt(lens.final64.pngSecondsIncludingBake)} s</dd></div><div><dt>Film · Metal allocated</dt><dd>${fmt(films[0].metalBytes/1e9)} GB</dd></div><div><dt>Scene geometry</dt><dd>2.66 M</dd></div></dl>
<p>Recommendation for this shot · native 4K, 16 lens samples, two diffuse bounces and 12 volume steps. The film uses a 3.8 m focal plane. The foreground softens and the riverbank stays sharp. The comparison movie uses two 1280 × 720 panels. Open the native files to judge detail.</p>
<section id="light"><small>01 / Matched stills</small><h2>Move the divider</h2>
<p>The first pair uses 64 samples on both sides. The study menu also includes 4-sample views for isolating individual changes. Select an image in any pair below for the full file.</p>
<div class="row"><label>Left <select id="left"></select></label><label>Right <select id="right"></select></label><button id="swap">Swap</button></div>
<div id="wipe"><img id="b" alt="Right selection" src="final64.png"><img id="a" alt="Left selection" src="../../Results/study64.png"></div>
<input id="position" aria-label="Divider" type="range" value="50">
<h3>Sky visibility and bounced light</h3>
${card('direct','bounce')}
<p>The sun-only test removes ambient fill. The second view samples 21,120 locations with 128 rays each. Sky visibility and up to two diffuse reflections replace the constant fill near the river. Outside the grid the renderer blends back to the older sky model. The direct view retains the original atmosphere and water shader.</p>
${card('base','bounce')}
<h3>Wet stone, thin leaves and refracted water</h3>
${card('bounce','optics')}
<p>The boulder has the same silhouette. Updated shading normals and blended stone textures soften the facets. The leaf shader filters backlighting over a small footprint. Water combines a depth-buffer search for the submerged bed with angle-dependent Fresnel reflection and distance-dependent absorption. Occluded objects can still be missed.</p><figure><img class="crop" loading="lazy" alt="Backlit leaves · Bounce left / optics right" src="leaf.png"><figcaption>Backlit leaves · Bounce left / optics right · matched 560 × 390 crops</figcaption></figure>
<figure><img class="crop" loading="lazy" alt="Riverbed detail" src="bed.png"><figcaption>Riverbed · Bounce left / optics right · matched 560 × 390 crops</figcaption></figure><h3>Scattering and focus</h3>
${card('optics','mist')}
${card('mist','lens')}
<p>The light shafts integrate sun visibility through height-dependent mist. Lens samples move over a 48 mm aperture and converge at the main rock. Four samples make the defocus pattern visible. <a href="lens16.png">Inspect the 16-sample view</a>.</p></section>
<section id="paths"><small>02 / Progressive reference</small><h2>Where the light travels</h2>
${card('sun-640-32','path-640-32','First opaque hit · 32 spp','Multiple scattering · 32 spp')}
${card('path-640-4','path-640-512','4 spp · 640 × 360','512 spp · 640 × 360')}
<div class="scroll"><table><tr><th>Accumulated samples</th><th>Time</th><th>Linear RGB RMSE</th></tr>
${error.convergence.path.map(x=>`<tr><td><a href="path-640-${x.spp}.png">${x.spp}</a></td><td>${fmt(x.wall)} s</td><td>${x.spp===512?'Reference':x.rmse.toFixed(5)}</td></tr>`).join('')}</table></div>
<p>Each checkpoint reuses previous samples. Error is measured before tone mapping against the same run at 512 samples. Shared samples make these estimates optimistic. The final frame retains Monte Carlo noise. This measures convergence of this estimator only.</p>
${card('path-640-512','glass-640-512','River · 512 spp · '+fmt(read('path-640').at(-1).wall)+' s','Dispersive glass · 512 spp · '+fmt(read('glass-640').at(-1).wall)+' s')}
<p>The diagnostic sphere uses Fresnel branching, total internal reflection, three refractive indices and absorption. The sphere is analytic and absent from shadow queries. Channel sampling adds chromatic noise. The foliage approximates thin-sheet transmission. Dense subsurface volumes and focused caustic transport remain open.</p>
${card('hybrid32','path-3840-32','Hybrid · 4K 32× · '+fmt(lens.hybrid32.gpuMS/1000)+' s GPU','Path · 4K 32 spp · '+fmt(paths.at(-1).gpuMS/1000)+' s GPU')}
<p>Same view and geometry. Hybrid samples lens or pixel coverage. Path samples stochastic transport up to seven events and uses a simplified diffuse material and haze model. It omits the hybrid normal maps and shaft integration. The river is darker and visibly noisy. Matching counts do not imply matching work or accuracy. Path times exclude setup and checkpoint files.</p></section>
<section id="motion"><small>03 / Matched motion</small><h2>Buying back frame time</h2>
${card('lens','fast')}
<video src="lens-fast.mp4" controls preload="none" loop poster="budget.png"></video>
<p>36 versus 12 volume samples. Reducing steps saved ${Math.round(100*(1-m.fast.gpu.p50/m.lens.gpu.p50))}% of median GPU time. Average display RGB PSNR was ${fmt(error.lensTofast.meanPSNR)} dB. The shorter integration introduces extra grain near shafts.</p><figure><img class="crop" loading="lazy" alt="Light shafts · 36 steps left / 12 steps right" src="mist-detail.png"><figcaption>Light shafts · 36 steps left / 12 steps right · matched 560 × 390 crops</figcaption></figure>
${card('fast','scaled')}
<video src="fast-scaled.mp4" controls preload="none" loop poster="scale.png"></video>
<p>Native versus 2560 × 1440 reconstructed with MetalFX spatial scaling. Both outputs are 3840 × 2160. Scaling saved ${Math.round(100*(1-m.scaled.gpu.p50/m.fast.gpu.p50))}% versus native 12-step rendering. Average PSNR was ${fmt(error.fastToscaled.meanPSNR)} dB. Prefer native for small moving leaves. Both previews show every fifth frame at 6 fps for inspection. These are sampled motion tests. <a href="error.json">See measurements</a>.</p><figure><img class="crop" loading="lazy" alt="Foliage · Native left / MetalFX right" src="reconstruction.png"><figcaption>Foliage · Native left / MetalFX right · matched 560 × 390 crops</figcaption></figure></section>
<section id="bench"><small>04 / Apple M1 Pro · 16 GPU cores · 16 GB</small><h2>Measured costs</h2>
<p>Four samples, 24 camera positions, eight variants per position, rotating order. Each mode gets one still warm-up. GPU times sum command-buffer durations. Wall times include waits, exclude saving images and exclude the shared ${fmt(m.configuration.bake.wallSeconds)} s preparation. The last row includes MetalFX and the output copy. These are offscreen timings.</p>
<div class="scroll"><table><tr><th>Stage</th><th>GPU p50</th><th>GPU p95</th><th>Wall p50</th><th></th></tr>${keyList.map(stats).join('')}</table></div>
<h3>Five-second native export · 4K, 24 fps, 16 samples</h3>
<div class="scroll"><table><tr><th>Job</th><th>With bake and encode</th><th>With initialization</th><th>GPU p95</th></tr>
${films.map((f,i)=>`<tr><td><a href="${['','run2/','run3/'][i]}orbit-3840.json">Run ${i+1}</a></td><td>${fmt(f.exportSeconds)} s</td><td>${fmt(f.processSeconds)} s</td><td>${fmt(f.gpuMS.p95)} ms</td></tr>`).join('')}</table></div>
<p>The Phase 1 median was 43.66 s in a different session. Phase 2 took ${fmt(seconds[1])} s at the median. Jobs include scene acceleration and probe setup, rendering, readback and H.264 finalization. Metal allocation is a snapshot and overlaps process memory. Separate timings varied substantially with machine load. Do not infer the full Valley budget from five seconds.</p>
<p><a href="motion-4.json">Interleaved timings</a> · <a href="still-timings.json">Single still trials</a> · <a href="path-3840.json">4K path trace</a> · <a href="../../Results/Review.html">Phase 1</a></p>
</section></main>
<script>
const items=[['../../Results/study64','First light 64×'],['final64','Hybrid 64×'],...Object.entries(${JSON.stringify(name)}),['path-3840-32','Path 32 spp'],['hybrid32','Hybrid 32×']]
const pick=id=>document.getElementById(id),left=pick('left'),right=pick('right')
for(const list of [left,right]) for(const [file,label] of items) list.add(new Option(label,file))
right.selectedIndex=1
function sync(){pick('a').src=left.value+'.png';pick('b').src=right.value+'.png'}
left.onchange=right.onchange=sync
pick('swap').onclick=()=>{const i=left.selectedIndex;left.selectedIndex=right.selectedIndex;right.selectedIndex=i;sync()}
pick('position').oninput=e=>pick('a').style.clipPath='inset(0 '+(100-e.target.value)+'% 0 0)'
</script></html>`
for(const [,file] of doc.matchAll(/(?:src|href|poster)="([^"]+)"/g))if(!file.startsWith('#'))assert(existsSync(file),file)
new Function(doc.split('<script>')[1].split('</script>')[0])
writeFileSync('Review.html',doc)
console.log('verified review and three export logs',seconds)
