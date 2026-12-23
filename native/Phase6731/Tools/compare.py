"""Compare registered native stills using all RGB pixels. Generate labeled review strips."""
from pathlib import Path
from PIL import Image,ImageChops,ImageStat,ImageDraw,ImageFont
import math,sys,json,statistics
P=Path
root=P('Results')
names='Valley Canopy Forest Lupine River Falls Flight Sunset Trout'.split()
def report(tag):
 data=json.loads((root/tag/'screen.json').read_text())
 return {p:round(statistics.median(x['wall'] for x in data if x['point']==p),2) for p in set(x['point'] for x in data)}
def compare(b,a):
 times=report(a);ref=report(b)
 out=[]
 for i in sorted(set(times)&set(ref)):
  x,y=[Image.open(root/n/f'shot-{i}.png').convert('RGB') for n in [b,a]]
  assert x.size==y.size==(3840,2160)
  diff=ImageChops.difference(x,y)
  mse=sum(z*z for z in ImageStat.Stat(diff).rms)/3
  out.append(dict(point=i,name=names[i],before=ref[i],after=times[i],psnr=round(10*math.log10(255**2/mse),3) if mse else 'exact',peak=max(c[1] for c in diff.getextrema())))
 return out
def sheet(b,a,points):
 w=640; h=360
 canvas=Image.new('RGB',(2*w,len(points)*(h+34)),(16,28,29))
 font=ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc',17)
 draw=ImageDraw.Draw(canvas)
 for j,i in enumerate(points):
  for k,n in enumerate([b,a]):
   im=Image.open(root/n/f'shot-{i}.png').convert('RGB')
   y=j*(h+34)
   canvas.paste(im.resize((w,h),Image.Resampling.LANCZOS),(w*k,y+34))
   draw.text((w*k+10,y+6),names[i]+'   /   '+n,font=font,fill='white')
 canvas.save(root/(b+'-'+a+'.jpg'),quality=94)
if __name__=='__main__':
 b,a=sys.argv[1:3];data=compare(b,a)
 p=P('Evidence')/(b+'-'+a+'.json')
 p.write_text(json.dumps(data,indent=2))
 print(b,a,[(x['point'],x['before'],x['after'],x['psnr']) for x in data],flush=True)
 if len(sys.argv)>3:sheet(b,a,list(map(int,sys.argv[3:])))
