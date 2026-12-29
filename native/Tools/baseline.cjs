const fs = require('fs/promises'), path = require('path'), assert = require('assert/strict')
const {execFileSync} = require('child_process')
module.exports = async function(win, root, {run,wait,report,out}) {
  const dir=path.join(out,'native/Results')
  const js=code=>win.webContents.executeJavaScript(code)
  const doc=await fs.readFile('examples/River-Light.ebproject','utf8')
  assert(await js('eb.studio.openProject({text:()=>'+JSON.stringify(doc)+'})'))
  await wait(1800)
  report.seed=120491
  report.fixture=await run(()=>eb.studio.project())
  report.runs=[]
  for (let trial=1;trial<=3;trial++) {
    for(const [format,width,frames,label] of [['PNG',1920,1,'stillHD'],['PNG',3840,1,'still4K'],['MP4',1920,384,'riverHD'],['MP4',3840,24,'move4K']]){
      const movie=format==='MP4', name=label+(movie?'.mp4':'.png')
      const film=structuredClone(report.fixture.film)
      if(frames===24){film.shots=film.shots.slice(0,1);film.shots[0].duration=1}
      await js('eb.studio.cine.load('+JSON.stringify(film)+')')
      await js('eb.studio.cine.seek('+(movie?0:13)+',true)')
      await wait(550)
      const before=await fs.readdir(root)
      await run(()=>document.getElementById('output').click())
      await js('Object.entries('+JSON.stringify({format,dimensions:width,shot:'Timeline',fps15:24,samples15:8})+').forEach(([id,v])=>{const el=document.getElementById(id);el.value=v;el.dispatchEvent(new Event("change"))})')
      await run(()=>document.getElementById('enqueue').click())
      const start=performance.now()
      await run(()=>document.getElementById('runQueue').click())
      let status
      do{
        await wait(35)
        status=await run(()=>document.getElementById('outputStatus').textContent)
        if(performance.now()-start>120000)throw Error(status)
      }while(!/complete/i.test(status))
      const seconds=(performance.now()-start)/1000
      const files=(await fs.readdir(root)).filter(n=>!before.includes(n)&&/\.(mp4|png)$/i.test(n))
      assert.equal(files.length,1)
      const dest=path.join(dir,name)
      await fs.copyFile(path.join(root,files[0]),dest)
      const info=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_entries','stream=width,height,codec_name,r_frame_rate,nb_read_frames','-of','json',dest])).streams[0]
      assert.equal(+info.nb_read_frames,frames)
      assert.equal(info.width,width)
      assert.equal(info.height,width*9/16)
      if(movie)assert.equal(info.r_frame_rate,'24/1')
      report.runs.push({name,trial,seconds,info})
      console.log(name,trial,seconds)
      await fs.writeFile(path.join(dir,'baseline.json'),JSON.stringify(report,null,2))
      await run(()=>document.getElementById('dismiss').click())
    }
  }
}
