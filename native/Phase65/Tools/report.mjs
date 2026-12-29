import {readFileSync,writeFileSync,statSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('../Results/',import.meta.url)))
const read=p=>readFileSync(p,'utf8')
const load=p=>JSON.parse(read(p+'.json'))
const data=load('metrics'),delta=load('differences')
const budgets=['15','30','55']
const ready=budgets.filter(m=>data[m])
const trial=budgets.map(m=>load('test'+m+'/study'))
const marks=[146,96,96,96,96,96,84,60,155]
const cue=[0,8,16,24,32,40,48,55,40]
const names=['Cloud descent','Canopy','Through branches','Lupine focus pull','River bend','Waterfall','Flock','Golden hour','Below the surface']
const notes=[
'The updated terrain uses neighboring heights to smooth the ridge. Rock bands and snow depend on slope and shelter. Compare the right peaks and the trees emerging through the mist.',
'The thinner veil separates successive tree lines. The conifers still share a recognizable silhouette. Watch the fine needles against the brightest sky.',
'Contact shading samples nearby depth and color. Look at the leaf clusters against the gaps between trunks. Wind motion uses the same clock for every version.',
'Finer lens sampling reduces repeated edges on the blurred leaves. The new lens has a smaller aperture, so the comparison to Phase 6 also changes depth of field. Repeated petal shapes remain visible.',
'The foreground boulders have more subdivisions, wet mineral bands and patchy lichen. Foam coverage is lower so more of the reflected forest is visible.',
'Overlapping sheets eliminate the rectangular holes in the earlier falls. Falling streaks use ballistic travel time. Spray collects at the impact line. The close view still shows ribbons.',
'The head and body use smooth ellipsoid normals. Overlapping flight feathers taper along a raised center. Look for changes in thin wing edges against the ridge.',
'The descending sun moves direct shadows. Color balance changes with brightness. The indirect probes are fixed during the shot.',
'Rounder bubble geometry replaces the diamonds. A smaller iris, softer fin bands and a more distant school reduce obstruction near the lens. The fish follow authored paths.'
]
const fmt=s=>Math.floor(s/60)+'m '+(s%60).toFixed(1)+'s'
const num=x=>x.toFixed(1)
const link=(url,text)=>'<a href="'+url+'">'+text+' ↗</a>'
const table=(head,rows)=>'<div class="scroll"><table><thead><tr>'+head.map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(t=>'<td>'+t+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
const labels=['Phase 6','15 min','30 min','55 min']
const still=(i,k)=>k?'test'+budgets[k-1]+'/shot-'+i+'.png':'before'+i+'.png'
const movie=m=>m+'/River-Valley.mp4'
const rnd=Math.round
const shot=i=>i===8?5:i
const median=(i,j)=>{
 const rows=trial[j].filter(x=>x.shot===i).map(x=>x.ms).sort((a,b)=>a-b)
 if(rows.length!==3)throw Error('Incomplete study')
 return '<b>'+rnd(rows[1])+'</b><small>'+rnd(rows[0])+' – '+rnd(rows[2])+'</small>'
}
let html=read('../Tools/review.html').split('<script>')[0].replace('Film Lab','Light Lab')
html+=`<style>
body{background:#101816}em,a,th{color:#c4d9a6}main{padding-top:42px}h1{font-size:clamp(52px,8vw,100px)}
.options{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:18px 0}
select,button{font:inherit;padding:7px 14px;border:1px solid #688267;background:#172922;color:#e0efcf;border-radius:18px;cursor:pointer}
.quad{display:grid;grid-template-columns:1fr 1fr;gap:3px}.quad a{position:relative}.quad span{position:absolute;top:8px;left:8px;padding:3px 10px;background:#101816e3;color:white;font:12px/1.6 ui-monospace,monospace;border-radius:3px}
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}.cards div{border-top:1px solid #557362;padding:12px 0}.cards strong{display:block;font-size:clamp(19px,3.5vw,44px);font-weight:400;line-height:1.5}
video{max-height:78vh}section{margin-top:52px}section h2{margin:12px 0}p{max-width:88ch}small{line-height:1.5}.scroll{margin:18px 0}
@media(max-width:700px){.quad span{font-size:10px;top:2px;left:2px}.cards{gap:5px}.cards small{font-size:11px}}
</style><main><em>EB ENGINE　 /　 06.5　　•　　M1 PRO</em><h1>River Valley</h1>
<p>One minute through the valley. Eight shots, three export budgets and a closer look at the waterline. Every profile renders 3,840 × 2,160 natively at 24 fps.</p>
<nav><a href="#cost">Benchmarks</a><a href="#gallery">Compare shots</a><a href="#verify">Verification</a></nav>`
html+='<h3>Actual time to export the same 60 seconds</h3><div class="cards">'+budgets.map(m=>'<div>'+(data[m]?link(movie(m),m+' min budget'):m+' min budget')+'<strong>'+(data[m]?fmt(data[m].seconds):'Rendering…')+'</strong><small>'+(data[m]?num(Math.abs(data[m].margin))+' s '+(data[m].margin>0?'under':'over')+' budget':'Full timing pending')+'</small><div style="background:#24362e;margin:12px 0"><div style="padding:0;background:#b4cf98;height:8px;width:'+(data[m]?Math.min(100,data[m].seconds/36):0)+'%"></div></div></div>').join('')+'</div>'
html+='<p>The three videos play at the same speed. The longer exports spend more time sampling the same scene. On the cloud frame, just '+delta[0][2].percent.toFixed(2)+'% of pixels changed by 8 or more levels in any color channel between 15 and 55 minutes. On the flower frame it was '+delta[3][2].percent.toFixed(2)+'%. The most useful place to compare is <a href="#s3">the blurred leaves behind the flowers</a>.</p>'
html+='<details open><summary>Where do the profiles differ?</summary><p>White marks a larger difference. This diagnostic amplifies the largest RGB change at each pixel by 12× before resizing. It measures change, not whether an image looks better.</p><div class="options"><select id="target" aria-label="Shot">'+names.map((n,i)=>'<option value="'+i+'" '+(i===3?'selected':'')+'>'+n+'</option>').join('')+'</select><select id="levels" aria-label="Profiles"><option value="02">15 vs 55</option><option value="01">15 vs 30</option><option value="12">30 vs 55</option></select><span id="pct"></span></div><div class="quad"><img id="original" alt="Lower budget"><img id="map" alt="Amplified absolute difference"></div></details>'
html+=table(['Pixels changing ≥8 / 255','15 vs 30','30 vs 55','15 vs 55'],names.map((n,i)=>['<a href="#s'+i+'">'+n+'</a>',...delta[i].map(v=>v.percent.toFixed(2)+'%')]))
if(existsSync('comparison.mp4')&&existsSync('comparison.json')){
 const v=load('comparison').streams[0]
 if(v.nb_read_frames!=='1440'||v.r_frame_rate!=='24/1')throw Error('Preview failed')
 html+='<video id="player" poster="grid7.png" src="comparison.mp4" controls playsinline muted loop preload="metadata"></video><p>Top row · Phase 6 and 15 minutes. Bottom row · 30 and 55 minutes. Each synchronized preview is 960 × 540. Use the full-resolution links above for final judgment.</p>'
}else html+='<img src="grid7.png" alt="Golden hour in four profiles">'
html+='<section id="cost"><em>01　 /　 FRAME COST</em><h2>Where the time goes</h2><p>Three trials at the same frame per shot. Times are median render milliseconds with minimum and maximum beneath. Encoding and file writing are excluded here.</p>'
html+=table(['Marker','Samples per pixel','15 min','30 min','55 min'],names.slice(0,8).map((n,i)=>['<a href="#s'+i+'">'+n+'</a>',trial.map(t=>t.find(x=>x.shot===i).samples).join(' / '),...budgets.map((m,j)=>median(i,j))]))
if(ready.length){
 html+='<h3>Complete shot times in seconds</h3><p>Each number links to a shot. The full export also includes setup, simulation, assembly and a lossless BT.709 metadata pass.</p>'
 html+=table(['Shot','Frames',...ready.map(m=>m+' min')],names.slice(0,8).map((n,i)=>[n,i<6?192:i===6?168:120,...ready.map(m=>link(m+'/shot'+i+'.mp4',num(data[m].shots[i].seconds)))]))
}
html+='</section><section id="gallery"><em>02　 /　 VISUAL REVIEW</em><h2>Side by side</h2><nav>'+names.map((n,i)=>'<a href="#s'+i+'">'+n+'</a>').join('')+'</nav><p>Open any still at full resolution. Phase 6 uses the decoded viewing edition. The new stills are captured before video compression. The underwater still is a second view of the same timed shot.</p>'
for(const i of [0,1,2,3,4,5,8,6,7]){
 const frame=cue[i]*24+marks[i]
 html+='<article id="s'+i+'"><h3>'+names[i]+'　<em>FRAME '+frame+'</em></h3><p>'+notes[i]+'</p>'
 html+='<div class="options"><button class="crop" aria-pressed="false">Inspect pixel crops</button>'+(existsSync('comparison.json')?'<button data-frame="'+frame+'">Play this shot</button>':'')+'</div>'
 html+='<div class="quad">'+labels.map((l,k)=>'<a href="'+still(i,k)+'"><img loading="lazy" src="wide'+i+'-'+k+'.jpg" data-wide="wide'+i+'-'+k+'.jpg" data-crop="detail'+i+'-'+k+'.png" alt="'+names[i]+' · '+l+'"><span>'+l+'</span></a>').join('')+'</div>'
 html+='<details><summary>Compare any two crops with a wipe</summary><div class="options">'+[0,3].map((v,j)=>'<select aria-label="'+(j?'Right':'Left')+' profile">'+labels.map((label,k)=>'<option value="detail'+i+'-'+k+'.png" '+(v===k?'selected':'')+'>'+label+'</option>').join('')+'</select>').join('')+'</div><div class="pair wipe"><img loading="lazy" src="detail'+i+'-0.png" alt="Left crop"><img loading="lazy" src="detail'+i+'-3.png" alt="Right crop"></div><input type="range" aria-label="Wipe position" value="50"></details></article>'
}
html+='</section><section id="verify"><em>03　 /　 SUSTAINED LOAD</em><h2>Delivery checks</h2>'
if(ready.length){
 html+=table(['Run','p50 ms','p95','p99','Worst','GPU mean','Readback','Pipe','Thermal'],ready.map(m=>{const d=data[m];return [link(m+'/verified.json',m+' min'),...d.quantiles.map(num),num(d.mean.gpu),num(d.mean.read),num(d.mean.pipe),d.thermal.map(x=>['Nominal','Fair','Serious','Critical'][x]).join(', ')]}))
 html+=table(['Run','Setup s','Finish s','First 10m ms/frame','Last 10m','Peak RSS GB','Metal GB'],ready.map(m=>{const d=data[m];return [link(m+'/run.json',m+' min'),num(d.setup),num(d.finish),...d.windows.map(x=>num(x.mean)),(d.rss/1e9).toFixed(2),(d.metal/1e9).toFixed(2)]}))
}
html+='<p>Each completed run starts with a fresh simulation folder. Build, asset import and review are excluded. The first and last ten minutes cover different shots and can overlap in shorter exports. GPU wait and execution overlap, as do RSS and Metal allocations. Thermal state is sampled every frame.</p><p>Every listed delivery passed decoding, frame order, 24 fps timing, 60-second duration, color tags and adjacent thumbnail checks. Films are silent H.264, 8-bit 4:2:0. The same hybrid raster and probe renderer runs throughout with spatial sampling and no temporal history.</p><p>'+link('system.txt','Hardware')+'　'+link('metrics.json','Measurements')+'　'+link('../README.md','Method')+'</p></section></main>'
html+=`<script>
const deltas=${JSON.stringify(delta)}
const target=document.querySelector('#target'),levels=document.querySelector('#levels')
function compare(){
 const i=target.value,k=levels.value
 document.querySelector('#original').src='wide'+i+'-'+(Number(k[0])+1)+'.jpg'
 document.querySelector('#map').src='diff'+i+'-'+k+'.png'
 const v=deltas[i][['01','12','02'].indexOf(k)]
 document.querySelector('#pct').textContent=v.percent.toFixed(2)+'% changed by ≥8 levels · mean absolute RGB change '+v.mean.toFixed(2)+' / 255'
}
target.onchange=levels.onchange=compare
compare()
document.querySelectorAll('article').forEach(a=>{
 const button=a.querySelector('.crop')
 button.onclick=()=>{
 const zoom=button.getAttribute('aria-pressed')!=='true'
 button.setAttribute('aria-pressed',zoom)
 button.textContent=zoom?'Show full frames':'Inspect pixel crops'
 a.querySelectorAll('.quad img').forEach(img=>img.src=zoom?img.dataset.crop:img.dataset.wide)
 }
 const pair=a.querySelector('.pair'), range=a.querySelector('input')
 range.oninput=()=>pair.style.setProperty('--split',range.value+'%')
 a.querySelectorAll('select').forEach((s,i)=>s.onchange=()=>pair.children[i].src=s.value)
 const play=a.querySelector('[data-frame]')
 if(play)play.onclick=()=>{
 const v=document.querySelector('#player')
 v.currentTime=Math.max(0,Number(play.dataset.frame)/24-1)
 v.scrollIntoView({block:'center'})
 v.play()
 }
})
</script></html>`
for(const [,p] of html.matchAll(/(?:href|src|data-crop)="([^"#]+)"/g))if(!statSync(p).size)throw Error(p)
writeFileSync('Review.html',html)
writeFileSync('Compare.html',html)
