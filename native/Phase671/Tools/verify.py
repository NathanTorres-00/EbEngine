"""Independently decode every delivery and check the checkpoint packet sequence."""
import subprocess as sp
from job import results, save, load, sha, shots
import sys, json, hashlib, statistics, math

def probe(file,*args):
    return json.loads(sp.check_output(['ffprobe','-v','error','-select_streams','v:0',*args,'-of','json',file]))
def packets(file):
    return [x['data_hash'] for x in probe(file,'-show_packets','-show_data_hash','sha256','-show_entries','packet=data_hash')['packets']]
def check(folder):
    film=folder/'River-Valley.mp4'
    info=probe(film,'-show_entries','stream=width,height,r_frame_rate,duration,color_primaries,color_transfer,color_space,pix_fmt,nb_frames:packet=pts_time')
    stream,=info['streams']
    assert [stream[x] for x in ('width','height','r_frame_rate','color_primaries','color_transfer','color_space','pix_fmt','nb_frames')]==[3840,2160,'24/1','bt709','bt709','bt709','yuv420p','1440'],stream
    assert abs(float(stream['duration'])-60)<.00001
    frames=info['packets']
    assert len(frames)==1440
    error=max(abs(float(f['pts_time'])-i/24) for i,f in enumerate(frames))
    assert error < .00001, error
    source=[]
    for i,count in enumerate(shots):
        video=folder/f'shot{i}.mp4'
        assert sha(video)==load(video.with_suffix('.json'))['sha']
        seq=packets(video)
        assert len(seq)==count
        source.extend(seq)
    final=packets(film)
    if final!=source:
        # MP4 concat can insert AVC sequence headers at IDR frames.
        def normalized(args):
            p=sp.check_output(['ffmpeg','-v','error',*args,'-c:v','copy','-bsf:v','h264_mp4toannexb,filter_units=pass_types=1-5','-f','framehash','-'])
            return [l.split(b',')[-1] for l in p.splitlines() if l and not l.startswith(b'#')]
        a=normalized(['-f','concat','-i',folder/'list.txt'])
        b=normalized(['-i',film])
        assert a==b and len(a)==1440
    # Decode all pictures, check for frozen adjacent frames and largest non-cut changes.
    proc=sp.Popen(['ffmpeg','-xerror','-v','error','-i',film,'-vf','scale=96:54:flags=area,format=gray','-f','rawvideo','-'],stdout=sp.PIPE)
    prev=None
    diffs=[]
    hashes=[]
    for i in range(1440):
        data=proc.stdout.read(96*54)
        assert len(data)==96*54
        hashes.append(hashlib.sha256(data).hexdigest())
        if i and i not in [sum(shots[:k]) for k in range(1,8)]:
            diffs.append((sum(abs(a-b) for a,b in zip(data,prev))/len(data),i))
        prev=data
    assert not proc.stdout.read() and proc.wait()==0
    save(folder/'luma.json',hashes)
    result=dict(sha=sha(film),stream=stream,bytes=film.stat().st_size,maxTimestampError=error,decoded=len(frames),sequence=True,
                identical=[i for d,i in diffs if not d],changes=sorted(diffs,reverse=True)[:12])
    save(folder/'verified.json',result)
    print(folder.name,result,flush=True)
if __name__=='__main__':
    for name in sys.argv[1:]:check(results/name)
