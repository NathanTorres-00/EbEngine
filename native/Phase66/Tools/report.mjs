import {readFileSync,writeFileSync,existsSync,statSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('../Results/',import.meta.url)))
const read=f=>readFileSync(f,'utf8')
const get=f=>JSON.parse(read(f+'.json'))
const previous='../../Phase65/Results/'
const before=get(previous+'metrics')['15'], rows=get('trials'), delta=get('differences')
const done=existsSync('metrics.json')&&!!get('metrics')['15']
const now=done?get('metrics')['15']:null
const video=existsSync('comparison.json')&&get('comparison').streams[0]
if(video && (video.nb_read_frames!=='1440'||video.r_frame_rate!=='24/1'||+video.duration!==60))throw Error('Bad comparison movie')
const labels=['Cloud descent','Canopy','Branches','Lupine','River bend','Waterfall','Flight','Golden hour','Trout']
const frame=[146,288,480,672,864,1056,1236,1380,1115]
const time=s=>Math.floor(s/60)+'m '+(s%60).toFixed(1)+'s'
const dec=n=>n.toFixed(1)
const sign=n=>(n>=0?'+':'−')+dec(Math.abs(n))
const link=(src,label)=>'<a href="'+src+'">'+label+' ↗</a>'
const table=(head,body)=>'<div class="scroll"><table><thead><tr>'+head.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+body.map(r=>'<tr>'+r.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
const ms=a=>'<b>'+dec(a[1])+'</b><small>'+dec(a[0])+' – '+dec(a[2])+'</small>'
const side=(a,b,l,r)=>'<figure><figcaption>'+link(a,l)+'<button type="button">Wipe</button>'+link(b,r)+'</figcaption><div class="pair"><img loading="lazy" src="'+a+'" alt="'+l+'"><img loading="lazy" src="'+b+'" alt="'+r+'"></div><input aria-label="Wipe position" type="range" hidden value="50"></figure>'
const milestones=[
 ['Water and spray','The moving launch line drives two layers of falling water and supplies impact positions to the river simulation. Ten samples through the spray volume give it depth. Look near the upper edge and the foam downstream of the rocks. Individual strands and the sudden change underwater are still visible.',[5,4]],
 ['Rock and petals','The boulders use displacement from the existing rock scan, finer fracture detail and a wet surface layer. Lupines have curved petal folds, a contrasting center and smaller droplets. The flower heads still follow a regular spiral.',[4,3]],
 ['Wildlife in motion','The birds vary their wing motion and spread as they rise. Added neck geometry, overlapping feathers and fanned tails change their silhouettes. Trout move their fins and gills along a bending spine. Their paths remain procedural, and their markings and anatomy still look simplified.',[6,8]],
 ['Valley and canopy','Warped channels cut into the terrain. Changes to branch width and droop break up the tree line. Distant contact shading fades to prevent repeated bands on mountains. Look for the remaining angular ridge edges and triangular branches.',[0,1,2,7]],
 ['Selective path tracing','Both views below use the revised scene and existing indirect probes. The right adds two stochastic paths per eligible cell on a 320 × 180 grid. A depth-aware filter reduces noise before the result modulates the opaque shading and adds rough reflections. It uses static geometry, simplified secondary materials and a flat water proxy. Animated wildlife and the falling sheets stay in the raster pass.',[2,4,3]]
]
let html=read('../Tools/review.html').split('<script>')[0].replace('Film Lab','Valley Lab')
html+=`<style>
:root{--mint:#bfd9bd;--line:#344640}body{background:#0e1917;color:#f0f1e9}main{padding:42px 0 100px}
h1{font-size:clamp(54px,7vw,96px)}h2{font-size:clamp(35px,4vw,58px)}h3{font-size:22px;font-weight:450;margin:32px 0 0}
nav{display:flex;flex-wrap:wrap;gap:20px}p{max-width:91ch}small{color:#9daea4}.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;margin:24px 0}
.stats div{border-top:1px solid var(--line);padding-top:14px}.stats strong{display:block;font:normal clamp(19px,3.5vw,45px)/1.5 Georgia}
video{aspect-ratio:32/9;width:100%}button{font:inherit}button:hover{color:white}details{margin:15px 0}summary{cursor:pointer;color:var(--mint)}.pair img{width:100%}
.scroll{margin:22px 0}section{margin-top:46px}figure{margin-top:10px}figcaption{grid-template-columns:1fr auto 1fr}.compact{font-size:14px}
@media(max-width:680px){.stats{gap:6px}.stats div,small{font-size:11px}.pair:not(.wipe){grid-template-columns:1fr 1fr}nav{gap:10px}}
</style><main><em>EB ENGINE　 /　 06.6　　 APPLE M1 PRO</em><h1>River Valley</h1>
<nav><a href="#cost">Timings</a><a href="#m0">Water</a><a href="#m1">Materials</a><a href="#m2">Wildlife</a><a href="#m3">Environment</a><a href="#m4">Path tracing</a><a href="#checks">Verification</a></nav>
<div class="stats"><div>Phase 6.5<strong>${time(before.seconds)}</strong>${link(previous+'15/River-Valley.mp4','Baseline 4K')}</div>
<div>Phase 6.6<strong>${done?time(now.seconds):'Rendering…'}</strong>${done?link('15/River-Valley.mp4','New 4K master'):'Verification pending'}</div>
<div>15-minute budget<strong>${done?time(Math.abs(now.margin)):'15m 00s'}</strong>${done?(now.margin>=0?'Under budget':'Over budget'):'Target'}</div></div>`
html+=video?'<video id="film" poster="pair5.png" controls muted loop playsinline preload="metadata" src="comparison.mp4"></video><p>'+link('comparison.mp4','Synchronized comparison')+'　·　Phase 6.5 left, Phase 6.6 right. Each preview is 1280 × 720.</p>':'<img src="pair5.png" alt="Waterfall before and after">'
html+='<p>Both films use the same 60-second camera sequence, native 3840 × 2160 output at 24 fps and matching sample counts. Reflection work is reused within a frame. The water shots refresh the mirror twice. Other shots use one reflection pass. There is no temporal upscaling or reuse between frames.</p>'
html+='<section id="cost"><em>MEASUREMENTS　 /　 APPLE M1 PRO</em><h2>Eight shots, one clock</h2>'
if(done){
 html+=table(['Shot','Samples','Baseline s','New s','Change s','New GPU ms/frame','New p95 ms'],rows.map((r,i)=>[link('15/shot'+i+'.mp4',labels[i]),now.shots[i].spp,dec(before.shots[i].seconds),dec(now.shots[i].seconds),sign(now.shots[i].seconds-before.shots[i].seconds),dec(now.shots[i].gpu),dec(now.shots[i].p95)]))
 html+='<p>Full exports include simulation, load, probe creation, rendering, hardware encoding, assembly and a lossless color metadata pass. Shot times include process startup and checkpoint validation. Shared setup and finalization took '+dec(now.setup+now.finish)+' seconds on the new build. Build, asset import, verification and comparison media are excluded.</p>'
}
html+='<h3>Matched frame tests · milliseconds</h3><p>Median with the range of three trials beneath it. The baseline is the archived Phase 6.5 study. The new build alternated its extra tracing pass off and on. Only this last pair isolates one change. Tests exclude encoding and file writes.</p>'
html+=table(['Shot','6.5','6.6 paths off','6.6 paths on','Added paths ms','Pixels changed'],rows.map((r,i)=>[labels[i],ms(r.before),ms(r.off),ms(r.on),sign(r.on[1]-r.off[1]),dec(delta[i][0].percent)+'%']))
html+='<p>Changed pixels have a difference of at least eight levels in one 8-bit RGB channel between the two uncompressed renders. Camera placement is fixed. The animals, vegetation and water can move differently. A larger difference does not establish better quality.</p></section>'
for(const [m,[title,desc,ids]] of milestones.entries()){
 const lighting=m===4
 html+='<section id="m'+m+'"><em>0'+(m+1)+'　 /　 MILESTONE</em><h2>'+title+'</h2><p>'+desc+'</p>'
 for(const i of ids){
  const k=i===8?5:i,r=rows[k],a=lighting?'test15/off-'+i+'.png':previous+'test15/shot-'+i+'.png',b='test15/shot-'+i+'.png'
  const tag=(lighting?'lighting':'pair')+i
  const left=lighting?'Paths off':'Phase 6.5',right=lighting?'Paths on':'Phase 6.6'
  const measured=i===8?'Extra view of the timed waterfall shot':dec((lighting?r.off:r.before)[1])+' → '+dec(r.on[1])+' ms'
  html+='<h3>'+labels[i]+'　<em>FRAME '+frame[i]+'</em></h3><p class="compact">'+measured+'　·　'+dec(delta[i][lighting?1:0].percent)+'% changed　'+(video?'<button class="play" data-frame="'+frame[i]+'">Watch film here</button>':'')+'</p>'
  html+=side(a,b,left+' · 4K',right+' · 4K')
  html+='<details><summary>Full-size pixel crops and 6× difference map</summary><img loading="lazy" src="'+tag+'-crop.png" alt="Matched crop pair"><p>Brighter values show more change. The map multiplies the maximum absolute channel difference by six and clamps at white.</p><img loading="lazy" src="diff'+i+(lighting?'-12':'-01')+'.png" alt="Difference map"></details>'
 }
 html+='</section>'
}
html+='<section id="checks"><em>DELIVERY　 /　 SYSTEM</em><h2>Verification</h2>'
if(done){
 html+=table(['Film','p50 ms','p95','p99','Slowest','Peak RSS GB','Metal GB','Thermal'],[before,now].map((r,i)=>['6.'+(i+5),...r.quantiles.map(dec),(r.rss/1e9).toFixed(2),(r.metal/1e9).toFixed(2),r.thermal.map(x=>['Nominal','Fair','Serious','Critical'][x]).join(', ')]))
 html+='<p>Frame times exclude startup and assembly. First frames include probe preparation. RSS and Metal allocations share memory. Thermal state was sampled every frame. Both silent H.264 deliveries were decoded and checked for 1,440 pictures, order, timestamps and BT.709 tags.</p>'
 html+='<nav>'+[['15/verified.json','Decode checks'],['metrics.json','Frame times'],['15/run.json','Run log'],['15/solver.json','Water balance']].map(([s,t])=>link(s,t)).join('')+'</nav>'
}
html+='<p>'+link('trials.json','Matched trials')+'　'+link('differences.json','Pixel changes')+'　'+link('system.txt','Machine')+'　'+link('../README.md','Method')+'</p></section></main>'
html+=`<script>
for(const b of document.querySelectorAll('figure button')){
 const f=b.closest('figure'),p=f.querySelector('.pair'),s=f.querySelector('input')
 b.onclick=()=>{const wipe=p.classList.toggle('wipe');s.hidden=!wipe;b.textContent=wipe?'Side by side':'Wipe'}
 s.oninput=()=>p.style.setProperty('--split',s.value+'%')
}
for(const b of document.querySelectorAll('.play'))b.onclick=()=>{
 const film=document.querySelector('video')
 film.currentTime=Math.max(0,Number(b.dataset.frame)/24-1)
 film.scrollIntoView({block:'center'})
 film.play()
}
</script></html>`
for(const [,p] of html.matchAll(/(?:href|src)="([^"#]+)"/g))if(!statSync(p).size)throw Error(p)
writeFileSync('Review.html',html)
