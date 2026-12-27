"""Same-session render comparison using the two frozen film apps in E-C-C-E order."""
import os, subprocess as sp, json, time, hashlib, statistics as stats
from pathlib import Path
from PIL import Image,ImageChops,ImageStat
root=Path('../Phase6731/Results').resolve()
def load(path):return json.loads(path.read_text())
def sha(path):
    h=hashlib.sha256()
    with path.open('rb') as f:
        for block in iter(lambda:f.read(4194304),b''):h.update(block)
    return h.hexdigest()
def status():return sp.check_output(['pmset','-g','batt'],text=True)
assert __debug__
dest=Path('Results/Paired')
sp.run(['python3','../Phase6731/Tools/guard.py','1'],check=True)
dest.mkdir()
runs=[]
folders={'E':root/'filmE3','C':root/'filmFieldC1'}
flow=folders['C']/'Results/simulation15/flow.bin'
flowSHA=sha(flow)
for base in folders.values():
    assert load(base/'Results/15/run.json')['flow']['sha']==flowSHA
    spec=load(base/'settings.json')
    app=base/'build/EB Valley Lab.app/Contents'
    for name,h in spec['hashes'].items():
        assert sha(app/('MacOS' if name=='eblab' else 'Resources')/name)==h
for index,letter in enumerate('ECCE'):
    sp.run(['python3','../Phase6731/Tools/guard.py','.4'],check=True)
    base=folders[letter]
    spec=load(base/'settings.json')
    binary=base/'build/EB Valley Lab.app/Contents/MacOS/eblab'
    folder=dest/f'{index}{letter}'
    folder.mkdir()
    env={k:v for k,v in os.environ.items() if not k.startswith('EB_')}
    env.update(spec['env'])
    env.update(EB_FLOW=str(flow),EB_REPS='1',EB_POINTS='0,1,2,3,4,5,6,7,8')
    start=status()
    t=time.monotonic()
    with (folder/'render.log').open('x') as f:
        sp.run([binary,'study6'],env=env,cwd=folder,stdout=f,stderr=sp.STDOUT,check=True)
    rows=sorted(load(folder/'screen.json'),key=lambda d:d['point'])
    assert [d['point'] for d in rows]==list(range(9))
    assert [d['spp'] for d in rows]==[8,8,10,44,10,10,12,9,10]
    runs.append(dict(tag=letter,seconds=time.monotonic()-t,before=start,after=status(),rows=rows))
    print(index,letter,runs[-1]['seconds'],flush=True)
summary=[]
for i in range(9):
    scenes=[load(d/f'scene-{i}.json') for d in sorted(dest.iterdir())]
    for field in ('tick','time','camera','apertureRadius','focus','flowByteOffset'):
        assert all(d[field]==scenes[0][field] for d in scenes),field
    def image(tag):return Image.open(dest/tag/f'shot-{i}.png').convert('RGB')
    def diff(left,right):
        a=ImageChops.difference(image(left),image(right))
        return dict(meanRGB=sum(ImageStat.Stat(a).mean)/3,peak=max(x[1] for x in a.getextrema()))
    def average(letter):return stats.mean(r['rows'][i]['wall'] for r in runs if r['tag']==letter)
    summary.append(dict(point=i,E=average('E'),C=average('C'),repeatE=diff('0E','3E'),repeatC=diff('1C','2C'),difference=diff('0E','1C')))
with Path('Evidence/paired.json').open('x') as f:json.dump(dict(flow=flowSHA,runs=runs,summary=summary),f,indent=2)
print('Nine views',sum(d['E'] for d in summary),sum(d['C'] for d in summary))
