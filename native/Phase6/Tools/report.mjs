import {readFileSync,writeFileSync,statSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('../Results/',import.meta.url)))
const get=name=>JSON.parse(readFileSync(name+'.json'))
const med=a=>a.slice().sort((a,b)=>a-b)[a.length>>1]
const f=x=>x.toFixed(2)
function stats(a){return '<b>'+f(med(a))+'</b><small>'+f(Math.min(...a))+' – '+f(Math.max(...a))+'</small>'}
function table(head,rows){return '<div class="scroll"><table><thead><tr>'+head.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'}
function pair(a,b,left,right){
return '<figure><figcaption><a href="'+a+'">'+left+' ↗</a><button>Wipe</button><a href="'+b+'">'+right+' ↗</a></figcaption><div class="pair"><img loading="lazy" src="'+a+'" alt="'+left+'"><img loading="lazy" src="'+b+'" alt="'+right+'"></div><input hidden type="range" aria-label="Comparison split" value="50"></figure>'}
const film=(src,left,right)=>'<figure><figcaption><span>'+left+'</span><a href="'+src+'.mp4">Film ↗</a><span>'+right+'</span></figcaption><video controls muted loop playsinline preload="metadata" src="'+src+'.mp4"></video></figure>'
const link=(url,name)=>'<a href="'+url+'">'+name+' ↗</a>'
const names=['Through cloud','Canopy','Among branches','Lupine','River bend','Below the falls','Flight','Golden hour']
const cues=[0,8,16,24,32,40,48,55]
const notes=[
'The veil thins as the camera descends. Look for bands in the thin cloud and angular edges along the distant ridge. The veil uses procedural noise and a shading offset.',
'Mist separates overlapping trees. The transition into the forest is a cut. Distant needles and branches are vulnerable to crawling edges.',
'The bright leaves on the right pass closest to the lens. Check their silhouettes against the sky as the canopy closes around the camera.',
'The shallow focus moves through the flower spikes. The eight-sample test shows multiple contours on blurred leaves. The film doubles lens samples here. Individual drops are hard to pick out.',
'Follow the foam around the foreground boulder. The river uses a shallow grid. Rocks and the boundaries of reflections are still visibly simplified.',
'The curtain can show rectangular breaks between strips. Check the waterline near 45 seconds and the bubbles against the fish after the dive. The fish follow authored paths.',
'Watch where wing tips cross the bright ridge. Bird bodies and mountain faces look faceted at full resolution. The birds use animated flight paths.',
'The camera rises as the sun lowers. Direct shadows update each frame. Indirect lighting uses fixed probes. The light change at the cut is intentional.'
]
const study=get('study'), scores=get('scores')
const sum=a=>a.reduce((x,y)=>x+y,0)
const avg=a=>sum(a)/a.length
const pct=(a,p)=>a.slice().sort((x,y)=>x-y)[Math.ceil(p*a.length)-1]
const time=s=>Math.floor(s/60)+'m '+(s%60).toFixed(1)+'s'
const labels={cold:'Native · cold',warm:'Native · warm',scaled:'MetalFX · warm',edit:'Sunset edit',master:'Dive revision'}
const runs=Object.keys(labels).map(id=>{
 const job=get(id+'/run'), delivery=get(id+'/delivery'), check=get(id+'/verified')
 const shots=names.map((_,i)=>get(id+'/shot'+i))
 const frames=shots.flatMap(s=>s.frames)
 if(check.sha!==delivery.sha||frames.length!==1440||!check.sequence||check.decoded!==1440)throw Error(id)
 return {id,job,check,shots,frames,total:delivery.total,tag:delivery.tagSeconds,label:labels[id]}
})
const [cold,warm,scaled,edit,master]=runs
const trial=(()=>{try{return get('close-pass/delivery').total}catch{return 0}})()
const full=runs.slice(0,3)
const metric=(r,k)=>r.frames.map(f=>f[k])
const thermal=r=>[...new Set(metric(r,'thermalState'))].map(n=>['Nominal','Fair','Serious','Critical'][n]).join(' → ')
const sample=(i,k)=>study.filter(x=>x.shot===i&&x.mode===k).map(x=>x.ms)
const rerender=edit.job.shots.filter(s=>!s.reuse).map(s=>s.shot)
if(cold.job.reusedFlow||full.some(r=>r.job.shots.some(s=>s.reuse))||!warm.job.reusedFlow||!scaled.job.reusedFlow||rerender.join()!=='7')throw Error('Unexpected checkpoint reuse')
const replay=get('warm/luma'),same=get('cold/luma').filter((v,i)=>v===replay[i]).length
let html=readFileSync('../Tools/review.html','utf8')
html+='<em>EB ENGINE　 /　 3.0　　PHASE 06　　·　　APPLE M1 PRO</em><h1>River Valley</h1><p>One minute across eight cameras. 3,840 × 2,160 at 24 fps. Native cold export took <b>'+time(cold.total)+'</b> of the one-hour budget. The film is silent.</p>'
html+='<nav>'+[['times','Performance'],['compare','Compare motion'],['shots','Inspect shots'],['audit','Verification']].map(([k,v])=>'<a href="#'+k+'">'+v+'</a>').join('')+'</nav>'
html+=film('master/River-Valley','Revised dive · native 4K · 8 samples, 16 for macro','01:00 · BT.709').replace('<video ','<video poster="poster.jpg" ')
html+='<h3>Reframing the crossing</h3><p>At 45 seconds the benchmark camera intersected a boulder. The viewing edition moves the dive by '+master.job.diveShift+' scene units. It reuses the other seven takes. The initial render and this correction took '+time(cold.total+master.total)+' of combined export time.'+(trial?' An additional '+time(trial)+' test moved too close to a trout. All three passes together took '+time(cold.total+master.total+trial)+'.':'')+' The benchmark comparisons below use the original path.</p>'
html+=pair('old-dive.png','new-dive.png','Original · 45s','Revised · 45s')
html+='<nav>'+names.map((n,i)=>'<a href="#shot'+i+'">'+String(cues[i]).padStart(2,'0')+'s '+n+'</a>').join('')+'</nav>'
html+='<section id="times"><em>01　 /　 END TO END</em><h2>Time to delivery</h2>'
html+=table(['Export','Total','s / frame','Setup¹','Join + tags','Frames rendered','Size MB'],runs.map(r=>[link(r.id+'/River-Valley.mp4',r.label),time(r.total),r===edit||r===master?'—':f(r.total/1440),f(r.job.setup)+' s',f(r.job.join+r.tag)+' s',sum(r.shots.map((s,i)=>r.job.shots[i].reuse?0:s.frames.length)),f(r.check.bytes/1e6)]))
html+='<p>¹ Setup includes hashing assets and building or validating the 1.13 GB river cache. Each shot reopens Film Lab and builds its own geometry acceleration and probes. Time includes shot startup, encoding, checkpoint validation, assembly and a lossless color tag pass timed separately. Source asset import, app build, system inventory, review and verification are excluded. OS and driver caches were left alone.</p>'
html+='<p>The edit moves the final camera 0.6 scene units across the valley. It reuses seven verified takes and the simulation. Copying the warm project as a test fixture is outside the edit timer.</p>'
html+=table(['Frame interval · ms','p50','p95','p99','Max','GPU mean','Readback','Pipe','CPU + other¹'],full.map(r=>{
 const a=metric(r,'ms'), m=k=>avg(metric(r,k))
 return [r.label,...[.5,.95,.99,1].map(p=>f(pct(a,p))),f(m('gpu')),f(m('read')),f(m('pipe')),f(m('render')-m('wait'))]
}))
html+='<p>¹ CPU + other is render time outside synchronous command waits. GPU timestamps overlap those waits. First frames include probe setup. Readback and the pipe measure copying and encoder backpressure. Encoding runs concurrently. Frame intervals exclude process startup, final drain and assembly.</p>'
html+=table(['Shot','Frames','Samples','Cold s','Warm s','MetalFX s','Native GPU ms','Native p95 ms'],names.map((name,i)=>[link('cold/shot'+i+'.mp4',name),cold.shots[i].frames.length,cold.shots[i].spp,...full.map(r=>f(r.job.shots[i].seconds)),f(avg(cold.shots[i].frames.map(x=>x.gpu))),f(pct(cold.shots[i].frames.map(x=>x.ms),.95))]))
html+='<h3>Sustained load</h3>'
html+=table(['Run','First 192 ms/frame','Last 192 ms/frame','Max RSS GB','Metal GB','Thermal states','Wait ms/frame'],full.map(r=>[r.label,f(avg(metric(r,'ms').slice(0,192))),f(avg(metric(r,'ms').slice(-192))),f(Math.max(...metric(r,'peakRSSBytes'))/1e9),f(Math.max(...metric(r,'metal'))/1e9),thermal(r),f(avg(metric(r,'wait')))]))
html+=table(['Run','Swap before','Swap after','Free before','Free after'],full.map(r=>{
 const swap=s=>s['sysctl vm.swapusage'].match(/used = *([.0-9]+M)/)?.[1]??'—'
 const free=s=>s['memory_pressure -Q'].match(/[0-9]+%/)?.[0]??'—'
 return [r.label,swap(r.job.before),swap(r.job.after),free(r.job.before),free(r.job.after)]
}))
html+='<p>There are no two independent ten-minute windows in these runs. The first 192 frames cover cloud, the last 192 mix flight and sunset. Scene cost changes, so the difference cannot isolate throttling. RSS and Metal allocation overlap on unified memory. Each '+link('cold/run.json','run log')+' records power, memory pressure and swap before and after.</p></section>'
html+='<section id="compare"><em>02　 /　 MATCHED MOTION</em><h2>Native and reconstructed</h2>'
html+=film('comparison','MetalFX · 1440p → 4K','Native · 2160p').replace('<video ','<video class="wide" ')
html+='<p>The synchronized preview scales each delivery to 960 × 540. Use the original films or full-resolution crops to judge detail. Both profiles use the same camera clock and samples, with spatial scaling only, no frame history or dynamic resolution.</p>'
html+=table(['Midpoint · ms','4× native','8× native','8× MetalFX','Native dB','MetalFX dB'],names.map((name,i)=>[name,...[0,1,2].map(k=>stats(sample(i,k))),f(scores[i][1]),f(scores[i][2])]))
html+='<p>Each cell shows the median and range of three rotated trials excluding encoding and file writes. Higher RGB PSNR means closer agreement with a 32-sample native still. That still shares the same shading approximations. These tests do not measure motion stability.</p></section>'
html+='<section id="shots"><em>03　 /　 ARTIFACT REVIEW</em><h2>Inside the shots</h2><p>Compare matching pixel crops from the eight-sample trials. Select Wipe to slide between images. Each heading links to the corresponding native checkpoint.</p>'
for(const [i,n] of names.entries()){
 html+='<h3 id="shot'+i+'">'+cues[i]+'s　'+link('cold/shot'+i+'.mp4',n)+'</h3><p>'+notes[i]+'</p>'
 html+=pair('crop-'+i+'-2.png','crop-'+i+'-1.png','MetalFX · crop','Native · crop')
 html+='<details><summary>Sequence and full-resolution stills</summary><img loading="lazy" alt="One frame per second" src="contact-'+i+'.png"><nav>'+['4× native','8× native','8× MetalFX','32× reference'].map((label,k)=>link('s'+i+'-'+k+'.png',label)).join('')+'</nav></details>'
}
html+='</section><section id="audit"><em>04　 /　 DELIVERY</em><h2>Frame integrity</h2>'
html+=table(['Run','Decoded','Duration','Max PTS error µs','Packet order','Repeated thumbnails','Trace'],runs.map(r=>[link(r.id+'/verified.json',r.label),r.check.decoded,r.check.stream.duration+' s',f(r.check.maxTimestampError*1e6),'Verified',r.check.identical.length,link(r.id+'/run.json','Job')]))
html+='<p>Every delivery was decoded and checked for 24 fps cadence, resolution and BT.709 metadata. Compressed picture order was checked against all eight individual takes. Cold and warm matched on '+same+' of 1,440 decoded 96 × 54 grayscale thumbnails. Lossy hardware encoding can vary between runs.</p>'
html+='<h3>River continuity</h3>'+table(['Inlet speed','Start volume','End volume','Balance residual','CFL peak'],['initial-drift','second-drift','cold/solver'].map((file,i)=>{const v=get(file);return [link(file+'.json',['0.580','0.290','0.325'][i]),f(v.initial),f(v.final),v.residual.toFixed(6),v.cfl.toFixed(3)]}))
html+='<p>The grid advances four times per frame at 96 Hz after a two-second lead-in. It uses fixed discharge and a repeating local impact signal. The main river state evolves across all eight shots. The first trial exceeded the conservation tolerance. The third setting keeps volume nearest its initial value for this particular basin.</p>'
html+='<p>'+link('system.txt','Machine')+'　'+link('study.json','Trial timings')+'　'+link('scores.json','RGB scores')+'　'+link('../README.md','Reproduce')+'</p></section></main></html>'
for(const [,path] of html.matchAll(/(?:href|src)="([^"#]+)"/g))if(!statSync(path).size)throw Error(path)
writeFileSync('Review.html',html)
