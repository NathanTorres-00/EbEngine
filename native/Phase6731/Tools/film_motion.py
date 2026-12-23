"""Score the middle 24 frames of every shot, cut losslessly from two finished films."""
import sys,json,subprocess as sp,tempfile
from pathlib import Path
sys.path.insert(0,'../Phase6731A')
from motion import score
old,new,out=map(Path,sys.argv[1:4]);shots=[192]*6+[168,120];start=0;rows=[]
with tempfile.TemporaryDirectory() as t:
    for i,n in enumerate(shots):
        a=start+(n-24)//2;start+=n;row=dict(shot=i+1,first=a)
        for k,f in (('before',old),('after',new)):
            c=Path(t)/f'{k}{i}.mkv'
            sp.run(['ffmpeg','-v','error','-ss',f'{a/24:.6f}','-i',f,'-frames:v','24','-an','-vf','setpts=N/24/TB','-r','24','-c:v','ffv1',c],check=True)
            row[k]=round(score(c)['mean'],2);c.unlink()
        rows.append(row);print(row,flush=True)
out.write_text(json.dumps(rows,indent=1))
