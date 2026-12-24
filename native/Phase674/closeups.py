from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import json,subprocess as sp,statistics
R=Path('Results')
B=Path('../Phase6731/Results')
rows=[]
tags=['Floor','Rack','Stone','Behind','School']
for tag,name in zip(tags,['Forest floor','Lupine focus pull','Rock scan','Behind the falls','Trout school']):
 a=json.loads((B/tag/'take.json').read_text())
 frames=a['frames']
 first=frames[0]['index']
 assert [x['index'] for x in frames]==list(range(first,first+24)) and not any(x['invalidLinear'] for x in frames)
 ms=statistics.median(x['ms'] for x in frames)
 rows.append(dict(tag=tag,first=first,median=ms,spp=a['spp'],maxThermal=max(x['thermalState'] for x in frames)))
 caption=Image.new('RGB',(1280,58),'#142426')
 ImageDraw.Draw(caption).text((20,13),f'{name}    /    4K study    /    {ms:.0f} ms median frame    /    {a["spp"]} samples',font=ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc',23),fill='#d3ece3')
 caption.save(R/(tag+'Label.png'))
 dest=R/(tag+'Insert.mp4')
 if not dest.exists():
  sp.run(['ffmpeg','-loglevel','error','-n','-i',B/tag/'take.mp4','-loop','1','-i',R/(tag+'Label.png'),'-filter_complex','[0:v]scale=1280:720[a];[1:v]fps=24[b];[b][a]vstack=shortest=1','-frames:v','24','-c:v','libx264','-crf','13','-pix_fmt','yuv420p','-an',dest],check=True)
playlist=R/'Inserts.txt'
playlist.write_text(''.join("file '"+t+"Insert.mp4'\n" for t in tags))
if not (R/'Inserts.mp4').exists():
 sp.run(['ffmpeg','-loglevel','error','-n','-f','concat','-i',playlist,'-c','copy','-movflags','+faststart',R/'Inserts.mp4'],check=True)
Path('Evidence/inserts.json').write_text(json.dumps(rows,indent=2))
