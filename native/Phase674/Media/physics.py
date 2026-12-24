"""Numerical fixtures. The production renderer and the isolated physics probes stay separate."""
from pathlib import Path
import numpy as np,math,json,ast,time
rng=np.random.default_rng(721)
out={}
def save(name,x):
    rgb=np.uint8(np.clip(x,0,1)**(1/2.2)*255+.5)
    Path('Results/'+name+'.ppm').write_bytes(f'P6\n{x.shape[1]} {x.shape[0]}\n255\n'.encode()+rgb.tobytes())
# Heterogeneous delta tracking with a sinusoidal extinction coefficient.
N=250000
for amplitude in [0,.72]:
    x=np.zeros(N)
    alive=np.ones(N,bool)
    mu=.29; length=4.;majorant=mu*(1+amplitude)
    while True:
        k=np.flatnonzero(alive&(x<length))
        if not len(k):break
        x[k]+=rng.exponential(1/majorant,len(k))
        sigma=mu*(1+amplitude*np.sin(2*np.pi*x[k]/length))
        assert sigma.max()<=majorant+1.e-10
        alive[k]&=(x[k]>=length)|(rng.random(len(k))>sigma/majorant)
    expected=np.exp(-length*mu)
    se=math.sqrt(expected*(1-expected)/N)
    assert abs(alive.mean()-expected)<4*se
    out['fog'+str(amplitude)]=dict(transmittance=alive.mean(),analytic=expected,se=se)
g=.877
cos=np.linspace(-1,1,100001)
phase=(1-g*g)/(4*np.pi*(1+g*g-2*g*cos)**1.5)
out['phaseIntegral']=float(2*np.pi*np.trapezoid(phase,cos))
assert abs(out['phaseIntegral']-1)<1e-5
# Forward refracted photons. Sample the same flow grid used by River Valley.
water=np.memmap('../Phase6731/build/flow.bin',dtype='f4',mode='r',shape=(1440,256,192,4))
def basin(t,scale,flat=False):
    n=192
    a=(np.arange(n*scale)+.5)/(n*scale)*3
    X,Z=np.meshgrid(a+5.5,a+8.5)
    def at(x,z):
        u=(x+8)*8-.5;v=(z+8)*8-.5
        i=u.astype(int);j=v.astype(int);p=u-i;q=v-j
        return sum(w*water[t,j+r,i+s,0] for r,s,w in [(0,0,(1-p)*(1-q)),(1,0,(1-p)*q),(0,1,p*(1-q)),(1,1,p*q)])
    def h(x,z):return at(x,z)+.004*np.sin(2*x+1.4*z+t/8)
    H=h(X,Z)
    dx=(h(X+.01,Z)-h(X-.01,Z))*50;dz=(h(X,Z+.01)-h(X,Z-.01))*50
    if flat:dx*=0;dz*=0;H*=0
    normal=np.stack([-dx,np.ones_like(X),-dz],-1)
    normal/=np.linalg.norm(normal,axis=-1,keepdims=True)
    light=np.array([-.65,.36,.61]);light/=np.linalg.norm(light)
    ci=normal@light
    eta=1/1.333
    d=-eta*light+normal*(eta*ci-np.sqrt(1-eta**2*(1-ci**2)))[...,None]
    dist=(H+.75)/(-d[:,:,1])
    hits=np.histogram2d(((Z+d[:,:,2]*dist-8.5)%3).ravel(),((X+d[:,:,0]*dist-5.5)%3).ravel(),bins=n,range=[[0,3],[0,3]])[0]/scale**2
    assert hits.sum()==n*n
    return hits
flat=basin(1115,2,True)
coarse=basin(1115,2);fine=basin(1115,5);after=basin(1116,5)
out['photons']=dict(rms2vs5=float(np.mean((coarse-fine)**2)**.5),timeDelta=float(np.abs(fine-after).mean()),flatStd=float(flat.std()),densityStd=float(fine.std()),count=192*192*25)
save('Caustic',np.hstack([flat,coarse,fine,after])[:,:,None]*np.array([.17,.51,.54]))
# CIE 1931 2-degree data from the local Blender Foundation table, read without executing it.
source=Path('../../blenderSourceCode[Cycles&Eevee]/cycles/src/doc/precompute/thin_film_table.py').read_text()
node=next(n for n in ast.parse(source).body if isinstance(n,ast.Assign) and getattr(n.targets[0],'id','')=='CIEXYZ')
table=np.array(ast.literal_eval(node.value.args[0]))
wl=table[:,0];cmf=table[:,1:]
mat=np.array([[3.2406,-1.5372,-.4986],[-.9689,1.8758,.0415],[.0557,-.204,1.057]])
cmf=cmf@mat.T
cmf/=cmf.sum(axis=0)
amount=np.linspace(0,1,640)[:,None]
def spectra(w):
    return [(.5+.45*np.cos(4*np.pi*1.36*(100+880*amount)/w)),
    np.exp(-(.007+.28*(w/630)**7)*8*amount),
    np.exp(-.50*(500/w)**4*amount),
    .05+.46*np.exp(-((w-545)/38)**2)*amount,
    np.exp(-((amount-(1.50+.005/(w*.001)**2-1.50)*28)**2)/.005)]
bands=[]
out['spectra']={}
for name,curve,rgb in zip(['film','water','air','leaf','dispersion'],spectra(wl),spectra(np.array([610,550,460]))):
    spectral=curve@cmf
    out['spectra'][name]=dict(meanAbsolute=float(abs(spectral-rgb).mean()),peak=float(abs(spectral-rgb).max()))
    bands.extend([np.repeat(z[None],32,axis=0) for z in (rgb,spectral)])
save('Spectrum',np.vstack(bands))
# Exposed-edge coverage integrated over a one-half-frame interval.
p=np.linspace(-7,7,701);x=np.linspace(-.25,.25,8192,endpoint=False)+.25/8192
measured=(p[:,None]>=x[None]*20).mean(axis=1)
out['shutter']=dict(width=10,maxError=float(np.abs(measured-np.clip((p+5)/10,0,1)).max()))
assert out['shutter']['maxError']<.0001
Path('Evidence/physics.json').write_text(json.dumps(out,indent=2))
print(out['photons'],out['phaseIntegral'])
