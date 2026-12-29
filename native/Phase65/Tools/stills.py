from job import results,sp,root
import sys
frames=[146,96,96,96,96,96,84,60,155]
regions=[(2490,176),(1900,870),(2170,730),(1660,740),(1320,1250),(1550,900),(1540,810),(1500,680),(2440,770)]
def ff(*args):
    sp.run(['ffmpeg','-v','error','-y',*args],check=True)
def capture(i):
    shot=min(i,7) if i<8 else 5
    baseline=root.parent/'Phase6/Results/master'/f'shot{shot}.mp4'
    old=results/f'before{i}.png'
    if not old.exists():ff('-ss',str(frames[i]/24),'-i',baseline,'-frames:v','1',old)
    files=[old]+[results/f'test{m}/shot-{i}.png' for m in (15,30,55)]
    x,y=regions[i]
    for j,f in enumerate(files):
        if not f.exists():continue
        ff('-i',f,'-vf',f'crop=500:350:{x}:{y}',results/f'detail{i}-{j}.png')
        ff('-i',f,'-vf','scale=760:428','-q:v','2',results/f'wide{i}-{j}.jpg')
    if all(f.exists() for f in files):
        ff(*[v for j in range(4) for v in ['-i',results/f'wide{i}-{j}.jpg']],'-filter_complex','[0][1]hstack[a];[2][3]hstack[b];[a][b]vstack,scale=1120:630',results/f'grid{i}.png')
        ff(*[v for j in range(4) for v in ['-i',results/f'detail{i}-{j}.png']],'-filter_complex','[0][1]hstack[a];[2][3]hstack[b];[a][b]vstack',results/f'crops{i}.png')
if __name__=='__main__':
    for i in ([int(x) for x in sys.argv[1:]] or range(9)): capture(i)
