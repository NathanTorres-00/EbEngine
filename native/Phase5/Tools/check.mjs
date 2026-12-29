import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('../Results/',import.meta.url)))
const views=['River','Falls','Rain','Flock','Trout']
const records=[],movies={}
for(let cycle=1;cycle<=3;cycle++){
 for(const name of [7,8,9,10,11,12].map(i=>'s'+i+'-w0')){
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
for(const [index,view] of views.entries()){
 const base=7+Math.min(index,3)
 verify('hd/s'+base+'-w0-'+view,1920,1080,48)
 verify('hd/s'+(base+1)+'-w0-'+view,1920,1080,48)
 for(const stage of [11,12]){
  verify('uhd/s'+stage+'-w0-'+view,3840,2160,48)
  assert(JSON.parse(readFileSync('master/s'+stage+'-w0.json'))[view].replay)
 }
 verify(view,2560,720,48)
}
verify('hd/s12-w0-Trout',1920,1080,48)
verify('review',2560,720,240)
verify('native',3840,2160,240)
writeFileSync('verification.json',JSON.stringify({records,movies},null,2))
console.log(records.length,'replays and',Object.keys(movies).length,'films verified')
