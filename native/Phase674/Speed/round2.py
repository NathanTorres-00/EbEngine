"""Side by side and direct links to native evidence. Run in Phase6731."""
from report import *
import re
def buildRound():
    checks={}
    original=read(R/'CurrentA/pilot.json')
    head=(out/'index.html').read_text().split('<h1>')[0]
    body=head+"""<h1>Study C · performance review</h1><p><a href="index.html">Earlier trials and baseline</a>
    <a href="../../../Phase674/Results/ReviewC.html">Five hero scenes</a></p>
    <p>Native 3840 × 2160 at 24 fps. Spatial samples per shot remain 8 / 8 / 10 / 44 / 10 / 10 / 12 / 9. Every film comparison has the original at left, the candidate at right. Videos are scaled for side-by-side review. Follow master links to inspect at full size.</p>"""
    source=read(R/reference/'Results/metrics.json')['15']
    for label in sys.argv[1:]:
        folder=R/label
        check=read(folder/'checked.json')
        assert check['frames']==1440 and not check['invalidLinear']
        assert len(check['shots'])==8 and [a['spp'] for a in check['shots']]==[a['spp'] for a in source['shots']]
        video(label,native(reference),native(label),1440)
        score=motion(label)
        checks[label]=dict(check=check,score=score,load=read(folder/'idle.json'))
        elapsed=check['seconds']
        body+=f"""<h2>{label} · {int(elapsed//60)}m {elapsed%60:05.2f}s</h2>
        <p>Cold delivery including water, all eight shots, joining and color tags. Margin to 15 minutes {900-elapsed:+.2f} s. Margin to 10 minutes {600-elapsed:+.2f} s. Verification follows delivery.</p>
        <video src="{label}.mp4" controls muted loop playsinline preload="metadata"></video>
        <a href="../../{native(reference)}">Original 4K</a><a href="../../{native(label)}">Optimized 4K</a><a href="../{label}/checked.json">Raw results</a>
        <p>All frames · SSIM {score['ssim']:.6f} · PSNR {score['psnr']:.2f} dB · lowest SSIM {score['minimum']:.6f} at frame {score['frame']}. Metrics include video compression.</p>"""
        body+=table(['Shot','Samples','Original s','Trial s','Saved s'],[[names[i],b['spp'],round(a['seconds'],2),round(b['seconds'],2),round(a['seconds']-b['seconds'],2)] for i,(a,b) in enumerate(zip(source['shots'],check['shots']))])
    body+='<h2>Lighting and foliage experiments</h2><p>Pilots use six central frames per shot with cached water. Timings include starting the renderer and encoders. Each clip shows the same-day control on the left. GPU load varies. The nine stills include profiling overhead.</p>'
    checks['CurrentA']=original
    checks['CurrentB']=read(R/'CurrentB/pilot.json')
    body+=f"<p>The second control took {checks['CurrentB']['elapsed']:.2f} s. Still tests for Whole and Bound1 overlapped older film validation and are for quality checks only.</p>"
    for name,tag,title in [('PilotP1','Packed1','Group lighting rays by count'),('PilotBound1','Bound1','Stop ray searches behind water'),('PilotWhole','Whole','Unified material shader on tile'),('PilotSelect','Select','Use tile shading in five shots')]:
        if not (R/name/'pilot.json').exists():continue
        p=read(R/name/'pilot.json')
        video(name,joinPilot('CurrentA'),joinPilot(name),48,'StayCA control')
        body+=f"""<h2>{title}</h2><p>48 frames · control {original['elapsed']:.2f} s · trial {p['elapsed']:.2f} s.</p>
        <video src="{name}.mp4" controls muted loop playsinline></video><button onclick="this.previousElementSibling.playbackRate=.25; this.previousElementSibling.play()">Quarter speed</button>"""
        checks[name]=p
        body+=table(['Shot','Control ms','Test ms'],[[names[i],round(a['mean'],1),round(b['mean'],1)] for i,(a,b) in enumerate(zip(original['shots'],p['shots']))])
        if Path('Evidence',f'SpeedBase-{tag}.json').is_file():
            d=compare(tag)
            checks[tag]=d
            body+=f"""<p>Nine stills · original {d['before']:.3f} s · trial {d['after']:.3f} s · maximum difference {d['peak']}/255.</p>
            <a href="../SpeedBase-{tag}.jpg">Five camera pairs</a><a href="{tag}.png">Native crops and 80× difference</a>"""
    body+='</html>'
    for url in re.findall(r'(?:src|href)="([^"]+)"',body):assert (out/url).is_file(),url
    (out/'round2.html').write_text(body)
    (root/'round2.json').write_text(json.dumps(checks,indent=2))
if __name__=='__main__':buildRound()
