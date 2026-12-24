"""Frame-indexed motion review. Only the presentation copies are downscaled."""
from pathlib import Path
import json,subprocess as sp,statistics as st,sys
from PIL import Image,ImageDraw,ImageFont
out=Path('Results')
root=Path('../Phase6731/Results')
base=root/'filmE3/Results/15'
def load(f):return json.loads(f.read_text())
def run(args):sp.run(['ffmpeg','-loglevel','error','-nostdin','-n',*args],check=True)
def report(tag,name):
 src=root/tag
 d=load(src/'take.json')
 rows=d['frames']
 k=d['shot']
 lookup={v['index']:v for v in load(base/f'shot{k}.json')['frames']}
 first=rows[0]['index']
 assert [v['index'] for v in rows]==list(range(first,first+24))
 assert not any(v['invalidLinear'] for v in rows)
 before=[lookup[v['index']] for v in rows]
 def stats(r):return dict(medianMS=round(st.median(v['ms'] for v in r),2),gpuMS=round(st.mean(v['gpu'] for v in r),2),maxThermal=max(v['thermalState'] for v in r),peakBytes=max(v['metal'] for v in r))
 label=Image.new('RGB',(1920,66),'#112326')
 draw=ImageDraw.Draw(label)
 for i,l in enumerate(['QUALIFIED   /   RELEASE E','STUDY   /   '+name.upper()]):
  draw.text((24+960*i,16),l,font=ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc',26),fill='#c6ebd0')
 banner=out/(tag+'.png')
 label.save(banner)
 pair=out/(tag+'.mp4')
 if not pair.exists():
  run(['-ss',str(first/24),'-i',base/'River-Valley.mp4','-i',src/'take.mp4','-loop','1','-i',banner,'-filter_complex','[0:v]trim=end_frame=24,setpts=PTS-STARTPTS,scale=960:540[a];[1:v]setpts=PTS-STARTPTS,scale=960:540[b];[a][b]hstack=shortest=1[cmp];[2:v]fps=24[title];[title][cmp]vstack=shortest=1','-frames:v','24','-c:v','libx264','-threads','3','-preset','fast','-crf','14','-pix_fmt','yuv420p','-an',pair])
 probe=json.loads(sp.check_output(['ffprobe','-v','error','-show_streams','-of','json',pair]))['streams'][0]
 assert int(probe['nb_frames'])==24 and probe['avg_frame_rate']=='24/1'
 return dict(tag=tag,name=name,first=first,spp=d['spp'],base=stats(before),study=stats(rows))
version=sys.argv[1]
tags=['Hero2','Hero3','Hero4','Overflow','Hero5','Hero8'] if version=='Water' else ['Grove','Flower','Hero4','Overflow','Hero5','Fish']
rows=[report(t,n) for t,n in zip(tags,['Forest','Lupine','River rock','Waterfall','Dive','Trout'])]
Path('Evidence',version+'.json').write_text(json.dumps(rows,indent=2))
playlist=out/(version+'.txt')
playlist.write_text(''.join("file '"+t+".mp4'\n" for t in tags))
film=out/(version+'.mp4')
if not film.exists():run(['-f','concat','-i',playlist,'-c','copy','-movflags','+faststart',film])
