from pathlib import Path
import sys
sys.path.insert(0,'../Phase671/Tools')
from motion import analyze,preview,results,save,load
out=[]
for i in range(1,4):
    old=results.parent.parent/'Phase671/Results'/f'graph{i}/Results/15'
    new=results/f'film{i}/Results/15'
    assert load(old/'run.json')['sources']['eblab']==load(new/'run.json')['sources']['eblab']
    a,b=[folder/'River-Valley.mp4' for folder in [old,new]]
    report=analyze(i,a,b)
    out.append(report)
    save(results/'motion.json',out)
    print('AGENT_LOOP_WAKE_motion',i,report['mean'],flush=True)
    if i==1:preview(a,b)
