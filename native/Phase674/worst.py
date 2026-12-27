"""Pair the worst interpolation frame from each study with the very same reference frame."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import json,io,subprocess as sp
B=Path('../Phase6731/Results')
R=Path('Results')
records=[]
pairs=['Behind-VeilA','Behind-VeilB','Fish-LensA','Fish-LensB','LensB-PhotonFilm']
board=Image.new('RGB',(1280,400*len(pairs)),'#11282b')
draw=ImageDraw.Draw(board)
for i,pair in enumerate(pairs):
 rows=json.loads((B.parent/'Evidence'/(pair+'.json')).read_text())
 k=rows[1]['motion']['worst']['frame']
 assert rows[0]['indices']==rows[1]['indices']
 records.append(dict(pair=pair,index=rows[1]['indices'][k],local=k,score=rows[1]['motion']['worst']['db']))
 for j,r in enumerate(rows):
  tag=r['tag']
  cmd=['ffmpeg','-v','error','-ss',str(k/24),'-i',B/tag/'take.mp4','-frames:v','1','-f','image2pipe','-vcodec','png','-']
  frame=Image.open(io.BytesIO(sp.check_output(cmd)))
  assert frame.size==(3840,2160)
  board.paste(frame.resize((640,360)),(j*640,400*i+40))
  draw.text((640*j+12,400*i+9),f"{tag}   /   frame {r['indices'][k]}   /   {r['motion']['frames'][str(k)]:.2f} dB",font=ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc',17))
board.save(R/'Worst.jpg',quality=95)
Path('Evidence/worst.json').write_text(json.dumps(records,indent=2))
