"""Motion stability of a clip: predict every other frame from its neighbours, score it against the real one.

Frames are matched by index and timestamp, never by position in FFmpeg's log. Passed-through source
frames score infinity and are counted separately. The last predictions have no right-hand neighbour
in the interpolator's window, so they are listed as excluded instead of being scored.
"""
import json, math, re, subprocess as sp, sys
from pathlib import Path

RATE = 24

def run(*a):
    p = sp.run(a, capture_output=True, text=True)
    if p.returncode: raise RuntimeError(p.stderr.strip() or 'command failed')
    return p.stdout

def inspect(clip, frames):
    """Refuse clips whose frames are missing, repeated or displaced in time."""
    rows = [l.split(',') for l in run('ffmpeg', '-v', 'error', '-i', str(clip), '-map', '0:v', '-fps_mode', 'passthrough',
            '-enc_time_base', '1/24000', '-f', 'framemd5', '-').splitlines() if l and l[0] != '#']
    times, hashes = [int(r[2]) / 24000 for r in rows], [r[5].strip() for r in rows]
    if len(rows) != frames: raise ValueError(f'{len(rows)} frames, expected {frames}')
    for i, t in enumerate(times):
        if abs(t - times[0] - i / RATE) > 1e-3: raise ValueError(f'frame {i} is at {t:.4f}s, expected {times[0] + i / RATE:.4f}s')
    for i in range(1, frames):
        if hashes[i] == hashes[i - 1]: raise ValueError(f'frame {i} repeats frame {i - 1}')

def targets(frames):
    """Odd frames with two whole source frames after them. 24 frames give 1, 3 ... 19."""
    return list(range(1, frames - 3, 2))

def score(clip, frames=24, width=1920):
    inspect(clip, frames)
    graph = (f'[0:v]setpts=PTS-STARTPTS,scale={width}:-2,split[a][b];[a]select=not(mod(n\\,2)),setpts=N/12/TB,fps=12,'
             'minterpolate=fps=24:mi_mode=mci:mc_mode=aobmc:me_mode=bidir[p];[b]setpts=N/24/TB[q];[p][q]psnr=stats_file=-')
    text = run('ffmpeg', '-v', 'error', '-i', str(clip), '-filter_complex', graph, '-f', 'null', '-')
    found = {int(n) - 1: float(v) for n, v in re.findall(r'^n:(\d+) .*?psnr_y:(\S+)', text, re.M)}
    want = targets(frames)
    missing = [i for i in want if i not in found]
    if missing: raise ValueError(f'no score for frames {missing}')
    through = [i for i in range(0, frames - 3, 2) if not math.isinf(found.get(i, 0))]
    if through: raise ValueError(f'source frames {through} did not pass through, so indices are misaligned')
    kept = {i: found[i] for i in want}
    finite = [v for v in kept.values() if not math.isinf(v)]
    worst = min(kept, key=kept.get)
    return dict(mean=sum(finite) / len(finite) if finite else None, worst=dict(frame=worst, db=kept[worst]),
                scored=len(finite), exact=len(kept) - len(finite), frames=kept,
                excluded=[i for i in range(1, frames, 2) if i not in kept])

if __name__ == '__main__':
    clips = Path(sys.argv[1]); out = {}
    print('shot  6.7.2 mean (worst)     6.7.3 mean (worst)     change')
    for shot in range(8):
        row = {k: score(clips / f'{k}{shot}/take.mp4') for k in ('control', 'candidate')}
        out[shot + 1] = row
        a, b = row['control'], row['candidate']
        print(f"{shot + 1}     " + '     '.join(f"{r['mean']:.2f} ({r['worst']['db']:.2f} @{r['worst']['frame']:>2})" for r in (a, b)) + f"     {b['mean'] - a['mean']:+.2f}")
    Path(sys.argv[2]).write_text(json.dumps(out, indent=1))
