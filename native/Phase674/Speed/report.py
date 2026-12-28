"""Build the local comparison from measured files. Run from native/Phase6731."""
from trial import *
from PIL import Image, ImageChops, ImageStat,ImageDraw,ImageFont
import math,shutil
R=Path('Results')
out=R/'SpeedReview'
out.mkdir(exist_ok=True)
root=Path('../Phase674/Speed')
names=['Valley','Canopy','Forest','Lupine','River','Falls','Flight','Sunset','Trout']
reference='filmFieldC1'
def native(name):return R/name/'Results/15/River-Valley.mp4'
def video(label,source,other,frames,left="STUDY C    /    ORIGINAL"):
    target=out/(label+'.mp4')
    if not target.exists():
        header=Image.new('RGB',(1920,60),'#112a2e')
        draw=ImageDraw.Draw(header)
        for x,text in [(20,left),(980,label+'    /    SAME SAMPLES')]:
            draw.text((x,14),text,fill='#e6f4df',font=ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc',24))
        header.save(out/(label+'.png'))
        filters='[0:v]scale=960:540:flags=lanczos,setpts=PTS-STARTPTS[a];[1:v]scale=960:540:flags=lanczos,setpts=PTS-STARTPTS[b];[a][b]hstack=shortest=1,pad=1920:600:0:60[p];[p][2:v]overlay=0:0:eof_action=repeat'
        sp.run(['ffmpeg','-v','error','-nostdin','-n','-xerror','-filter_complex_threads','3','-threads','3','-i',source,'-threads','3','-i',other,'-i',out/(label+'.png'),'-filter_complex',filters,'-an','-c:v','libx264','-threads','4','-crf','14','-preset','veryfast','-pix_fmt','yuv420p','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709','-movflags','+faststart',target],check=True)
    data=json.loads(sp.check_output(['ffprobe','-v','error','-show_streams','-of','json',target]))['streams'][0]
    assert int(data['nb_frames'])==frames and data['avg_frame_rate']=='24/1'
    sp.run(['ffmpeg','-v','error','-xerror','-threads','3','-i',target,'-f','null','-'],check=True)
def compare(tag):
    report=read(Path('Evidence')/f'SpeedBase-{tag}.json')
    assert len(report)==9
    stats=[]
    board=Image.new('RGB',(1620,5*296),'#102529')
    dr=ImageDraw.Draw(board)
    font=ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc',16)
    regions={2:(1450,1200),3:(1480,440),4:(1620,1360),5:(1370,168),8:(1990,345)}
    for i in range(9):
        a,b=[R/d for d in ('SpeedBase',tag)]
        assert read(a/f'scene-{i}.json')==read(b/f'scene-{i}.json')
        left,right=[Image.open(d/f'shot-{i}.png').convert('RGB') for d in (a,b)]
        delta=ImageChops.difference(left,right)
        assert left.size==right.size==(3840,2160)
        assert max(x[1] for x in delta.getextrema())==report[i]['peak']
        stats.append(dict(**report[i],changed=8294400-ImageChops.lighter(ImageChops.lighter(delta.getchannel(0),delta.getchannel(1)),delta.getchannel(2)).histogram()[0]))
        if i in regions:
            x,y=regions[i]
            top=list(regions).index(i)*296
            for j,(title,img) in enumerate([('Study C',left),(tag,right),('Absolute difference × 80',delta.point(lambda v:min(255,v*80)))]):
                dr.text((j*540+10,top+8),names[i]+'   /   '+title,font=font,fill='#dcebd9')
                board.paste(img.crop((x,y,x+540,y+260)),(540*j,top+36))
    board.save(out/(tag+'.png'))
    return dict(before=sum(r['before'] for r in stats)/1000,after=sum(r['after'] for r in stats)/1000,peak=max(r['peak'] for r in stats),rows=stats)
def motion(label):
    # PSNR and SSIM use decoded 4K samples. The encoder adds its own differences.
    path=out/(label+'-metrics.json')
    if path.exists():return read(path)
    f='[0:v]split[a][b];[1:v]split[c][d];[a][c]psnr=stats_file=psnr-'+label+'.txt[p];[b][d]ssim=stats_file=ssim-'+label+'.txt[s]'
    sp.run(['ffmpeg','-v','error','-nostdin','-xerror','-filter_complex_threads','3','-threads','3','-i',native(reference).resolve(),'-threads','3','-i',native(label).resolve(),'-filter_complex',f,'-map','[p]','-map','[s]','-f','null','-'],cwd=out,check=True)
    def values(kind,key):
        lines=(out/f'{kind}-{label}.txt').read_text().splitlines()
        assert len(lines)==1440
        return [float(line.split(key+':')[1].split()[0]) for line in lines]
    mse=values('psnr','mse_avg')
    ssim=values('ssim','All')
    worst=ssim.index(min(ssim))
    data=dict(psnr=10*math.log10(65025/st.mean(mse)),ssim=st.mean(ssim),minimum=min(ssim),frame=worst)
    path.write_text(json.dumps(data,indent=2))
    return data
def table(head,rows):
    return '<table><tr>'+''.join('<th>'+h+'</th>' for h in head)+'</tr>'+''.join('<tr>'+''.join(f'<td>{v}</td>' for v in r)+'</tr>' for r in rows)+'</table>'
def joinPilot(name):
    path=out/(name+'-cuts.mp4')
    cuts=out/(name+'-cuts.txt')
    cuts.write_text(''.join(f"file '../{name}/shot{i}.mp4'\n" for i in range(8)))
    if not path.exists():
        sp.run(['ffmpeg','-v','error','-nostdin','-xerror','-n','-f','concat','-safe','0','-i',cuts,'-c','copy',path],check=True)
    return path

def build(labels):
    summary={}
    data=read(R/reference/'Results/metrics.json')['15']
    html="""<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>River Valley • Study C speed tests</title><style>
body{font:16px/1.6 system-ui;color:#eaf3ec;background:#0c1c20;margin:0 auto;padding:4vw;max-width:1120px}small,a,summary{color:#9bdcc8}h1{font:500 clamp(34px,5vw,64px)/1.1 Georgia;margin:16px 0}h2{margin:36px 0 12px;font-weight:550}p{color:#c2d4d4;max-width:80ch}video,img{display:block;width:100%;margin:14px 0}summary{cursor:pointer}details{margin:16px 0;overflow:auto}table{width:100%;font-size:14px;border-collapse:collapse;font-variant-numeric:tabular-nums}td,th{text-align:right;border-bottom:1px solid #334549;padding:8px}td:first-child,th:first-child{text-align:left}a{margin-right:14px}button{color:#123330;background:#a8e3cb;border:none;padding:9px;margin:0 8px 8px 0;border-radius:6px;cursor:pointer}</style>
<small>EB ENGINE &nbsp; / &nbsp; RIVER VALLEY &nbsp; / &nbsp; APPLE M1 PRO</small>
<h1>Study C at 4K</h1>
<p>60 seconds at 24 fps. All versions retain 8, 8, 10, 44, 10, 10, 12 and 9 spatial samples. The original Study C film is on the left. Each comparison is scaled to 960 × 540 per side. Open the masters for native detail.</p>"""
    html+=table(['Cold export','Elapsed','Savings','15 min margin'],[
        [f'<a href="#{label}">{label}</a>',f'{int(t//60)}m {t%60:05.2f}s',f"{100*(1-t/data['seconds']):.1f}%",f'{900-t:+.2f} s']
        for label in labels for t in [read(R/label/'checked.json')['seconds']]])
    html+='<p>These runs used the same StayCA renderer. GPU load and power varied. A4 includes extra verification and storage sharing of newly simulated water. One successful run demonstrates feasibility. Repeatability remains open.</p>'
    for label in labels:
        folder=R/label
        checkdata=read(folder/'checked.json')
        assert checkdata['frames']==1440 and checkdata['invalidLinear']==0
        assert all(a['spp']==b['spp'] for a,b in zip(data['shots'],checkdata['shots']))
        video(label,native(reference),native(label),1440)
        error=motion(label)
        delta=data['seconds']-checkdata['seconds']
        html+=f"""<h2>{label} · {checkdata['seconds']:.2f} seconds</h2>
<p>{delta:.2f} seconds saved against 1,206.73 seconds. Margin against 15 minutes is {checkdata['margin']:+.2f} seconds. This is a fresh export including preparation, water simulation, rendering, encoding, joining and color tagging. Validation follows delivery.</p>
<video id="{label}" src="{label}.mp4" controls loop muted playsinline preload="metadata"></video>
<button onclick="playAt('{label}',1)">Play 1×</button><button onclick="playAt('{label}',.25)">Quarter speed</button><button onclick="jump('{label}',{error['frame']})">Lowest SSIM frame</button>
<p><a href="../../{native(reference)}">Original 4K</a><a href="../../{native(label)}">Candidate 4K</a><a href="../../{folder}/checked.json">Raw verification</a></p>
<p>All 1,440 decoded frames averaged {error['ssim']:.6f} SSIM, with the lowest score {error['minimum']:.6f} at frame {error['frame']} (zero based). Aggregate PSNR was {error['psnr']:.2f} dB. These figures include H.264 encoding differences. They measure similarity, without judging perceived quality.</p>"""
        html+=table(['Shot','Samples','Original s','Candidate s','Saved s'],[[names[i],b['spp'],f"{a['seconds']:.2f}",f"{b['seconds']:.2f}",f"{a['seconds']-b['seconds']:.2f}"] for i,(a,b) in enumerate(zip(data['shots'],checkdata['shots']))])
        summary[label]=dict(measured=checkdata,decoded=error,initialLoad=read(folder/'idle.json'))
    html+='''<h2>Shader milestones</h2><p>Individual pass timing forces extra synchronization. Each series covers nine native stills. Background load varied between runs. Use the times to compare experiments, not to predict the film.</p>'''
    tests=[('SwiftCA','Skip zero contributions','Cloud, gravel, sky, backlighting and haze work is skipped where its contribution is zero. Direct illumination is shared with the underwater light calculation.'),('SwiftCB','Tighter camera bounds','Added a sphere test along each camera plane. It lost time compared with A and was set aside.'),('SwiftCC','Specialize for beauty frames','C also skips fully shadowed direct light, inactive foam and submerged background shading. It excludes material debug views. Its short motion pilot took longer than A.')]
    if Path('Evidence/SpeedBase-TileTest1.json').exists():
        tests.append(('TileTest1','Shade visible foliage on tile','Store position and normal data on the GPU tile, then shade the frontmost foliage. Terrain keeps its triangle derivatives.'))
    for tag,title,notes in tests:
        d=compare(tag)
        summary[tag]=d
        html+=f"""<h2>{title}</h2><p>{notes} Total instrumented time changed from {d['before']:.3f} to {d['after']:.3f} seconds. Peak absolute difference was {d['peak']} levels out of 255 across all nine PNG pairs.</p>
<details><summary>Native crops and amplified differences</summary><img loading="lazy" src="{tag}.png" alt="Five native crops against Study C and absolute error"></details>
<details><summary>All nine cameras and raw stills</summary>"""
        html+=table(['Camera','Original ms','Test ms','Peak Δ','PSNR dB','Changed pixels'],[[f"""<a href="../SpeedBase/shot-{i}.png">{names[i]}</a><a href="../{tag}/shot-{i}.png">Test ↗</a>""",x['before'],x['after'],x['peak'],x['psnr'],x['changed']] for i,x in enumerate(d['rows'])])
        html+=f'</details><a href="../SpeedBase-{tag}.jpg">Five views side by side ↗</a>'
    html+='<h2>Persistent rendering across cuts</h2><p>The two pilots kept geometry and acceleration structures in memory and prepared the next animation while the GPU finished the current frame. Each shot started with a fresh lighting history. Each pilot sampled six central frames per shot. The projections extend the last five frames to each shot’s length and include an estimated nine seconds of setup and assembly.</p>'
    tags=['StayPilotA','StayPilotC']
    for tag in ['ControlPilot1','TilePilot1']:
        if (R/tag/'pilot.json').is_file():tags.append(tag)
    pilots=[read(R/name/'pilot.json') for name in tags]
    summary['pilots']=pilots
    html+=table(['Pilot','48 frames · s','Projected film · s','Prior GPU load'],[[name,f"{p['elapsed']:.2f}",f"{p['projected']:.1f}",f"{st.mean(p['idle']['gpu']):.0f}%"]for name,p in zip(tags,pilots)])
    for a,b in [('StayPilotA','StayPilotC'),('ControlPilot1','TilePilot1')]:
        if a in tags and b in tags:
            video(b,joinPilot(a),joinPilot(b),48,a)
            html+=f'<h2>{a} and {b}</h2><video id="{b}" src="{b}.mp4" controls muted playsinline loop preload="metadata"></video><button onclick="playAt(\'{b}\',.25)">Play at quarter speed</button>'
    if (root/'sunset.json').exists():
        sun=read(root/'sunset.json')
        summary['sunset']=sun
        html+='<h2>Sunset investigation</h2><p>Original on the left, experimental tile rendering on the right. One pixel at (613, 1475) changed by 22 levels in the blue channel. The feature remains excluded from the full exports. Click the crops for full 4K views.</p>'
        titles=['StayCA','Tile repeat','Direct shading on tile','Facing sign','Surface noise','Sign and noise']
        tags=['SunControl','SunRepeat','SunDecision4','SunDecision1','SunDecision2','SunDecision3']
        rows=[]
        for name,tag,d in zip(titles,tags,sun.values()):
            rows.append([name,round(d['ms'],2),d['SpeedBase']['peak'],d['SpeedBase']['squared']])
            html+=f'<details><summary>{name}</summary><div style="display:flex">'
            for folder in ['SpeedBase',tag]:
                img=Image.open(R/folder/'shot-7.png')
                img.crop((581,1443,645,1507)).resize((512,512),Image.Resampling.NEAREST).save(out/(folder+'-crop.png'))
                html+=f'<a style="width:50%" href="../{folder}/shot-7.png"><img loading="lazy" alt="{folder}" src="{folder}-crop.png"></a>'
            html+='</div></details>'
        html+=table(['Variant','Sunset ms','Peak Δ','RGB squared error'],rows)
    html+='''<p>Release E stays in production. No hardware settings were changed. <a href="../../../Phase674/Results/ReviewC.html">Earlier Study C review</a></p>
<script>function playAt(id,speed){const v=document.getElementById(id);v.playbackRate=speed;v.play()}function jump(id,frame){const v=document.getElementById(id);v.pause();v.currentTime=(frame+.1)/24}</script></html>'''
    (root/'measurements.json').write_text(json.dumps(summary,indent=2))
    (out/'index.html').write_text(html)
if __name__=='__main__':build(sys.argv[1:])
