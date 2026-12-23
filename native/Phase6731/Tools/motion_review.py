from pathlib import Path
import sys,json,subprocess,statistics
sys.path.insert(0,'../Phase6731A')
from motion import score
def measure(tag):
    path=Path('Results')/tag
    info=json.loads((path/'take.json').read_text())
    frames=info['frames']
    return dict(tag=tag,spp=info['spp'],indices=[f['index'] for f in frames],gpu=statistics.mean(f['gpu'] for f in frames[1:]),wall=sum(f['ms'] for f in frames)/1000,setup=info['ready'],close=info['close'],motion=score(path/'take.mp4'))
for pair in sys.argv[1:]:
    a,b=pair.split('-')
    rows=[measure(n) for n in [a,b]]
    assert rows[0]['indices']==rows[1]['indices']
    subprocess.run(['ffmpeg','-v','error','-n','-i',f'Results/{a}/take.mp4','-i',f'Results/{b}/take.mp4','-filter_complex','[0]scale=960:540[a];[1]scale=960:540[b];[a][b]hstack','-c:v','libx264','-crf','14','-pix_fmt','yuv420p',f'Results/{pair}.mp4'],check=True)
    Path(f'Evidence/{pair}.json').write_text(json.dumps(rows,indent=2))
    for r in rows:print(r['tag'],r['wall'],r['gpu'],r['motion']['mean'],flush=True)
