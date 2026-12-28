"""Create a write-once application derived from pinned FieldC. Run in Phase6731."""
from planes import planes
from shading import shading
from trial import *
def change(s,a,b):
    if s.count(a)!=1:raise ValueError((a,s.count(a)))
    return s.replace(a,b)
def trim(m):
    # Zero weights. Do not change the sample sequence, texture footprints or BRDF.
    s=m['River']
    s=change(s,'#define EB_FEATURES 8388544','#define EB_FEATURES 8388549')
    s=change(s,'float3 col=bg.a==0?sky(dir,L):bg.rgb;', 'float3 col=bg.rgb; if(bg.a==0)col=sky(dir,L);')
    s=change(s,'float cloud=billows(p);','float cloud=d.y>.01?billows(p):0.f;')
    s=change(s,'float shade=saturate(.5+3.7*(cloud-billows(p+.15*L.xz)));','float shade=0.; if(cover>0.)shade=saturate(.5+3.7*(cloud-billows(p+.15*L.xz)));')
    m['River']=s
    s=m['Valley']
    s=change(s,'float3 col=surfaceDirect(s,L,V)*sun+', 'float3 direct=surfaceDirect(s,L,V)*sun;\n float3 col=direct+')
    s=change(s,'col+=use*surfaceDirect(s,L,V)*sun*(focused-1);','col+=use*direct*(focused-1);')
    s=change(s,'float veil=.00095','if(z>4.){\n float veil=.00095')
    s=change(s,'if(v.params.z==1)col=s.base;', '}\n if(v.params.z==1)col=s.base;')
    s=change(s,'float3 back=skyMean(air,-s.n)*mix(shelter,reach,found);','float3 back=0.; if(any(s.through!=0.))back=skyMean(air,-s.n)*mix(shelter,reach,found);')
    m['Valley']=s
def build(name,actions):
    assert name.isalnum() and name.startswith('SwiftC')
    check(.3)
    m={p.stem:p.read_text() for p in base.glob('*.metal')}
    operations={'trim':trim,'planes':planes,'shading':shading}
    for op in actions:operations[op](m)
    dest=Path('build')/(name+'.app')
    if dest.exists():raise FileExistsError(dest)
    sp.run(['cp','-cR','build/OpticsStudy.app',dest],check=True)
    for key,source in m.items():
        p=dest/'Contents/Resources'/(key+'.metal')
        if p.read_text()!=source:p.write_text(source)
    sp.run(['codesign','--force','--sign','-',dest],check=True)
if __name__=='__main__':build(sys.argv[1],sys.argv[2:])
