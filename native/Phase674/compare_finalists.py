"""Match frame IDs, preserve native media and emit side-by-side reviews with wall timing."""
from pathlib import Path
import json,subprocess as sp,statistics as st
from PIL import Image,ImageDraw,ImageFont
R=Path('Results')
B=Path('../Phase6731/Results')
base=B/'filmE3/Results/15'
def load(p):return json.loads(p.read_text())
def run(args):sp.run(['ffmpeg','-nostdin','-v','error','-xerror','-n',*args],check=True)
def probe(file,n):
 meta=json.loads(sp.check_output(['ffprobe','-v','error','-show_streams','-of','json',file]))['streams'][0]
 assert int(meta['nb_frames'])==n and meta['avg_frame_rate']=='24/1'
 return meta
def label(name,text):
 img=Image.new('RGB',(1920,60),'#102627')
 dr=ImageDraw.Draw(img)
 for x,s in zip([22,982],text):
  dr.text((x,13),s,font=ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc',24),fill='#e0e8c5')
 img.save(R/f'{name}.png')
def summary(frames):
 assert not any(x['invalidLinear'] for x in frames)
 return dict(medianMS=st.median(x['ms'] for x in frames),p95MS=sorted(x['ms'] for x in frames)[22],peakMetal=max(x['metal'] for x in frames),thermal=max(x['thermalState'] for x in frames))
def compare(new,name):
 src=B/new
 d=load(src/'take.json')
 assert d['device']=='Apple M1 Pro' and not d['scaled']
 frames=d['frames']
 first=frames[0]['index']
 assert [x['index'] for x in frames]==list(range(first,first+24))
 old=load(base/f"shot{d['shot']}.json")
 assert d['spp']==old['spp']
 a={x['index']:x for x in old['frames']}
 before=summary([a[x['index']] for x in frames])
 after=summary(frames)
 spec=load(src/'spec.json')
 assert spec['hashes']==load(B/'FieldC/spec.json')['hashes']
 assert spec['env'].get('EB_INSERT') is None
 meta=probe(src/'take.mp4',24)
 assert (meta['width'],meta['height'])==(3840,2160)
 label(new,[f"RELEASE E    /    {name}    /    {before['medianMS']:.0f} ms",f"STUDY C    /    {name}    /    {after['medianMS']:.0f} ms"])
 cmp=R/f'{new}.mp4'
 if not cmp.exists():
  run(['-ss',str(first/24),'-i',base/'River-Valley.mp4','-i',src/'take.mp4','-loop','1','-i',R/f'{new}.png','-filter_complex','[0:v]trim=end_frame=24,setpts=PTS-STARTPTS,scale=960:540[a];[1:v]setpts=PTS-STARTPTS,scale=960:540[b];[a][b]hstack=shortest=1[cmp];[2:v]fps=24[title];[title][cmp]vstack=shortest=1','-frames:v','24','-c:v','libx264','-threads','3','-preset','fast','-crf','13','-pix_fmt','yuv420p','-an',cmp])
 probe(cmp,24)
 return dict(tag=new,subject=name,index=first,samples=d['spp'],baseline=before,study=after)
rows=[compare(key+'C',key) for key in ['Forest','Lupine','Rock','Falls','Trout']]
playlist=R/'Finalists.txt'
playlist.write_text(''.join("file '"+r['tag']+".mp4'\n" for r in rows))
movie=R/'Finalists.mp4'
if not movie.exists():run(['-f','concat','-i',playlist,'-c','copy','-movflags','+faststart',movie])
probe(movie,120)
run(['-i',movie,'-f','null','-'])
Path('Evidence/finalists.json').write_text(json.dumps(rows,indent=2))
for row in rows:print(row['subject'],*[round(row[k]['medianMS']) for k in ['baseline','study']])
