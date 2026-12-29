import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('../Results/',import.meta.url)))
const json = name => JSON.parse(readFileSync(name+'.json','utf8'))
const baseline = json('baseline'), sweep=json('sweep'), boot=json('startup'),dual=json('dual')
const films=[1,2,3].map(i=>json('trial-'+i))
const median = values => [...values].sort((a,b)=>a-b)[Math.floor(values.length/2)]
const fix=n=>n.toFixed(2)
function video(name,w,n) {
 const stream=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_entries','stream=width,height,nb_read_frames,r_frame_rate','-of','json',name])).streams[0]
 assert.deepEqual([stream.width,stream.height,+stream.nb_read_frames,stream.r_frame_rate],[w,w*9/16,n,'24/1'])
}
video('riverHD.mp4',1920,384)
video('move4K.mp4',3840,24)
video('orbit-3840.mp4',3840,120)
assert.equal(baseline.runs.length,12)
assert.equal(dual.independentReplay,true)
assert.equal(dual.frames.length,120)
assert.equal(sweep.length,6)
for(const row of [...films,...sweep,dual]){
 assert(row.frames.every(x=>Number.isFinite(x)&&x>0))
 assert(row.wallSamples.length===row.frames.length)
}
for(const film of films) {
 assert.equal(film.frames.length,120)
 assert.equal(film.samples,16)
 assert.equal(film.width,3840)
}
for(const row of sweep)assert.equal(row.pngSeconds.length,3)
const rows=Object.entries({'stillHD.png':'1080p still · 8 samples','still4K.png':'4K still · 8 samples','riverHD.mp4':'River Light · 1080p · 16 s','move4K.mp4':'Crane · 4K · 1 s'})
const final=films[2], passes=['Beauty','Base color','Normals','Sun visibility','Depth','Direct light']
const chart=final.wallSamples.map((v,i)=>`<rect x="${i*6}" y="${100-100*v/final.wallMS.max}" width="5" height="${100*v/final.wallMS.max}"><title>Frame ${i+1} · ${fix(v)} ms</title></rect>`).join('')
const html=`<!doctype html><html lang="en"><meta charset="utf-8"><title>First light · EB Engine</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
*{box-sizing:border-box}body{margin:0;background:#101917;color:#e8efe8;font:17px/1.6 system-ui,sans-serif}
main{width:min(1160px,92vw);margin:5vw auto 12vw}h1,h2{font-weight:500;letter-spacing:-.055em;line-height:1.06;margin:.35em 0}h1{font-size:clamp(48px,9vw,108px)}h2{font-size:clamp(34px,5vw,59px);margin-top:1.6em}
p{max-width:820px;color:#bdd0c7}small,th{font:13px/1.4 ui-monospace,monospace;color:#b7e7bc;text-transform:uppercase;letter-spacing:.06em}
a{color:#e9c18b;text-underline-offset:4px}video,img{width:100%;display:block;margin:18px 0;border-radius:6px}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}.scroll{overflow:auto}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;white-space:nowrap}th,td{text-align:right;padding:14px 10px;border-bottom:1px solid #354039}th:first-child,td:first-child{text-align:left}figure{margin:0;position:relative}figure img{margin:0}#before{position:absolute;inset:0;clip-path:inset(0 50% 0 0)}input{width:100%;accent-color:#a4dbac}svg{fill:#a4dbac;background:#192723;width:100%}summary{cursor:pointer;padding:12px 0}
@media(max-width:640px){.grid{grid-template-columns:1fr}body{font-size:15px}}</style>
<main><small>EB Engine 3.0 &nbsp; / &nbsp; Gates 00 + 01 &nbsp; / &nbsp; ${boot.device} · 16 GB</small>
<h1>First light</h1>
<p>A five-second camera orbit through a procedural riverbank. Native 4K, 24 fps, 16 jittered raster samples per frame. The median of three encoded exports was <b>${fix(median(films.map(f=>f.exportSeconds)))} seconds</b>.</p>
<video controls playsinline loop preload="none" poster="bend-3840-16.png" src="orbit-3840.mp4"></video>
<a href="orbit-3840.mp4">4K film</a> · <a href="bend-3840-16.png">16-sample still</a> · <a href="study64.png">64-sample study</a> (1.85 s, one trial) · <a href="lab.png">Render Lab</a>
<h2>00 / The baseline</h2>
<p>River Light in the existing Electron/WebGPU app on AC power. From a loaded project, we timed each queued export through its completion message, polling every 35 ms. Each file was decoded before the next run. Last-run files are linked. The crane test compresses the opening shot to one second.</p>
<div class="grid"><img src="stillHD.png" alt="River Light baseline"><video controls preload="metadata" src="riverHD.mp4"></video></div>
<div class="scroll"><table><tr><th>2.0 export</th><th>1</th><th>2</th><th>3</th><th>Median</th></tr>
${rows.map(([name,label])=>{const vals=baseline.runs.filter(x=>x.name===name).map(x=>x.seconds);assert.equal(vals.length,3);return '<tr><td><a href="'+name+'">'+label+'</a></td>'+[...vals,median(vals)].map(v=>'<td>'+fix(v)+' s</td>').join('')+'</tr>'}).join('')}</table></div>
<p><a href="baseline.json">Camera keys, controls and timings</a> · <a href="legacy-assets.sha256">Asset hashes</a> · <a href="hardware.txt">Hardware</a></p>
<h2>01 / The native riverbank</h2>
<p>Drag to compare the original Metal frame on the left with the final still on the right. Same camera, revised planting, curved leaves, denser pine branches, rock geometry, lighting, haze and sampling. This is an art and renderer comparison across drafts. River Light is a separate scene.</p>
<figure><img src="bend-3840-16.png" alt="Final riverbank"><img id="before" src="first-light.png" alt="Early draft"></figure>
<input type="range" aria-label="First frame share" oninput="document.getElementById('before').style.clipPath='inset(0 '+(100-this.value)+'% 0 0)'">
<div class="grid"><a href="second.png">02 · Leaf and light study<img src="second.png" alt="Second study"></a><a href="third.png">03 · Tree detail study<img src="third.png" alt="Third study"></a></div>
<p>${boot.triangles.toLocaleString('en-US')} triangles. Startup to renderer ready took ${fix(boot.readySeconds)} s, including a ${fix(boot.shadowMS)} ms GPU shadow bake. Timing starts inside the process. The scene uses rasterized direct sunlight, ambient fill, approximate leaf transmission, a planar reflection, screen-space bed distortion, absorption, animated ripples and shadow-sampled haze.</p>
<div class="scroll"><table><tr><th>Width / samples</th><th>Frames</th><th>GPU p50</th><th>GPU p95</th><th>PNG median</th><th>Metal MB</th></tr>
${sweep.map(r=>`<tr><td><a href="bend-${r.width}-${r.samples}.png">${r.width} · ${r.samples}×</a></td><td>${r.frames.length}</td><td>${fix(r.gpuMS.p50)} ms</td><td>${fix(r.gpuMS.p95)} ms</td><td>${fix(median(r.pngSeconds))} s</td><td>${Math.round(r.metalBytes/1e6)}</td></tr>`).join('')}</table></div>
<p>Warmed offscreen moving frames. Percentiles use nearest rank. Still medians include rendering, CPU readback and PNG writing across three attempts. Short sweeps cannot establish a sustained display rate. <a href="sweep.json">Raw sweep</a> · <a href="startup.json">Initialization</a></p>
<h2>The five-second export</h2>
<div class="scroll"><table><tr><th>4K · 16×</th><th>Export</th><th>With startup</th><th>GPU p95</th><th>Peak RSS</th></tr>
${films.map((f,i)=>`<tr><td><a href="trial-${i+1}.json">Run 0${i+1}</a></td><td>${fix(f.exportSeconds)} s</td><td>${fix(f.processSeconds)} s</td><td>${fix(f.gpuMS.p95)} ms</td><td>${Math.round(f.memory.peakRSSBytes/1e6)} MB</td></tr>`).join('')}</table></div>
<p>Run 03 · time through each frame write to the encoder pipe, including GPU waits and readback. Tallest bar ${fix(final.wallMS.max)} ms. Whole-job duration includes the final VideoToolbox flush. Peak RSS is the renderer process only. Metal bytes and RSS overlap.</p>
<svg viewBox="0 0 720 100" role="img" aria-label="Wall time for 120 frames">${chart}</svg>
<p>Two earlier attempts hit a GPU address fault. Capping submissions at four samples and bounding texture indices together allowed the three recorded runs to complete. The individual cause remains unproven. This test does not establish the full Valley film budget.</p>
<h2>Where the time went</h2>
<p>Separate serialized 16× trace, in GPU milliseconds. Extra waits change scheduling, so use this trace for relative costs only. Water includes screen-space occlusion, volumetric light and accumulation.</p>
${Object.entries(sweep.at(-1).serialPassMS).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<div>${k} &nbsp; ${fix(v)} ms<div style="height:7px;background:#edbb85;width:${v/Math.max(...Object.values(sweep.at(-1).serialPassMS))*100}%"></div></div>`).join('')}
<details open><summary>1080p pass inspection · 4 samples</summary><div class="grid">${passes.map((p,i)=>`<a href="pass-${i}.png">${p}<img loading="lazy" src="pass-${i}.png" alt="${p}"></a>`).join('')}</div></details>
<h2>One clock, two cameras</h2>
<div class="grid"><img src="viewA.png" alt="1080p camera"><img src="viewB.png" alt="720p camera"></div>
<p>120 paired snapshots rendered sequentially to independent 1080p and 720p textures. Pair wall p50 ${fix(dual.wallMS.p50)} ms, p95 ${fix(dual.wallMS.p95)} ms. At frame 60 a third, smaller surface sought to frame zero. The second camera remained byte-identical before and after replay. Physical outputs, sync and projector latency remain untested. <a href="dual.json">View test</a></p>
<h2>Review decision</h2>
<p>Look at the foliage in motion, the flat facets along the rock and the shallow water highlights. The next proposed experiment compares this direct-light image against bounced light and better reflection and transmission models. Save the current camera and budget as the control. Phase 2 is pending review.</p></main></html>`
for(const [,file] of html.matchAll(/(?:src|href|poster)="([^"]+)"/g))assert(existsSync(file),file)
writeFileSync('Review.html',html)
console.log('Verified movies, traces, independent views and local review links')
