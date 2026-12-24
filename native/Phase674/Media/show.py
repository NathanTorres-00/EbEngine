from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
import struct,math,json
src=Path('../../../zealChapel/wdas_cloud')
r=Path('Results')
records=[]
for tag in ('sixteenth','eighth','quarter','half','full'):
 root=r/('Cloud'+tag)
 info=json.loads((root/'grid.json').read_text())
 root=root/'matched'
 info['timings']=json.loads((root/'times.json').read_text())
 for i in range(3):
  data=list(struct.iter_unpack('ffff',(root/f'volume-{i}.f32').read_bytes()))
  assert all(0<=px[3]<=1 and all(map(math.isfinite,px)) for px in data)
  info['transmittance']=sum(x[3] for x in data)/len(data)
  raw=bytes(round(255*min(1,max(0,v))**(1/2.2)) for px in data for v in px[:3])
  Image.frombytes('RGB',(333,180),raw).save(root/f'cloud{i}.png')
 records.append(info)
Path('Evidence/clouds.json').write_text(json.dumps(records,indent=2))
sheet=Image.new('RGB',(999,258),'#132828')
draw=ImageDraw.Draw(sheet)
font=ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc',15)
for j,(p,name) in enumerate([(src/'wdas_cloud_mitsuba_scene.png','Provided Mitsuba reference'),(root/'cloud1.png','Metal · single scattering'),(root/'cloud2.png','Metal · approximate diffusion')]):
 sheet.paste(Image.open(p).resize((333,180)),(333*j,34))
 draw.text((333*j+9,9),name,font=font)
draw.text((10,217),'Cloud data and reference © 2017 Disney Enterprises, Inc. · CC BY-SA 3.0 · Photo reference by Kevin Udy',font=font)
draw.text((10,236),'New Metal renders from the full source reduced 4× per axis · CC BY-SA 3.0 · creativecommons.org/licenses/by-sa/3.0/',font=font)
sheet.save(r/'Clouds.png')
