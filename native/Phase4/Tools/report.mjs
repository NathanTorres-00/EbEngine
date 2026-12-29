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
const views=['Aerial','Forest','Macro']
const labels=['Phase 3 translation','New terrain','Forest and meadow','Atmosphere','Wind and close detail']
const conditions=['First Light','High Noon','Golden Hour','Gathering Storm','After the Rain','Moonlight','Winter','Autumn']
const sets=labels.map((_,i)=>trials('s'+(3+i)+'-w0'))
const link=(path,name)=>'<a href="'+path+'">'+name+' ↗</a>'
const image=(src,name)=>'<a href="'+src+'"><img loading="lazy" src="'+src+'" alt="'+name+'"></a>'
const section=(n,name)=>'<section><em>0'+n+'　 /　 RIVER VALLEY</em><h2>'+name+'</h2>'
const frame=(i,view,w=0)=>'run1/s'+i+'-w'+w+'-'+view+'.png'
const compare=(i,j,view)=>pair(frame(i,view),frame(j,view),labels[i-3],labels[j-3])
const timing=(i,k)=>med(sets[i-3].map(x=>x[k].gpu.p50))
const movie=(view,tier='uhd',s=7)=>get(tier+'/s'+s+'-w0-'+view)
const costs=views.map(v=>movie(v))
const sum=costs.reduce((a,x)=>a+x.exportSeconds,0)
const rows=sets.map((a,i)=>[link('run1/s'+(i+3)+'-w0.json',labels[i]),a[0].triangles.toLocaleString('en-US'),...views.map(v=>stats(a.map(x=>x[v].gpu.p50))),f(med(a.map(x=>x.metalBytes/1e9)))])
const master=get('master/s7-w0')
let html=readFileSync('../Tools/review.html','utf8')+
'<header><em>EB ENGINE　 /　 PHASE 04　　•　　21 DEC 2026</em><h1>River Valley</h1><p>Apple M1 Pro · 16 GPU cores · 16 GB unified memory · Metal</p>'+
link('native.mp4','Watch in 4K')+'　'+link('review.mp4','Compare all three shots')+'　'+link('#seasons','Eight conditions')+'　'+link('#cost','Benchmarks')+'</header>'+
compare(3,7,'Aerial')+
'<p>Follow the river from the ridgeline into the trees, then down to a lupine. Use Wipe to align the cameras. Open either image label for a larger view.</p>'+
film('review','Phase 3 for aerial and forest · flower patch control for macro','Phase 4 · First Light')+
'<p>Three two-second shots took <b>'+f(sum)+' seconds</b> to export in 4K at 24 fps with eight samples. This total includes three lighting bakes. These short excerpts cannot establish sustained performance for the entire film.</p>'+
'<div id="cost"></div>'+section(1,'Where the frame time goes')+
table(['Scene','Triangles','Aerial · ms','Forest · ms','Macro · ms','Metal · GB'],rows)+
'<p>Each cell shows a median and range across three runs, with nine timed frames per route at 1280 × 720 and four samples. The order rotates between runs. The translation has its own terrain and solar direction. The new terrain starts empty of vegetation, so compare adjacent rows from there to isolate additions.</p>'+
'<p>The forest adds '+f(timing(5,'Aerial')-timing(4,'Aerial'))+' ms to the aerial pass. Level of detail stays fixed throughout the move. All three routes together use one resident mesh. View and reflection visibility are evaluated independently.</p></section>'+
section(2,'From riverbed to ridge')+compare(3,4,'Aerial')+
'<p>A continuous mesh follows the channel through the basin. Spacing increases away from the water. Ridged noise, exposed strata and elevation-dependent snow shape the mountains. The river uses the existing water renderer.</p>'+
compare(5,6,'Aerial')+
'<p>Cloud shading uses a layered procedural sky. Distance haze separates the slopes and low mist concentrates along the valley floor. The clouds are a directional approximation. Some regular bands remain visible in the mountains.</p></section>'+
section(3,'Through the forest')+compare(4,5,'Forest')+film('Forest','Phase 3 translation','Phase 4 · forest')+
'<p>Seeded stands vary in height, width and spacing. Nearby conifers carry modeled branches. Far stands use sparse whorls. Ash trees and the flower meadow break up the evergreens. The first draft showed solid cone silhouettes.</p>'+
pair('look/s7-w0-Aerial.png',frame(7,'Aerial'),'Early canopy · lower camera aim','Revised canopy and framing')+'</section>'+
section(4,'At the water’s edge')+compare(6,7,'Macro')+film('Macro','Same bank before close detail','Lupines and moving foliage')+
'<p>The previous landscape has no flower patch here. The control uses the new bank before the hero flowers, debris and wind. Petals are curved meshes with dew highlights. The focus plane shifts along the move. Fine stems can shimmer and the stored light and shadows stay fixed during wind.</p>'+
pair('look/s7-w0-Macro.png',frame(7,'Macro'),'Draft · triangular petals','Revised · curved petals')+'</section>'+
'<div id="seasons"></div>'+section(5,'Eight conditions')+
'<p>Matched cameras at frame 22. Select a view to change the contact sheet. Each lighting and surface preset runs nine timed frames per shot. These are visual studies. The rain and snow settings change material response without simulating precipitation.</p>'+
'<label>Camera　<select id="route" style="padding:8px">'+views.map(v=>'<option>'+v+'</option>').join('')+'</select></label><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:12px;margin-top:18px">'+
conditions.map((c,i)=>'<div class="season">'+image(frame(7,'Aerial',i),c)+c+'</div>').join('')+'</div>'+
'<script>document.querySelector("#route").onchange=e=>document.querySelectorAll(".season").forEach((el,i)=>{const src = "run1/s7-w"+i+"-"+e.target.value+".png";el.querySelector("img").src=src;el.querySelector("a").href=src})</script>'+
table(['Condition','Aerial · ms','Forest · ms','Macro · ms'],conditions.map((c,i)=>[link('run1/s7-w'+i+'.json',c),...views.map(v=>f(get('run1/s7-w'+i)[v].gpu.p50))]))+'</section>'+
section(6,'Native export')+
table(['Shot','HD before · s','HD after · s','4K · s','4K GPU p50 · ms','p95 · ms','Metal · GB'],views.map((v,i)=>[link('uhd/s7-w0-'+v+'.mp4',v),f(movie(v,'hd',i===2?6:3).exportSeconds),f(movie(v,'hd').exportSeconds),f(costs[i].exportSeconds),f(costs[i].gpuMS.p50),f(costs[i].gpuMS.p95),f(costs[i].metalBytes/1e9)]))+
'<p>Single film trials. Both HD columns use eight samples for aerial and forest, sixteen for macro. The 4K column uses eight throughout. Export covers lighting preparation, rendering, readback, hardware encoding and finalization. The highest observed process RSS across the 4K films was '+f(Math.max(...costs.map(x=>x.memory.peakRSSBytes))/1e9)+' GB. Metal values are allocations at completion. These measures overlap.</p>'+
'<h2>4K stills</h2><p>24 samples per pixel · GPU medians from the separate nine-frame camera sweeps</p>'+
views.map(v=>'<figure>'+image('master/s7-w0-'+v+'.png',v)+'<figcaption>'+v+' · '+f(master[v].gpu.p50)+' ms</figcaption></figure>').join('')+
'<p>'+link('verification.json','Validation')+'　'+link('lab.png','Valley Lab')+'　'+link('../README.md','Reproduce')+'　'+link('master/s7-w0.json','4K traces')+'</p></section></main></html>'
for(const [,path] of html.matchAll(/(?:href|src)="([^"#]+)"/g))if(!statSync(path).size)throw Error(path)
writeFileSync('Review.html',html)
for(const v of views) for(let i=0;i<8;i++)statSync(frame(7,v,i))
