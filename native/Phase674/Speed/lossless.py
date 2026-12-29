#!/usr/bin/env python3
"""Capture the actual BGRA pipe in a private test-only PATH, before H.264.
Render from the cut, with every history frame. This is not a speed trial."""
from trial import *
from PIL import Image,ImageChops,ImageDraw
import tempfile,shutil,math

def sink():
    assert sys.argv[-1]=='take.mp4' and 'bgra' in sys.argv
    size=3840*2160*4
    for j in range(108):
        raw=sys.stdin.buffer.read(size)
        assert len(raw)==size
        if j>=84: Path(f'{384+j}.bgra').write_bytes(raw)
    assert not sys.stdin.buffer.read(1)

def experiment():
    check(1.75)
    root=Path('Results/SpeedReview').resolve()
    result={}
    with tempfile.TemporaryDirectory(dir=Path('Results').resolve()) as tmp:
        tmp=Path(tmp)
        sinkfile=tmp/'ffmpeg'
        sinkfile.symlink_to(Path(__file__).resolve())
        for app in ['OpticsStudy','StayCA','StayCSelect']:
            folder=tmp/app
            folder.mkdir()
            bundle=Path('build',app+'.app','Contents').resolve()
            exe=bundle/'MacOS/eblab'
            cfg=read(Path('Results')/dict(OpticsStudy='FieldC',StayCA='CurrentA',StayCSelect='PilotSelect')[app]/'spec.json')
            for k,h in cfg['hashes'].items():
                assert digest(bundle/('MacOS' if k=='eblab' else 'Resources')/k)==h
            env={k:v for k,v in os.environ.items() if not k.startswith('EB_')}
            env.update(cfg['env'],EB_CLIP='108',EB_SHOT='2',EB_START='0',EB_SAMPLES='10',EB_FLOW=str(Path('build/flow.bin').resolve()))
            env['PATH']=str(tmp)+os.pathsep+env['PATH']
            with (folder/'log').open('w') as log:
                sp.run([exe,'film' if app=='OpticsStudy' else 'sequence'],cwd=folder,env=env,input=b'2\n',stdout=log,stderr=sp.STDOUT,check=True)
            rows=read(folder/'take.json')['frames']
            assert [x['index'] for x in rows]==list(range(384,492))
            result[app]=[]
            for i in range(468,492):
                path=folder/f'{i}.bgra'
                row=dict(index=i,sha=digest(path))
                if app!='OpticsStudy':
                    a,b=[Image.frombytes('RGB',(3840,2160),p.read_bytes(),'raw','BGRX') for p in [tmp/'OpticsStudy'/path.name,path]]
                    delta=ImageChops.difference(a,b)
                    mse=sum((k%256)**2*n for k,n in enumerate(delta.histogram()))/(3840*2160*3)
                    row.update(peak=max(v for _,v in delta.getextrema()),mse=mse,psnr=10*math.log10(65025/mse) if mse else None)
                    if i==479:
                        sheet=Image.new('RGB',(1800,700),'#112a2e')
                        for x,image,title in [(0,a,'Study C'),(600,b,app),(1200,delta.point(lambda x:min(255,x*16)),'Difference x16')]:
                            sheet.paste(image.crop((2800,80,3400,740)),(x,40))
                            ImageDraw.Draw(sheet).text((x+15,12),title,fill='white')
                        sheet.save(root/f'raw-{app}.png')
                    path.unlink() # disposable output inside this temporary test
                result[app].append(row)
            print(app,len(rows),max(r.get('peak',0) for r in result[app]),flush=True)
    Path(__file__).with_name('lossless.json').write_text(json.dumps(result,indent=2))
if __name__=='__main__':
    if Path(sys.argv[0]).name=='ffmpeg':sink()
    else:experiment()
