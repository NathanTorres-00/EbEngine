from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
p=Path('Results')
def sheet(name,tags):
    dst=Image.new('RGB',(320*len(tags),360),'#112322')
    d=ImageDraw.Draw(dst)
    for j,(tag,title) in enumerate(tags):
        im=Image.open(p/(tag+'.ppm'))
        dst.paste(im.resize((320,320),Image.Resampling.NEAREST),(320*j,40))
        d.text((320*j+12,9),title,font=ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc',18))
    dst.save(p/(name+'.png'))
sheet('Reference',[('Cornell','Metal   /   4096 spp'),('Cycles','Cycles CPU   /   4096 spp'),('Difference','Absolute difference   × 10')])
sheet('Transport',[('Beauty','Matte'),('Chrome','Mirror'),('Copper','Rough conductor'),('Glass','Absorbing glass')])
sheet('Progress',[('1','1 spp'),('16','16 spp'),('256','256 spp'),('Cornell','4096 spp')])
sheet('Bounce',[('Direct','Direct only'),('Cornell','Eight bounces'),('Deep','Sixteen bounces')])
