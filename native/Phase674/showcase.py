"""R28. Match entire delivered movies by frame, plus an ungraded 15-second edit."""
import json, shutil, subprocess as sp
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

R=Path('Results')
B=Path('../Phase6731/Results')
def verify(path,n,width,height):
    probe=json.loads(sp.check_output(['ffprobe','-v','error','-show_entries',
        'stream=width,height,avg_frame_rate,color_space,nb_frames:packet=pts_time','-of','json',path]))
    s,=probe['streams']
    assert (s['width'],s['height'],s['avg_frame_rate'],s['color_space'],int(s['nb_frames']))==(width,height,'24/1','bt709',n)
    pts=sorted(float(p['pts_time']) for p in probe['packets'])
    assert len(pts)==n and max(abs(i/24-t) for i,t in enumerate(pts))<.00001
def render(name,n,width,height,args):
    print(name,flush=True)
    dst=R/(name+'.mp4')
    if not dst.exists():
        sp.run(['ffmpeg','-nostdin','-v','error','-xerror','-n','-filter_complex_threads','3',*args,
                '-an','-c:v','libx264','-threads','4','-preset','veryfast','-crf','14','-pix_fmt','yuv420p',
                '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart',dst],check=True)
    verify(dst,n,width,height)
if not __debug__ or shutil.disk_usage('.').free<16*(1<<30):raise SystemExit('Check free space and assertions')
a,b=[B/tag/'Results/15/River-Valley.mp4' for tag in ('filmE3','filmFieldC1')]
for source in (a,b):verify(source,1440,3840,2160)
title=Image.new('RGB',(1920,60),'#102627')
draw=ImageDraw.Draw(title)
font=ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc',24)
for offset,text in [(22,'RELEASE E    /    PRODUCTION'),(982,'STUDY C    /    EXPERIMENT')]:
    draw.text((offset,14),text,font=font,fill='#e0e8c5')
title.save(R/'PairTitle.png')
render('FullPair',1440,1920,600,['-threads','3','-i',a,'-threads','3','-i',b,'-i',R/'PairTitle.png','-filter_complex',
    '[0:v]scale=960:540:flags=lanczos,setpts=PTS-STARTPTS[a];[1:v]scale=960:540:flags=lanczos,setpts=PTS-STARTPTS[b];'
    '[a][b]hstack=shortest=1,pad=1920:600:0:60[p];[2:v]scale=out_color_matrix=bt709,format=yuv420p[t];[p][t]overlay=0:0:eof_action=repeat'])
# 3 s forest, 3 s lupine, 3 s rock, 4 s continuous waterfall-to-trout dive, 2 s sunset.
edit=[(444,516),(636,708),(828,900),(1032,1128),(1368,1416)]
assert sum(end-start for start,end in edit)==360
expr='+'.join(f'between(n,{start},{end-1})' for start,end in edit)
render('RiverStudy',360,1920,1080,['-threads','4','-i',b,'-vf',f"select='{expr}',setpts=N/(24*TB),scale=1920:1080:flags=lanczos"])

# The history view aligns edit time. It deliberately preserves camera and scene changes.
import hashlib
history=[Path('../Phase66/Results/15'),Path('../Phase673/Results/film4/Results/15'),a.parent,b.parent]
def evidence(folder):
    video=folder/'River-Valley.mp4'
    verify(video,1440,3840,2160)
    tag=json.loads((folder/'delivery.json').read_text())
    record=json.loads((folder/'verified.json').read_text())
    digest=hashlib.sha256()
    with video.open('rb') as f:
        for chunk in iter(lambda:f.read(4<<20),b''):digest.update(chunk)
    assert tag['sha']==record['sha']==digest.hexdigest()
    assert record['decoded']==1440 and record['sequence'] and not record['identical']
    return dict(source=str(video),sha=record['sha'],seconds=tag['total'])
records=[evidence(d) for d in history]
records.append(evidence(Path('../Phase67/Results/candidate1/Results/15')))
Path('Evidence/history.json').write_text(json.dumps(records,indent=2))
labels=['6.6    /    ORIGINAL','6.7.3    /    MATERIALS','6.7.3.1    /    RELEASE E','6.7.4    /    STUDY C']
mat=Image.new('RGBA',(1920,1200),(0,0,0,0))
draw=ImageDraw.Draw(mat)
filters=[]
args=[]
for i,folder in enumerate(history):
    x=(i%2)*960
    y=(i//2)*600
    draw.rectangle((x,y,x+959,y+59),fill='#102627')
    draw.text((x+22,y+14),labels[i],font=font,fill='#e0e8c5')
    args.extend(['-threads','2','-i',folder/'River-Valley.mp4'])
    filters.append(f'[{i}:v]scale=960:540:flags=lanczos,setpts=PTS-STARTPTS,pad=960:600:0:60[v{i}]')
mat.save(R/'HistoryLabels.png')
filters.append('[v0][v1][v2][v3]xstack=inputs=4:layout=0_0|960_0|0_600|960_600:shortest=1[p]')
filters.append('[p][4:v]overlay=0:0:eof_action=repeat')
render('Evolution',1440,1920,1200,[*args,'-i',R/'HistoryLabels.png','-filter_complex',';'.join(filters)])

# One second per checkpoint, no optical flow or invented intermediate path frames.
for index,(i,subject) in enumerate(zip([2,3,4,5,8],['Forest floor','Lupine','River stone','Waterfall','Trout'])):
    folder=B/f'LinearS{i}N0'
    times={r['spp']:r['gpuMS'] for r in json.loads((folder/'path-320.json').read_text())}
    for j,n in enumerate([4,64,512]):
        board=Image.new('RGB',(1280,840),'#102627')
        draw=ImageDraw.Draw(board)
        draw.text((24,14),f'{index+1:02d}    /    {subject}     •     Path study at 320 × 180',font=font,fill='#e0e8c5')
        draw.text((24,795),f'{n} spp     /     {times[n]:,.1f} ms GPU     /     Fixed camera    •    Simplified materials',font=font,fill='#e0e8c5')
        board.paste(Image.open(folder/f'path-320-{n}.png').resize((1280,720),Image.Resampling.NEAREST),(0,60))
        board.save(R/f'PathStudy{3*index+j:02d}.png')
render('PathStudy',360,1280,840,['-framerate','1','-i',R/'PathStudy%02d.png','-vf','fps=24,scale=out_color_matrix=bt709'])
