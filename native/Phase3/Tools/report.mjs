import {readFileSync,writeFileSync,statSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('../Results/',import.meta.url)))
const get=name=>JSON.parse(readFileSync(name+'.json'))
const trials=name=>[1,2,3].map(i=>get('trial'+i+'/'+name))
const med=a=>a.slice().sort((a,b)=>a-b)[a.length>>1]
const f=x=>x.toFixed(2)
function stats(a){return '<b>'+f(med(a))+'</b><small>'+f(Math.min(...a))+' – '+f(Math.max(...a))+'</small>'}
function table(head,rows){return '<div class="scroll"><table><thead><tr>'+head.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'}
function pair(a,b,left,right){
return '<figure><figcaption><a href="'+a+'">'+left+' ↗</a><button>Wipe</button><a href="'+b+'">'+right+' ↗</a></figcaption><div class="pair"><img loading="lazy" src="'+a+'" alt="'+left+'"><img loading="lazy" src="'+b+'" alt="'+right+'"></div><input hidden type="range" aria-label="Comparison split" value="50"></figure>'}
const shot=(a,b,view,l,r)=>pair('trial1/g'+a+'-'+view+'.png','trial1/g'+b+'-'+view+'.png',l,r)
const film=(src,left,right)=>'<figure><figcaption><span>'+left+'</span><a href="'+src+'.mp4">Film ↗</a><span>'+right+'</span></figcaption><video controls muted loop playsinline preload="metadata" src="'+src+'.mp4"></video></figure>'
const old=['','run2/','run3/'].map(x=>get('../../Phase2/Results/'+x+'orbit-3840'))
const now=['','repeat2/','repeat3/'].map(x=>get(x+'orbit-3840'))
const q=trials('quarry'), vis=trials('visibility-1920')
const groups=[0,1,2,5].map(i=>trials('g'+i))
const videoRows=(label,a)=>[label,stats(a.map(x=>x.exportSeconds)),stats(a.map(x=>x.processSeconds)),stats(a.map(x=>x.gpuMS.p50)),stats(a.map(x=>x.gpuMS.p95))]
const videoHead=['Sequence','Export · s','Process · s','GPU p50 · ms','GPU p95 · ms']
const current=med(now.map(x=>x.exportSeconds)), prev=med(old.map(x=>x.exportSeconds))
const quality=['Original','Relief','Forest','Raised bank']
const links=(files)=>files.map(([href,name])=>'<a href="'+href+'">'+name+' ↗</a>').join('　')
let html=readFileSync('../Tools/review.html','utf8')+
'<header><em>EB ENGINE　 /　 03　　•　　21 DEC 2026</em><h1>Riverbend</h1><p>Geometry and environment studies on Apple M1 Pro · 16 GPU cores · 16 GB · macOS 26.6.2</p>'+
links([['orbit-3840.mp4','Native 4K orbit'],['final64.png','64-sample still'],['#scale','Cliff streaming'],['#valley','River Light']])+'</header>'+
pair('../../Phase2/Results/final64.png','final64.png','Phase 2 · 2.66 M triangles','Phase 3 · 3.33 M triangles')+
'<p>The new canopy fills gaps in the skyline. The left rock gains a fractured edge, moss and a smaller stone at its foot. Compare the change in sunlight on the water. Use Wipe to align the frames or open either label at full size.</p>'+
'<section><em>01　 /　 EXPORT</em><h2>'+f(current)+' seconds for five seconds of 4K</h2><p>At 16 samples, 24 fps and 12 atmospheric steps, the median export took '+f(current-prev)+' seconds longer than Phase 2 (+'+f(100*(current/prev-1))+'%). The camera and lens match. The runs come from separate sessions.</p>'+
film('film-pair','Phase 2','Phase 3')+
table(videoHead,[videoRows('Phase 2',old),videoRows('Phase 3',now)])+
'<p>Bold values show the median of three runs. Ranges show the minimum and maximum. Each film starts a new process. Export includes the lighting bake, rendering, readback and H.264 encoding. Process also includes startup. The videos show run one. The 4K still took '+f(get('final64').pngSeconds)+' s through PNG save in one trial.</p>'+
'<p>At the same cost per frame a minute would take about '+Math.round(current/5)+' minutes. That estimate covers this orbit only. The 1,440-frame Valley film and sustained thermal test are still ahead.</p></section>'+
'<section><em>02　 /　 SURFACE</em><h2>From stone to riverbank</h2>'+
shot(0,1,'stone','Original boulder','Subdivided scan + displacement')+
pair('rock-2.png','rock-3.png','Phase 2 · 150% crop','Phase 3 · 150% crop')+
'<p>The bank uses denser terrain near the camera. Rock and grass-path height maps move vertices. The library supplies color, normal and packed surface maps for soil, stone and bark.</p>'+
shot(2,5,'bank','Original right bank','Raised bank · up to 76 cm')+
'<p>Raising a patch regenerates terrain, planted geometry, shadows and indirect light from deterministic seeds. It still takes a full rebuild. The water surface remains at its original level.</p>'+
table(['1080p · 4 samples','Triangles','Bend · ms','Rock · ms','Crown · ms','Bank · ms','Metal · MB'],groups.map((g,i)=>[quality[i],g[0].scene.triangles.toLocaleString('en-US'),...['bend','stone','crown','bank'].map(k=>stats(g.map(x=>x[k].gpu.p50))),f(med(g.map(x=>x.scene.metal))/1e6)]))+
'<p>Each view uses nine moving frames after warmup with culling off. The empty 1080p target set used '+f(get('empty').metalBytes/1e6)+' MB in a single clear test. The populated figures include the full renderer and lighting. The 4K orbit used '+f(now[0].metalBytes/1e6)+' MB of Metal allocations at completion. Peak process RSS and Metal allocations overlap in unified memory.</p></section>'+
'<section><em>03　 /　 FOREST</em><h2>Into the canopy</h2>'+
shot(1,2,'crown','Original trees','Layered conifers and ash')+
film('flight','Original geometry','New forest')+
table(videoHead,[videoRows('Original',trials('canopy-0')),videoRows('Forest',trials('canopy-2'))])+
'<p>Five seconds at 1080p, four samples, 24 fps. Watch for repeated branch shapes and bright edges as the camera rises. The timing ranges overlap.</p></section>'+
'<section><em>04　 /　 VISIBILITY</em><h2>Keeping reflections intact</h2>'+
pair('trial1/cull-0-0.png','trial1/cull-1-0.png','Full draw','Frustum culling')+
table(['24 views · 1080p','GPU p50 · ms','GPU p95 · ms'],['Full draw','Frustum','Frustum + depth'].map((label,i)=>[label,...['p50','p95'].map(k=>stats(vis.map(v=>v.gpu[i][k])))]))+
'<p>Each group contains up to 96 triangles. The opening view sends 19,625 of 34,639 groups to the main camera and 21,515 to its reflection. Shadows and ray queries keep the complete mesh. Frustum culling is the default because the depth prepass increased tail latency.</p><p>An early version let the GPU reorder groups and changed depth ties. Stable ordering now keeps every tested channel within 3/255 of the full draw in both modes over 72 view tests per mode.</p></section>'+
'<section id="scale"><em>05　 /　 STREAMING</em><h2>One cliff, 1,536 tiles</h2>'+
pair('trial1/cliff-0.png','trial1/cliff-1.png','Resident base','Streamed relief')+
table(['Cliff only','Opening triangles','GPU p50 · ms'],['Base','Adaptive','Fine'].map((label,i)=>[label,q[0].trials[16*i].triangles.toLocaleString('en-US'),stats(q.map(t=>med(t.trials.slice(16*i+1,16*i+16).map(x=>x.gpu))))]))+
'<p>15 moving samples after the first frame per mode. A fixed 96-page cache plus the base texture array use '+f(q[0].allocation/1e6)+' MB. At full density the entire height field represents 50.33 million triangles. Only visible tiles are submitted. This separate test streams height and color synchronously. The forest still resides in memory.</p>'+
pair('cliff-draft.png','trial1/cliff-1.png','Draft · hard borders','Blended edges and normals')+
pair('trial1/jump-32.png','trial1/jump-39.png','After jump · 12 new pages','Seven frames later · moving')+
'<p>With 12 loads available per frame, 20 visible tiles initially fell back to their parents. The return matched frame 31 byte for byte at frame 95 in all three trials. Median frame time including streaming was '+f(med(q.map(t=>med(t.reversal.map(x=>x.ms)))))+' ms. The worst frame took '+f(Math.max(...q.flatMap(t=>t.reversal.map(x=>x.ms))))+' ms. Prefetching along the known camera path is the next experiment.</p>'+
links([['trial1/lod.png','Detail levels'],['reversal.png','Return comparison'],['trial1/quarry.json','Frame log']])+'</section>'+
'<section id="valley"><em>06　 /　 TRANSLATION</em><h2>River Light</h2>'+
film('original','Legacy 2.0','Metal translation')+
'<p>The importer uses the 416,640 terrain triangles, 384 sampled camera poses, original sun direction and seed 120491. The meadow is thinner and the sky lacks the original cloud banks. Plant placement, water, grading and exposure differ. The left film is a visual reference only.</p>'+
table(videoHead,[videoRows('Metal · 16 s',trials('legacy'))])+
'<p>1080p · four samples · 24 fps. The saved Legacy export median was 23.12 seconds with a different workload. The native translation is specific to River Light.</p></section>'+
'<section><em>07　 /　 INSPECTION</em><h2>Render passes and evidence</h2>'+
['Beauty','Albedo','Normals','Shadow','Depth','Direct light'].map((label,i)=>'<a class="pass" href="pass-'+i+'.png"><img loading="lazy" src="pass-'+i+'.png" alt="'+label+'">'+label+'</a>').join('')+
'<p>'+links([['lab.png','Geometry Lab'],['verification.json','Decoded files'],['orbit-3840.json','Orbit trace'],['trial1/visibility-1920.json','Visibility'],['trial1/legacy.json','River Light'],['../README.md','Reproduce']])+'</p></section></main>'
for(const [,path] of html.matchAll(/(?:href|src)="([^"#]+)"/g))if(!statSync(path).size)throw Error(path)
writeFileSync('Review.html',html)
