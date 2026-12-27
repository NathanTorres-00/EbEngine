"""Read back actual traced counts and paired bias, keeping all five worst tiles."""
from pathlib import Path
import json, math, statistics as stats, struct
from PIL import Image,ImageDraw,ImageFont
R=Path('Results')
E=Path('Evidence')
def pixels(p):
    data=list(struct.iter_unpack('<16f',p.read_bytes()))
    assert len(data)==96*96
    assert all(v[7]==0 and all(map(math.isfinite,v)) for v in data)
    return data
def bitmap(values):
    img=Image.new('RGB',(96,96))
    img.putdata(values)
    return img
def tone(data):
    return bitmap([tuple(round(255*(max(0,x)/(1+max(0,x)))**(1/2.2)) for x in v[:3]) for v in data])
def tile(i):return i%96//8+12*(i//768)
def measure(actual,ref):
    delta=[[a-b for a,b in zip(x[:3],y[:3])] for x,y in zip(actual,ref)]
    byTile=[0.]*144
    for i,channels in enumerate(delta):
        byTile[tile(i)]+=sum(v*v for v in channels)/192
    return dict(tiles=[math.sqrt(v) for v in byTile],bias=sum(map(sum,delta))/(3*96*96),rms=math.sqrt(sum(byTile)/144))
rows=[]
board=Image.new('RGB',(960,5*226),'#11282b')
draw=ImageDraw.Draw(board)
font=ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc',15)
for j,case in enumerate(json.loads((E/'packed.json').read_text())):
    seed=case['seed']
    folder=R/'PackedA'/str(seed)
    count=case['closestFixed']['spp']
    ref=pixels(R/('Cornell' if seed==482 else 'Second')/'frame-4096.bin')
    fixed=pixels(folder/f'fixed-{count}.bin')
    adaptive=pixels(folder/'adaptive.bin')
    grid=[set() for _ in range(144)]
    for i,v in enumerate(adaptive):grid[tile(i)].add(int(v[3]))
    assert all(len(values)==1 for values in grid)
    sizes=[next(iter(x)) for x in grid]
    assert [sizes.count(k) for k in (8,16,32)]==[54,63,27]
    a,b=measure(fixed,ref),measure(adaptive,ref)
    assert abs(a['rms']-case['closestFixed']['rms'])<1e-8 and abs(b['rms']-case['adaptive']['rms'])<1e-8
    k=max(range(144),key=lambda i:b['tiles'][i]-a['tiles'][i])
    x,y=k%12*8,k//12*8
    rows.append(dict(seed=seed,counts=sizes,meanCount=stats.mean(sizes),fixed=a,adaptive=b,largestRegression=[x,y],
                     worseTiles=sum(u>v for u,v in zip(b['tiles'],a['tiles']))))
    heat=bitmap([{8:(32,87,110),16:(95,174,145),32:(255,208,104)}[v[3]] for v in adaptive])
    crop=(x,y,x+8,y+8)
    panels=[(f'Seed {seed}  /  {count} spp',tone(fixed)),('Adaptive  /  16 avg',tone(adaptive)),('8   •   16   •   32',heat),('Worst change  /  fixed',tone(fixed).crop(crop)),('Same tile  /  adaptive',tone(adaptive).crop(crop))]
    for col,(name,img) in enumerate(panels):
        draw.text((col*192+6,j*226+9),name,font=font,fill='#ddebd4')
        board.paste(img.resize((192,192),Image.Resampling.NEAREST),(col*192,j*226+34))
        if col==2:draw.rectangle((384+2*x,226*j+34+2*y,399+2*x,226*j+49+2*y),outline='white')
delta=[r['adaptive']['bias']-r['fixed']['bias'] for r in rows]
summary=dict(pairedBias=stats.mean(delta),standardError=stats.stdev(delta)/math.sqrt(len(rows)),rows=rows)
board.save(R/'Allocation.png')
(E/'allocation.json').write_text(json.dumps(summary,indent=2))
print(summary['pairedBias'],summary['standardError'],[r['worseTiles'] for r in rows])
