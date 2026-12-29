"""List and crop the largest differences between two registered PNGs. CPU only.
Usage: locate.py BASE.png TEST.png OUTPUT.png [count]"""
import sys
from PIL import Image,ImageChops
def outliers(a,b,count):
    d=ImageChops.difference(a,b)
    r,g,c=d.split()
    m=ImageChops.lighter(ImageChops.lighter(r,g),c)
    hist=m.histogram()
    total=0
    level=255
    while level>1:
        total+=hist[level]
        if total>=count:break
        level-=1
    w,h=m.size
    data=m.tobytes()
    points=sorted(((v,i%w,i//w) for i,v in enumerate(data) if v>=level),reverse=True)
    return hist,points[:count]
if __name__=='__main__':
    a,b=[Image.open(p).convert('RGB') for p in sys.argv[1:3]]
    assert a.size==b.size
    count=int(sys.argv[4]) if len(sys.argv)>4 else 12
    hist,points=outliers(a,b,count)
    print('pixels by peak channel difference',{i:n for i,n in enumerate(hist) if n and i})
    sheet=Image.new('RGB',(520,260*len(points)))
    for row,(v,x,y) in enumerate(points):
        print(v,(x,y),a.getpixel((x,y)),b.getpixel((x,y)))
        for k,im in enumerate((a,b)):
            crop=im.crop((x-16,y-16,x+16,y+16)).resize((256,256),Image.Resampling.NEAREST)
            sheet.paste(crop,(k*260,row*260))
    if points:sheet.save(sys.argv[3])
