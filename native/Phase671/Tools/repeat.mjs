// Compare uncompressed color channels, including independent replays of the control.
import {execFileSync} from 'node:child_process'
import {writeFileSync} from 'node:fs'
const files=['audit/control/shot-779','audit/graph/shot-779']
for(const name of ['control','queue','graph'])
 for(let i=0;i<4;i++)files.push('repeat/'+name+'/run'+i)
const frames=files.map(file=>execFileSync('ffmpeg',['-v','error','-i','Results/'+file+'.png','-pix_fmt','rgb24','-f','rawvideo','-'],{maxBuffer:32*1024*1024}))
const report=[]
for(let i=0;i<frames.length;i++)for(let j=i+1;j<frames.length;j++){
 let histogram=[0,0,0],a=frames[i],b=frames[j],max=0,offset=0
 if(a.length!==3840*2160*3||a.length!==b.length)throw Error('Invalid size')
 for(let n=0;n<a.length;n++){
  const v=Math.abs(a[n]-b[n])
  if(v>max){max=v;offset=n}
  histogram[v]=(histogram[v]||0)+1
 }
 report.push({left:files[i],right:files[j],histogram,max,x:Math.floor(offset/3)%3840,y:Math.floor(offset/(3*3840))})
}
writeFileSync('Results/repeat.json',JSON.stringify(report,null,2))
console.log(report[0],report.filter(x=>x.max>=2).length)
