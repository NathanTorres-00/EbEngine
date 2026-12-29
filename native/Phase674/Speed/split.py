"""Separate the cost of specialization from the local tile path."""
from trial import *
from build import change
if __name__=='__main__':
    app=Path('build/StayCWhole.app')
    assert not app.exists()
    code=Path('Results/StayPilotA/Valley.metal').read_text()
    frag=Path(__file__).with_name('foliage.metal').read_text()
    for group in (1,2):
        frag=change(frag,'valleySurface<false,'+str(group)+'>','valleySurface<false>')
    sp.run(['cp','-cR','build/StayCTile1.app',app],check=True)
    (app/'Contents/Resources/Valley.metal').write_text(code+'\n'+frag)
    sp.run(['codesign','--force','--sign','-',app],check=True)
