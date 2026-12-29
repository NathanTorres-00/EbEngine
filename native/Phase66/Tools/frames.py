from job import results,load,save,sp,root
import statistics
prev=root.parent/'Phase65/Results'
labels=['Cloud','Canopy','Branches','Lupine','River','Fall','Flight','Sunset','Trout']
regions=[(2340,200),(1350,1180),(2340,800),(1540,695),(1240,1210),(1530,990),(1510,750),(1310,800),(2300,730)]
def stats(xs):
    return [min(xs),statistics.median(xs),max(xs)]
def summarize():
    base=load(prev/'test15/study.json')
    trial=load(results/'test15/study.json')
    cost=0
    rows=[]
    for i,n in enumerate([192]*6+[168,120]):
        if len([r for r in trial if r['shot']==i])!=6:break
        before=stats([r['ms'] for r in base if r['shot']==i])
        off,on=[stats([r['ms'] for r in trial if r['shot']==i and r['paths']==flag]) for flag in [False,True]]
        rows.append(dict(name=labels[i],before=before,off=off,on=on))
        cost+=n*on[1]/1000
        print(labels[i],*[round(x[1]) for x in (before,off,on)])
    print('Projected seconds with 100s setup and I/O allowance',round(cost+100))
    save(results/'trials.json',rows)
def pair(i,light=False):
    name=('lighting' if light else 'pair')+str(i)
    a=results/f'test15/off-{i}.png' if light else prev/f'test15/shot-{i}.png'
    b=results/f'test15/shot-{i}.png'
    if not a.exists() or not b.exists():return
    x,y=regions[i]
    for suffix,vf in [('', 'scale=640:360:flags=lanczos'),('-crop',f'crop=580:410:{x}:{y}')]:
        sp.run(['ffmpeg','-y','-v','error','-i',a,'-i',b,'-filter_complex',f'[0:v]{vf}[l];[1:v]{vf}[r];[l][r]hstack',results/(name+suffix+'.png')],check=True)
if __name__=='__main__':
    import sys
    summarize()
    for i in map(int,sys.argv[1:]):
        pair(i)
        if i<8:pair(i,True)
