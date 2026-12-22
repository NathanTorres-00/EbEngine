"""Compile a separate diagnostic runner to inspect pre-encode frames without touching timed binaries."""
from job import *
from screen import baseline
import re
out=results/'audit'
out.mkdir(exist_ok=True)
bundle=out/'Audit.app/Contents'
(bundle/'MacOS').mkdir(parents=True,exist_ok=True)
if not (bundle/'Resources').exists():(bundle/'Resources').symlink_to(resources)
shutil.copy(app/'Info.plist',bundle)
runner=bundle/'MacOS/eblab'
source=(root/'Lab/Film.swift').read_text()
source=source.replace('[146,96,96,96,96,96,84,60,155]', 'env["AUDIT_FRAMES"]!.split(separator:",").map { Int($0)! }')
source=source.replace('id == 8 ? 5 : id','cuts.lastIndex(where: { $0 <= points[id] })!')
source=source.replace('frame(shotID, points[id],','frame(shotID, points[id]-cuts[shotID],')
source=source.replace('if rep == 0 { try large.save(path("shot-"+String(id)+".png")) }','''if rep == 0 {
          let pixels = large.pixels()
          if r.linearReadback {
            precondition(pixels == Data(bytes: large.readback.contents(),count: pixels.count))
          }
          try large.save(path("shot-"+String(points[id])+".png"))
        }''')
(out/'Audit.swift').write_text(source)
sp.run(['swiftc','-j','4','-module-cache-path',build/'modules','-O',*[p for p in (root/'Lab').glob('*.swift') if p.name!='Film.swift'],out/'Audit.swift',build/'scene.o','-lc++','-o',runner],check=True)
if 'build' in sys.argv:sys.exit()
points=sorted({p['index'] for pair in load(results/'motion.json') for p in pair['shots']}|{550,551,552,1080,1081,1082})
for k in (0,7):
    folder=out/str(k)
    folder.mkdir(exist_ok=True)
    settings=load(results/'J/config.json')['settings']
    settings.update(EB_OPT=str(k),EB_REPS='1',AUDIT_FRAMES=','.join(map(str,points)))
    sp.run([runner,'study6'],cwd=folder,env={**os.environ,**settings},check=True)
summary={}
for i in points:
    def rgb(k):
        return sp.check_output(['ffmpeg','-loglevel','error','-i',out/str(k)/f'shot-{i}.png','-pix_fmt','rgb24','-f','rawvideo','-'])
    a,b=rgb(0),rgb(7)
    # Iterate over unequal blocks only.
    change=[]
    for j in range(0,len(a),4096):
        u,v=a[j:j+4096],b[j:j+4096]
        if u!=v:change.extend(abs(x-y) for x,y in zip(u,v) if x!=y)
    summary[i]=dict(peak=max(change,default=0),channels=len(change))
    print(i,summary[i],flush=True)
save(out/'audit.json',summary)
