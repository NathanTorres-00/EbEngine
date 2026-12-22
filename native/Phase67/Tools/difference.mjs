// Compare 8-bit renderer output before H.264 conversion, with identical cameras.
import {execFileSync} from 'node:child_process'
import {writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('../Results/',import.meta.url)))
const read=src=>execFileSync('ffmpeg',['-v','error','-i',src,'-f','rawvideo','-pix_fmt','rgb24','-'],{maxBuffer:32*1024*1024})
const results=[]
for(let i=0;i<9;i++){
 const images=['../../Phase65/Results/test15/shot-','test15/shot-'].map(src=>read(src+i+'.png'))
 if(i<8)images.push(read('test15/off-'+i+'.png'))
 const row=[]
 for(const [a,b] of (i<8?[[0,1],[1,2]]:[[0,1]])){
  const x=images[a],y=images[b],N=3840*2160
  if(x.length!==3*N||y.length!==3*N)throw Error('Dimension mismatch')
  const map=Buffer.alloc(N)
  let total=0,count=0
  for(let k=0;k<N;k++){
   const p=k*3
   const dr=Math.abs(x[p]-y[p]),dg=Math.abs(x[p+1]-y[p+1]),db=Math.abs(x[p+2]-y[p+2])
   const delta=Math.max(dr,dg,db)
   total+=dr+dg+db
   if(delta>=8)count++
   map[k]=Math.min(255,delta*6)
  }
  row.push({mean:total/(3*N),percent:100*count/N})
  execFileSync('ffmpeg',['-v','error','-y','-f','image2pipe','-c:v','pgm','-i','-','-frames:v','1','-vf','scale=1440:810:flags=area','diff'+i+'-'+a+b+'.png'],{input:Buffer.concat([Buffer.from('P5 3840 2160 255\n'),map])})
 }
 results.push(row)
 console.log(i,row.map(v=>[+v.mean.toFixed(2),+v.percent.toFixed(2)]))
}
writeFileSync('differences.json',JSON.stringify(results,null,2))
