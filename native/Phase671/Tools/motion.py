"""Run after cold trials so concurrent FFmpeg work never competes with timed validation."""
from job import *
import re,statistics
def film(k):
    return results/k/'Results/15/River-Valley.mp4'
def analyze(i,src,dst):
    log=results/f'ssim{i}.txt'
    cmd=['ffmpeg','-v','error','-xerror','-i',src,'-i',dst,'-filter_complex',f'[0:v][1:v]ssim=stats_file={log.name}:shortest=1','-f','null','-']
    sp.run(cmd,check=True,cwd=results)
    scores=[float(x) for x in re.findall(r'All:([0-9.]+)',log.read_text())]
    assert len(scores)==1440 and all(0<=x<=1 for x in scores)
    byshot=[]
    a=0
    for n in shots:
        span=scores[a:a+n]
        byshot.append(dict(mean=statistics.mean(span),low=min(span),index=a+span.index(min(span))))
        a+=n
    return dict(label=f'Pair {i}',frames=len(scores),mean=statistics.mean(scores),min=min(scores),index=scores.index(min(scores)),shots=byshot)
def preview(src,dst):
    out=results/'comparison.mp4'
    vf='[0:v]scale=1280:720:flags=lanczos[l];[1:v]scale=1280:720:flags=lanczos[r];[l][r]hstack'
    sp.run(['ffmpeg','-v','error','-xerror','-y','-i',src,'-i',dst,'-filter_complex',vf,'-c:v','h264_videotoolbox','-b:v','28000000','-bf','0','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart',out],check=True)
    s=json.loads(sp.check_output(['ffprobe','-v','error','-count_frames','-show_entries','stream=width,height,nb_read_frames,duration,r_frame_rate','-of','json',out]))['streams'][0]
    assert [s[k] for k in ['width','height','nb_read_frames','r_frame_rate','duration']]==[2560,720,'1440','24/1','60.000000']
    save(results/'preview.json',s)
if __name__=='__main__':
    checks=[]
    for kind in ['graph','pipeline']:
      for number in range(1,4):
        i=kind+str(number)
        src,dst=film('control'+str(number)),film(i)
        report=analyze(i,src,dst)
        print(report,flush=True)
        checks.append(report)
        if i=='graph1':preview(src,dst)
        save(results/'motion.json',checks)
