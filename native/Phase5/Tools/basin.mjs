import {readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const grid=readFileSync('build/depths.bin'),depth=new Float32Array(grid.buffer,grid.byteOffset,grid.length/4)
const width=192,height=256,n=width*height
const raster=new Float32Array(n*4)
for(let k=0;k<n;k++)raster[Math.floor(k/width)*4*width+2*(k%width)]=depth[k]/.005
const flow=readFileSync('../../nature/flow.js','utf8')
const channel=new Function(flow.slice(flow.indexOf('export function channel')+7,flow.indexOf('const step ='))+';return channel')()
const runs=[]
const original=readFileSync('build/flow.bin')
assert.equal(original.length,n*16*48)
for(let run=0;run<3;run++){
 let start=performance.now()
 const steady=channel(raster,[],width,height)
 const steadyMS=performance.now()-start
 assert(steady.every(Number.isFinite))
 start=performance.now()
 const result=JSON.parse(execFileSync('build/water',['build','build/repeat.bin']))
 const rebuildMS=performance.now()-start
 assert(readFileSync('build/repeat.bin').equals(original))
 start=performance.now()
 execFileSync('bash',['Tools/cache.sh'])
 const verifiedMS=performance.now()-start
 start=performance.now()
 const cache=readFileSync('build/flow.bin')
 const readMS=performance.now()-start
 assert(cache.equals(original))
 const frames=new Float32Array(cache.buffer,cache.byteOffset,cache.length/4)
 assert(frames.every(Number.isFinite))
 assert(result.still===0&&result.dryLeaks===0&&Math.abs(result.residual)<.001&&result.cfl<.95)
 let foam=0,maxSpeed=0,frameDelta=0,gradient=0
 for(let k=0;k<n;k++){
   const i=(22*n+k)*4
   foam+=frames[i+3]
   maxSpeed=Math.max(maxSpeed,Math.hypot(frames[i+1],frames[i+2]))
   frameDelta+=Math.abs(frames[i]-frames[i+n*4])
   if(k%width!==0&&depth[k]>.1&&depth[k-1]>.1)gradient=Math.max(gradient,Math.abs(frames[i]-frames[i-4]))
 }
 runs.push({steadyMS,rebuildMS,verifiedMS,readMS,bytes:cache.length,meanFoam:foam/n,maxSpeed,meanHeightChange:frameDelta/n,maxWetStep:gradient,...result})
}
writeFileSync('Results/basin.json',JSON.stringify(runs,null,2))
console.log(runs.map(x=>[x.steadyMS,x.rebuildMS,x.verifiedMS,x.readMS,x.residual]))
