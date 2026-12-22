// Compare the actual pre-encode RGBA8 outputs, never resized previews.
import {execFileSync as run} from 'node:child_process'
import {unlinkSync, writeFileSync, readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
const base='../Phase66/Results/test15', N=3840*2160
const hash=x=>createHash('sha256').update(readFileSync(x)).digest('hex')
const read=x=>run('ffmpeg',['-v','error','-i',x,'-pix_fmt','rgb24','-f','rawvideo','-'],{maxBuffer:32*1024*1024})
const rois=[[2340,200],[1350,1180],[1240,1210],[1540,695],[1240,1210],[1530,990],[1510,750],[1310,800],[2300,730]]
const keys=process.argv.slice(2),rows=Object.fromEntries(keys.map(k=>[k,[]]))
for(let i=0;i<9;i++){
  const a=join(base,'shot-'+i+'.png'),src=read(a)
  if(src.length!==N*3)throw Error('Incorrect image size')
  const cache=new Map([[hash(a),{psnr:null,mean:0,pct:0,max:0,roi:0}]])
  const [x,y]=rois[i]
  for(const key of keys){
    const folder='Results/'+key, b=join(folder,'shot-'+i+'.png'),h=hash(b)
    if(!cache.has(h) || cache.get(h).max){
      const dst=read(b)
      if(dst.length!==src.length)throw Error('Invalid comparison image')
      let total=0,sq=0,changed=0,max=0,crop=0
      const diff=Buffer.alloc(N)
      for(let j=0;j<N;j++){
        const p=j*3,r=Math.abs(dst[p]-src[p]),g=Math.abs(dst[p+1]-src[p+1]),v=Math.abs(dst[p+2]-src[p+2])
        const d=Math.max(r,g,v)
        total+=r+g+v;sq+=r*r+g*g+v*v
        if(d>=8)changed++
        if(d>max)max=d
        if(j%3840>=x && j%3840<x+580 && j>=y*3840 && j<(y+410)*3840)crop+=r+g+v
        diff[j]=Math.min(d*8,255)
      }
      const metrics={psnr:sq?10*Math.log10(255*255*N*3/sq):null,mean:total/(N*3),pct:changed*100/N,max,roi:crop/(580*410*3)}
      cache.set(h,metrics)
      if(max){ const raw=join(folder,'difference.raw');writeFileSync(raw,diff);run('ffmpeg',['-v','error','-y','-f','rawvideo','-pix_fmt','gray','-s','3840x2160','-i',raw,'-vf','scale=1280:720:flags=area',join(folder,'diff'+i+'.png')]);unlinkSync(raw)}
    }
    rows[key].push(cache.get(h))
  }
}
for (const [key,m] of Object.entries(rows)){
  writeFileSync('Results/'+key+'/quality.json',JSON.stringify(m,null,2))
  console.log(key,'mean absolute RGB',m.map(x=>x.mean.toFixed(3)).join(' '),'max',Math.max(...m.map(x=>x.max)))
}
