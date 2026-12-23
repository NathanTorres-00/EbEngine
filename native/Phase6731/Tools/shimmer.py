"""ONLY=1 skips the control. Matched 24-frame clips. Residual after motion compensation measures shimmer, control against candidate."""
import subprocess as sp, os, json, sys, re
from pathlib import Path
root=Path(__file__).resolve().parent.parent
apps={'control':root.parent/'Phase671/build/Queue.app/Contents/MacOS/eblab','candidate':root/'build/EB Valley Lab.app/Contents/MacOS/eblab'}
counts=[8,8,10,22,10,10,12,9]
out={}
if os.environ.get('ONLY'):apps={'candidate':apps['candidate']}
for shot in map(int,sys.argv[1:]):
    row={}
    for name,exe in apps.items():
        folder=root/f'Results/clips/{name}{shot}'
        folder.mkdir(parents=True,exist_ok=True)
        env={k:v for k,v in os.environ.items() if not k.startswith('EB_')}
        env.update(EB_SCENE='12',EB_CULL='1',EB_WEATHER='0',EB_SCALE='0',EB_PATHS='1',EB_TIER='1',EB_OPT='7',EB_GRAPH='4',
                   EB_SHOT=str(shot),EB_SHIFT='0',EB_SAMPLES=str(counts[shot]),EB_CLIP='24')
        sp.run([exe,'film'],cwd=folder,env=env,check=True,stdout=sp.DEVNULL)
        # Predict every even frame from its neighbours, then score against the real frame.
        flt=('[0:v]scale=1920:-1,split[a][b];[a]select=not(mod(n\\,2)),setpts=N/12/TB,fps=12,minterpolate=fps=24:mi_mode=mci:mc_mode=aobmc:me_mode=bidir[p];'
             '[b]setpts=N/24/TB[q];[p][q]psnr=stats_file=-')
        text=sp.run(['ffmpeg','-v','error','-i',folder/'take.mp4','-filter_complex',flt,'-f','null','-'],capture_output=True,text=True).stdout
        v=[float(x) for x in re.findall(r'psnr_y:([\d.]+)',text)][1:-2:2]
        f=json.loads((folder/'take.json').read_text())['frames']
        row[name]=dict(psnr=sum(v)/len(v),worst=min(v),ms=sum(x['ms'] for x in f)/len(f))
    out[shot]=row
    print(shot,{k:{a:round(b,2) for a,b in r.items()} for k,r in row.items()},flush=True)
(root/'Results/clips/shimmer.json').write_text(json.dumps(out,indent=1))
