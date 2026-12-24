import json
from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
R=Path('Results')
def sheet(name,tags):
    img=Image.new('RGB',(384*len(tags),434),'#112325')
    font=ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc',17)
    d=ImageDraw.Draw(img)
    for i,tag in enumerate(tags):
        root=R/("UV"+tag) if (R/("UV"+tag)/"run.json").exists() else R/tag
        img.paste(Image.open(root/'display.png'),(384*i,50))
        cfg=json.loads((root/'run.json').read_text())
        d.text((384*i+15,14),f"{tag}    /    {cfg['gpuMS']/1000:.2f} s GPU",font=font)
    img.save(R/(name+'.jpg'),quality=95)
sheet('Granite',['Dry','Damp','Wet'])
sheet('Close',['MacroDry','MacroWet'])
sheet('Surface',['Original','Dry','Grazing'])
Path('Evidence/rock.json').write_text(json.dumps({p.parent.name:json.loads(p.read_text()) for p in R.glob('*/run.json') if 'moisture' in p.read_text()},indent=1))
