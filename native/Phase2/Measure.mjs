import {readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
process.chdir(fileURLToPath(new URL('Results/',import.meta.url)))
const read = (name)=>JSON.parse(readFileSync(name+'.json'))
const src = read('motion-4')
const convergence={}
for(const mode of ['glass','path']){
 const checkpoints=read(mode+'-640')
 const linear=(row)=>new Float32Array(readFileSync(row.name+'.f32').buffer)
 const ref=linear(checkpoints.at(-1))
 convergence[mode]=checkpoints.map(row=>{
  const arr=linear(row)
  assert.equal(arr.length,640*360*4)
  let err=0
  for(let k=0;k<arr.length;k+=4)
    for(let c=0;c<3;c++)err+=(ref[k+c]-arr[k+c])**2
  return {spp:row.spp,wall:row.wall,rmse:Math.sqrt(err/(640*360*3))}
 })
}
const data={convergence}
for(const [a,b] of [['lens','fast'],['fast','scaled']]){
 let stats=[],previous
 for(let i=0;i<src.configuration.frames.length;i++){
  const input=readFileSync(a+'-'+i+'.bgra'),test=readFileSync(b+'-'+i+'.bgra')
  assert.equal(input.length,3840*2160*4);assert.equal(test.length,input.length)
  let ss=0,dev=0
  const residual=new Int16Array(3840*2160)
  for(let k=0;k<input.length;k+=4){
   let y=0
   for(let c=0;c<3;c++){
    const diff=test[k+c]-input[k+c]
    ss+=diff*diff;y+=diff*[.0722,.7152,.2126][c]
   }
   residual[k>>2]=Math.round(y)
   if(previous)dev+=Math.abs(previous[k>>2]-residual[k>>2])
  }
  previous=residual
  stats.push({psnr:10*Math.log10(255**2*3840*2160*3/ss),delta:i?dev/(3840*2160):null})
 }
 const meanPSNR=stats.reduce((s,r)=>s+r.psnr,0)/stats.length
 const meanChange=stats.reduce((s,r)=>s+r.delta,0)/(stats.length-1)
 data[a+'To'+b]={stats,meanPSNR,meanChange}
 console.log(a,b,meanPSNR,meanChange)
}
writeFileSync('error.json',JSON.stringify(data,null,2))
