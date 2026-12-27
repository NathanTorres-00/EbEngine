"""Independent display of linear denoising errors and historical movies."""
import json, statistics as stats, struct
from pathlib import Path
from PIL import Image

R=Path('Results')
B=Path('../Phase6731/Results')
def read(p):return json.loads(p.read_text())
def display(path,rgba):
    # Same Reinhard response on all linear pixels. No per-image exposure or retouching.
    fmt='<4f' if rgba else '<3f'
    pixels=bytearray()
    for rgb in struct.iter_unpack(fmt,path.read_bytes()):
        for x in rgb[:3]:
            y=max(0,x)
            pixels.append(round(255*(y/(1+y))**(1/2.2)))
    assert len(pixels)==320*180*3
    return Image.frombytes('RGB',(320,180),bytes(pixels))
def denoising(board):
    tables=[]
    for backend in ('cpu','metal'):
        data=read(Path(f'Evidence/oidn-{backend}.json'))
        for n in (4,16,64):
            rows=[d for d in data['cases'] if d['spp']==n]
            assert len(rows)==10
            def rms(k):return stats.mean(r[k]['rms'] for r in rows)
            tables.append(f"""<tr><th>{backend.upper()}</th><td>{n}</td><td>{rms('raw'):.4f}</td><td>{rms('filtered'):.4f}</td><td>{stats.mean(x['filtered']['edgeRatio'] for x in rows):.2f}×</td><td>{stats.median(x['filterMS'] for x in rows):.2f}</td></tr>""")
    panels=[]
    for i,subject in zip([2,3,4,5,8],['Forest','Lupine','Rock','Falls','Trout']):
        panels.extend([(subject+'    /    16 spp',display(B/f'LinearS{i}N0/path-320-16.f32',True)),
            ('OIDN    /    Metal',display(R/f'OIDN-metal/{i}-0-16.f32',False)),
            ('Independent    /    512 spp',display(B/f'LinearS{i}N7617/path-320-512.f32',True))])
    board('Noise.png',panels,3,320,180)
    return f"""<h2>What the denoiser removes</h2>
<p>Five linear 320 × 180 views, each tested with two seeds against the other seed at 512 samples. The 512-sample references still contain noise. OIDN uses RGB alone. Edge contrast compares the strongest tenth of horizontal pixel changes to the same locations in the reference. A value below 1 suggests lost contrast. Noise can also inflate that value.</p>
<img src="Noise.png" alt="Raw, denoised and independent references for five views">
<table><tr><th>OIDN</th><th>spp</th><th>Raw RMS</th><th>Filtered RMS</th><th>Edges</th><th>Filter ms</th></tr>{''.join(tables)}</table>
<p>Median of five warm runs per view and seed including buffer transfers. Device and model setup, tracing and file access are excluded. Every column uses the same display curve. Inspect the petals, leaf boundaries and fish markings before accepting any reduction in RMS.</p>"""
def history():
    records=read(Path('Evidence/history.json'))
    rows=[]
    for index,description in [(0,'A · 6.6 original'),(1,'B · 6.7.3 materials'),(4,'6.7.0 speed control'),(2,'D · Stabilized Release E'),(3,'G · Experimental Study C')]:
        r=records[index]
        rows.append(f"""<tr><th><a href="../{r['source']}">{description} ↗</a></th><td>{r['seconds']:.2f} s</td></tr>""")
    return f"""<section><small>04 &nbsp; THE FILMS</small><h2>From 6.6 to the new study</h2>
<video src="Evolution.mp4" preload="none" muted playsinline controls loop></video>
<p>Compare the same timeline in four full exports. Original and physical materials above, stabilized production and the new experiment below. Camera and sampling differences remain visible. The 6.7.0 control predates the physical repairs. The separate optimized foundation requested for film C remains open.</p>
<table><tr><th>Original 4K files</th><th>Single delivery</th></tr>{''.join(rows)}</table>
<h2>Five subjects in 15 seconds</h2>
<video src="RiverStudy.mp4" preload="none" muted playsinline controls loop></video>
<p>Film F • Cinematic edit of Study C at 1080p24. The dive connects waterfall and trout in a single shot. No additional color correction or motion interpolation.</p>
<h2>How the light converges</h2>
<video src="PathStudy.mp4" preload="none" muted playsinline controls loop></video>
<p>Film E • Each path-traced still holds for one second. The labels show cumulative GPU cost per checkpoint. This sequence uses simplified materials and fixed cameras. It illustrates noise at three sample counts.</p></section>"""

def paired():
    data=read(Path('Evidence/paired.json'))
    names=['Valley','Canopy','Forest','Lupine','River','Falls','Flight','Sunset','Trout']
    html=[]
    for d in data['summary']:
        a,b=d['E'],d['C']
        html.append(f"""<tr><th>{names[d['point']]}</th><td>{a:.1f}</td><td>{b:.1f}</td><td>{100*(b/a-1):+.1f}%</td><td>{d['difference']['meanRGB']:.2f}</td></tr>""")
    return '<details><summary>Same-session 4K stills in E, C, C, E order</summary><p>Two independent launches per build. Each view uses one native frame with the same sample count and simulated water. Times are means in milliseconds inside the renderer. They exclude launch, image saving and video encoding. The final column is the average absolute difference per 8-bit channel. It measures the size of the change, without rating realism.</p><table><tr><th>View</th><th>E</th><th>C</th><th>Δ</th><th>RGB Δ</th></tr>'+''.join(html)+'</table></details>'

def layers():
    tests=read(Path('Evidence/SlabValidation.json'))
    lines=[]
    for name,rows in tests['subjects'].items():
        for k,d in rows.items():
            lines.append(f"""<tr><th>{name} · {k}</th><td>{d['estimate']:.5f}</td><td>{d['standardError']:.6f}</td><td>{d['medianMS']:.2f}</td><td>{d['projectedStd10ms']:.6f}</td></tr>""")
    failures=sum(len(r['mismatches']) for r in tests['slabs'].values())
    return f"""<details><summary>Dielectric boundaries and light sampling</summary>
<p>Nine sets of 4,096 rays test glass, water, refraction from inside water, reflections, equal indices and invalid transitions. There were {failures} state disagreements. The transmitted branch includes extinction and radiance scaling. The nested stack is an isolated Metal test. The production film uses a simpler model.</p>
<p>A white receiver under a circular window, sky or solar disk has analytic mean 1. Each strategy ran 16 batches of 32,768 groups. Each group takes 128 draws per strategy, twice that number for paired importance sampling. The last column estimates uncertainty for 10 ms using measured variance and median execution time. It is a projection. These tests have no scene occlusion.</p>
<table><tr><th>Emitter · strategy</th><th>Mean</th><th>Std error</th><th>GPU ms</th><th>10 ms σ</th></tr>{''.join(lines)}</table></details>"""
