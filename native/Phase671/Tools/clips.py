"""Create short matched clips, cropped in time only, for the milestone review."""
from stages import *
controlMovie=results/'control1/Results/15/River-Valley.mp4'
for k in ['Graph','Depth','Writer','Queue','Pipeline']:
    path=results/k/'clip'
    assert [f['index'] for f in load(path/'take.json')['frames']]==list(range(1044,1068))
    video=path/'compare.mp4'
    vf='[0:v]setpts=PTS-STARTPTS,scale=960:540[l];[1:v]setpts=PTS-STARTPTS,scale=960:540[r];[l][r]hstack=shortest=1'
    sp.run(['ffmpeg','-v','error','-y','-ss','43.5','-i',controlMovie,'-i',path/'take.mp4','-filter_complex',vf,'-frames:v','24','-c:v','libx264','-preset','veryfast','-crf','15',video],check=True)
    assert int(sp.check_output(['ffprobe','-v','error','-count_frames','-show_entries','stream=nb_read_frames','-of','csv=p=0',video]))==24
    print(k,'matched',flush=True)
