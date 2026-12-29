import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('../Results/',import.meta.url)))
const views=['Aerial','Forest','Macro']
const records=[],movies={}
for(let cycle=1;cycle<=3;cycle++){
 for(const name of [3,4,5,6,7].map(i=>'s'+i+'-w0').concat(cycle===1?[1,2,3,4,5,6,7].map(i=>'s7-w'+i):[])){
  const base='run'+cycle+'/'+name
  const data=JSON.parse(readFileSync(base+'.json'))
  assert.equal(data.width,1280)
  assert.equal(data.samples,4)
  for(const view of views){
    assert(data[view].replay,base+' '+view)
    assert(data[view].trace.length===9&&data[view].trace.every(t=>t>0))
    const file=base+'-'+view+'.png'
    if(cycle>1)assert(readFileSync(file).equals(readFileSync(file.replace('run'+cycle,'run1'))),file)
    records.push(file)
  }
 }
}
function verify(name,width,height,n){
 const {streams:[s],frames}=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=codec_name,width,height,r_frame_rate,pix_fmt,color_space,color_transfer,color_primaries,duration:frame=best_effort_timestamp_time','-of','json',name+'.mp4']))
 assert.deepEqual([s.width,s.height,s.r_frame_rate,frames.length],[width,height,'24/1',n],name)
 assert(Math.abs(+s.duration-n/24)<.002)
 frames.forEach((frame,i)=>assert(Math.abs(+frame.best_effort_timestamp_time-i/24)<.0001,name))
 movies[name]={...s,n}
}
for(const view of views){
 verify('hd/s'+(view==='Macro'?6:3)+'-w0-'+view,1920,1080,48)
 verify('hd/s7-w0-'+view,1920,1080,48)
 verify('uhd/s7-w0-'+view,3840,2160,48)
 verify(view,2560,720,48)
}
verify('review',2560,720,144)
verify('native',3840,2160,144)
writeFileSync('verification.json',JSON.stringify({records,movies},null,2))
console.log(records.length,'replays and',Object.keys(movies).length,'films verified')
