import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
process.chdir(decodeURIComponent(new URL('../Results/',import.meta.url).pathname))
const movies={}
function test(path,width,height,count){
 const {streams:[s],frames}=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=codec_name,width,height,r_frame_rate,pix_fmt,color_space,color_transfer,color_primaries,duration:frame=best_effort_timestamp_time','-of','json',path]))
 assert.deepEqual([s.width,s.height,s.r_frame_rate,frames.length],[width,height,'24/1',count],path)
 assert(Math.abs(+s.duration-count/24)<0.001)
 frames.forEach((frame,i)=>assert(Math.abs(+frame.best_effort_timestamp_time-i/24)<.0001,path))
 movies[path]={...s,count}
}
for(let i of [1,2,3]){
 test((i===1?'':'repeat'+i+'/')+'orbit-3840.mp4',3840,2160,120)
 const root='trial'+i+'/'
 for(let j of [0,2])test(root+'canopy-'+j+'.mp4',1920,1080,120)
 test(root+'legacy.mp4',1920,1080,384)
 const q=JSON.parse(readFileSync(root+'quarry.json'))
 assert(q.match&&q.reversal.length===96&&q.reversal.every(x=>x.loaded<=12))
 assert(readFileSync(root+'jump-31.png').equals(readFileSync(root+'jump-95.png')))
 const diffs=JSON.parse(readFileSync(root+'visibility-1920.json')).records.filter(x=>'changedChannels' in x)
 assert(diffs.length===48&&diffs.every(x=>x.changedChannels===0))
}
test('film-pair.mp4',2560,720,120)
test('flight.mp4',1920,540,120)
test('original.mp4',1920,540,384)
writeFileSync('verification.json',JSON.stringify(movies,null,2))
console.log(Object.keys(movies).length,'films verified',movies['orbit-3840.mp4'])
