import {readFileSync,writeFileSync,statSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('../Results/',import.meta.url)))
const get=name=>JSON.parse(readFileSync(name+'.json'))
const trials=name=>[1,2,3].map(i=>get('run'+i+'/'+name))
const med=a=>a.slice().sort((a,b)=>a-b)[a.length>>1]
const f=x=>x.toFixed(2)
function stats(a){return '<b>'+f(med(a))+'</b><small>'+f(Math.min(...a))+' – '+f(Math.max(...a))+'</small>'}
function table(head,rows){return '<div class="scroll"><table><thead><tr>'+head.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'}
function pair(a,b,left,right){
return '<figure><figcaption><a href="'+a+'">'+left+' ↗</a><button>Wipe</button><a href="'+b+'">'+right+' ↗</a></figcaption><div class="pair"><img loading="lazy" src="'+a+'" alt="'+left+'"><img loading="lazy" src="'+b+'" alt="'+right+'"></div><input hidden type="range" aria-label="Comparison split" value="50"></figure>'}
const film=(src,left,right)=>'<figure><figcaption><span>'+left+'</span><a href="'+src+'.mp4">Film ↗</a><span>'+right+'</span></figcaption><video controls muted loop playsinline preload="metadata" src="'+src+'.mp4"></video></figure>'
const link=(url,name)=>'<a href="'+url+'">'+name+' ↗</a>'
const photo=(url,alt)=>'<a href="'+url+'"><img loading="lazy" src="'+url+'" alt="'+alt+'"></a>'
const section=(n,title,id='')=>'<section id="'+id+'"><em>0'+n+'　 /　 RIVER VALLEY</em><h2>'+title+'</h2>'
const specs=[
 ['River',7,8,'Phase 4 · ripple surface','Bed-driven current','The same camera follows the channel as four boulders redirect the flow. The new pass changes the water height, normals, foam and bed geometry together.'],
 ['Falls',8,9,'Impact field alone','Falling sheets and spray','The control keeps the inflow at the foot of the falls. The right side adds the rock shelf, falling sheets, spray and entrained bubbles. Follow the camera below the waterline.'],
 ['Trout',10,12,'Empty pool','School of eleven trout','Fish bend along the spine as their tails beat. Fins, gills, eyes and flank markings follow the body. Their paths are choreographed and can intersect.'],
 ['Rain',9,10,'Clear river','Rain clearing','The rain study combines wind-slanted drops, surface rings, haze and a timed return to daylight. The rain changes appearance without adding discharge to the basin.'],
 ['Flock',10,11,'Open sky','Thirty-one birds','The camera climbs beside a formation. Shoulders, elbows and wrists rotate at different phases and the outer feathers trail each stroke. The flight paths are authored. Shadows on the valley remain baked.']
]
const key=i=>'s'+i+'-w0'
const frame=(v,i,dir='run1')=>dir+'/'+key(i)+'-'+v+'.png'
const timing=(v,i)=>stats(trials(key(i)).map(x=>x[v].gpu.p50))
const movie=(v,i,dir='hd')=>get(dir+'/'+key(i)+'-'+v)
const rows=[...specs,['Trout',11,12,'Initial fish','Fin and bubble detail']].map(([v,i,j,l,r])=>[v+' · '+i+' → '+j,timing(v,i),timing(v,j),f(movie(v,i).exportSeconds),f(movie(v,j).exportSeconds)])
const native=specs.map(([v])=>movie(v,12,'uhd'))
const total=native.reduce((a,b)=>a+b.exportSeconds,0)
const basin=get('basin'),ledger=basin[0],wake=get('wake')
const bench=k=>stats(basin.map(x=>x[k]))
const hero='master/s12-w0-'
let html=readFileSync('../Tools/review.html','utf8')+
'<header><em>EB ENGINE　 /　 PHASE 05　　•　　21 DEC 2026</em><h1>Water and wildlife</h1><p>River Valley on Apple M1 Pro · 16 GPU cores · 16 GB unified memory</p>'+
link('native.mp4','Watch the 4K film')+'　'+link('review.mp4','Compare five shots')+'　'+link('#physics','Water tests')+'　'+link('#timing','Benchmarks')+'</header>'+
pair(frame('River',7),frame('River',12),'Phase 4 · river','Phase 5 · river and falls')+
'<p>The five shots took <b>'+f(total)+' seconds</b> to export as ten seconds of native 4K at 24 fps. That includes five separate lighting bakes. Use Wipe to align the cameras or open an image label at full size.</p>'+
film('review','Previous stage','New stage')+
section(1,'What each change costs','timing')+
table(['Route · stages','Before · ms','After · ms','HD before · s','HD after · s'],rows)+
'<p>GPU columns show the median of three runs and their range. Each run sampled nine moving frames at 1280 × 720 and four samples. Stages 7–11 rotated order. The additional detail pass ran later. HD columns time one 48-frame 1080p export per setting at four samples. Small differences within the ranges are inconclusive.</p>'+
'<p>'+[7,8,9,10,11,12].map(i=>link('run1/'+key(i)+'.json','Stage '+i)).join('　')+'</p></section>'
for(const [idx,[v,i,j,left,right,body]] of specs.entries()){
 html+=section(2+idx,['Current and foam','Across the waterline','Beneath the falls','From rain to clear sky','A rising flock'][idx])+
 pair(frame(v,i),frame(v,j),left,right)+'<p>'+body+'</p>'+film(v,left,right)
 if(v==='Trout')html+=pair(frame(v,11),frame(v,12),'First pass','Rounded fins, scales and bubbles')+'<p>The first camera path clipped the riverbed. A higher track through deeper water keeps the school visible. The revised bubble geometry uses radial normals.</p>'
 if(v==='Falls')html+=pair('draft/s11-w0-Falls.png',frame('Falls',12),'First sheet test','Revised launch and impact')+'<p>The lip still shows repeated strands. Water below the surface now uses bubble geometry instead of extending the falling strips underwater.</p>'
 if(v==='Rain')html+=photo('Rain-motion.png','Early rain and the end of the clearing transition')
 html+='<p>'+link(hero+v+'.png','16-sample 4K still')+'　'+link('uhd/s12-w0-'+v+'.mp4','4K clip')+'　'+link('uhd/s12-w0-'+v+'.json','Frame trace')+'</p></section>'
}
html+=section(7,'Following the water','physics')+
'<p>The 24 × 32 metre patch uses a 192 × 256 grid at 96 substeps per second. It settles for two seconds and stores the next two at 24 fps. The camera always reads the same world-space state. A small vertical particle grid estimates entrainment at impact. Gravity-driven sheets and visible spray are separate geometry.</p>'+
table(['Four simulated seconds','Volume · m³'],[['Initial',ledger.initial],['Added',ledger.inflow],['Removed',ledger.outflow],['Final',ledger.final],['Balance residual',ledger.residual]].map(([name,x])=>[name,x.toFixed(6)]))+
'<p>The level rose because inflow exceeded outflow. The remaining balance error was '+(ledger.residual*1000).toFixed(3)+' litres. The one-second still-water test had zero depth change and no leaking dry cells. Maximum recorded directional Courant number was '+f(ledger.cfl)+'.</p>'+
photo('wake.png','Water height differences over one second after the forcing stops')+
'<p>Subtracting the undisturbed run reveals crests in gold and troughs in blue. The moving force stops at the first panel. The next panels show 0.25, 0.5 and 1 second later.</p>'+
table(['Time after pass · s','Peak difference · cm','Max foam change'],wake.map(x=>[x.secondsAfterPass,f(x.peak*100),f(x.foam)]))+
'<h2>Simulation and cache</h2>'+
table(['Test','Elapsed · ms','Impacts'],[['Ballistic parcels',stats(basin.map(x=>1000*x.sheetSeconds)),ledger.sheetHits],...['24 × 48 grid','48 × 96 · variable pressure iterations','48 × 96 · uniform'].map((name,i)=>[name,stats(basin.map(x=>x.sections[i].seconds*1000)),ledger.sections[i].impacts]),['Phase 2.0 steady channel',bench('steadyMS'),'—'],['Full cache rebuild',bench('rebuildMS'),'—'],['Cache integrity check',bench('verifiedMS'),'—'],['Read 36 MiB',bench('readMS'),'—']])+
'<p>The steady control computes one flow field. The rebuild includes particle experiments, 384 grid steps and 48 disk frames. Reads use normal OS caches. All three rebuilds matched exactly. Variable pressure iterations cost more in this test, so the render uses the uniform fine grid. The impact counts vary with resolution. The local particle section supplies a foam signal and does not solve the entire waterfall in 3D.</p>'+
link('basin.json','Simulation trials')+'　'+link('wake.json','Wake history')+'</section>'+
section(8,'Native 4K results')+
table(['Shot','Export · s','GPU p50 · ms','GPU p95 · ms','Metal · GB'],native.map((x,i)=>[specs[i][0],f(x.exportSeconds),f(x.gpuMS.p50),f(x.gpuMS.p95),f(x.metalBytes/1e9)]))+
'<p>Each row is one final eight-sample render. Times include lighting preparation, rendering, readback, encoding and finalization. Metal allocations are sampled at completion. The highest process RSS was '+f(Math.max(...native.map(x=>x.memory.peakRSSBytes))/1e9)+' GB. Unified memory accounting overlaps. These short exports cannot establish sustained performance over the full film.</p>'+
photo(hero+'Trout.png','Detail from the final 4K underwater shot')+
'<p>'+link('verification.json','Verification')+'　'+link('lab.png','River Lab')+'　'+link('../README.md','Reproduction notes')+'</p></section></main></html>'
for(const [,path] of html.matchAll(/(?:href|src)="([^"#]+)"/g))if(!statSync(path).size)throw Error(path)
writeFileSync('Review.html',html)
console.log(total,rows)
