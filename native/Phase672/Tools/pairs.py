import subprocess as sp,json,statistics
from pathlib import Path
out=Path('Results')
quality={}
for name in ['stone','tree','rig']:
    count=24 if name=='rig' else 1
    files=[]
    diffs=[]
    for i in range(count):
        a,b=[(out/f'{name}{k}{i}.rgba').read_bytes() for k in ('Source','Native')]
        assert len(a)==len(b)==960*720*4 and len(set(a))>10
        diffs.append(sum(x!=y for x,y in zip(a,b)) if a!=b else 0)
    quality[name]=diffs
    cmd=['ffmpeg','-y','-v','error']
    for k in ['Source','Native']:
        cmd+=['-f','image2','-framerate','24','-video_size','960x720','-pixel_format','rgba','-vcodec','rawvideo','-i',out/(name+k+'%d.rgba')]
    cmd+=['-filter_complex','[0:v][1:v]hstack']
    sp.run(cmd+['-frames:v','1',out/(name+'.png')],check=True)
    if name=='rig':
        sp.run(cmd+['-pix_fmt','yuv420p','-crf','14','-preset','veryfast',out/'swim.mp4'],check=True)
    sp.run(['ffmpeg','-v','error','-y','-i',out/(name+'.png'),'-vf','scale=900:338',out/(name+'-small.png')],check=True)
(out/'quality.json').write_text(json.dumps(quality))
for asset,left,right in [('rockMap','stoneDetailNative','stoneDetailMapped'),('treeMap','treeDetailNative','treeDetailMapped'),('glbRock','stoneNative','stoneGLB')]:
    cmd=['ffmpeg','-v','error','-y']
    for k in (left,right):cmd+=['-f','rawvideo','-s','960x720','-pix_fmt','rgba','-i',out/(k+'0.rgba')]
    sp.run(cmd+['-filter_complex','[0:v][1:v]hstack','-frames:v','1',out/(asset+'.png')],check=True)
    sp.run(['ffmpeg','-v','error','-y','-i',out/(asset+'.png'),'-vf','scale=900:338',out/(asset+'-small.png')],check=True)
