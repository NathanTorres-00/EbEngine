from job import results, save
import subprocess as sp, json, re
scores=[]
coords=[(1800,960),(1680,900),(2300,760),(1650,780),(1400,1300),(1300,870),(1570,750),(1700,1030)]
for i,(x,y) in enumerate(coords):
    def frame(k):return str(results/f's{i}-{k}.png')
    row=[]
    for mode in range(3):
        p=sp.run(['ffmpeg','-threads','2','-i',frame(mode),'-i',frame(3),'-lavfi','[0:v]format=gbrp[a];[1:v]format=gbrp[b];[a][b]psnr','-f','null','-'],stderr=sp.PIPE,check=True,text=True)
        row.append(float(re.search(r'average:([.0-9]+)',p.stderr)[1]))
    scores.append(row)
    for mode in [1,2]:
        sp.run(['ffmpeg','-loglevel','error','-y','-i',frame(mode),'-vf',f'crop=620:390:{x}:{y}',results/f'crop-{i}-{mode}.png'],check=True)
save(results/'scores.json',scores)
