"""Cap traversal only where a nearer analytic boundary or rejection wins."""
from build import change
from trial import *
def bounded(s):
    s=change(s,'Contact shoot(float3 o,float3 d,primitive_acceleration_structure accel,device const Vertex *mesh){',
        'Contact shoot(float3 o,float3 d,primitive_acceleration_structure accel,device const Vertex *mesh,float limit=120.f){')
    s=change(s,'ray(o,d,.001f,120.f)','ray(o,d,.001f,limit)')
    s=change(s,'  Contact hit=shoot(o,d,accel,mesh);\n  float glassT=', '  float glassT=')
    s=change(s,'  float len=min(hit.d,min(glassT,surface));','''  // Pad ties and very near interfaces, keeping tmax above tmin.
  Contact hit=shoot(o,d,accel,mesh,min(120.f,min(glassT,surface)+.01f));
  float len=min(hit.d,min(glassT,surface));''')
    s=change(s,' Contact hit=shoot(eye,d,accel,mesh);',''' float limit=46.01f;
 if(eye.y>.04 && d.y<-.001 && -eye.y/d.y<24.f)limit=-eye.y/d.y+.01f;
 Contact hit=shoot(eye,d,accel,mesh,limit);''')
    return s
if __name__=='__main__':
    app=Path('build/StayCBound1.app')
    assert not app.exists()
    s=bounded(Path('Results/StayPilotA/Transport.metal').read_text())
    sp.run(['cp','-cR','build/StayCA.app',app],check=True)
    (app/'Contents/Resources/Transport.metal').write_text(s)
    sp.run(['codesign','--force','--sign','-',app],check=True)
