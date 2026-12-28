"""Test Claude's source hypotheses in isolated copies of the tile app."""
from trial import *
from PIL import Image,ImageChops
import importlib.util
review=Path('../Phase674/ClaudeTileReview')
def prepare(n):
    app='StayCDecision'+str(n)
    dest=Path('build')/(app+'.app')
    if dest.exists(): raise FileExistsError(dest)
    os.environ['TILE_TEST']=str(n)
    spec=importlib.util.spec_from_file_location('decision',review/'candidate/tile.py')
    module=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    code=module.shader(Path('Results/StayPilotA/Valley.metal').read_text())
    sp.run(['cp','-cR','build/StayCTile1.app',dest],check=True)
    (dest/'Contents/Resources/Valley.metal').write_text(code)
    sp.run(['codesign','--force','--sign','-',dest],check=True)
    return app

def test(tag,app):
    path=Path('Results')/tag
    if not path.exists():run(tag,app,'7',True)
    def png(name):return Image.open(Path('Results')/name/'shot-7.png').convert('RGB')
    im=png(tag)
    result=dict(ms=read(path/'screen.json')[0]['wall'])
    for name in ('SpeedBase','SwiftCA','TileTest1'):
        delta=ImageChops.difference(im,png(name))
        hist=delta.histogram()
        result[name]=dict(peak=max(v for _,v in delta.getextrema()),squared=sum((i%256)**2*v for i,v in enumerate(hist)))
    print(tag,result,flush=True)
    return result

if __name__=='__main__':
    data={'Control':test('SunControl','StayCA'),'Repeat':test('SunRepeat','StayCTile1')}
    for n in (4,1,2,3):
        name='SunDecision'+str(n)
        app=prepare(n) if not (Path('Results')/name).exists() else 'StayCDecision'+str(n)
        data[name]=test(name,app)
    Path(__file__).with_name('sunset.json').write_text(json.dumps(data,indent=2))
