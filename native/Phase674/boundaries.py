"""Independent numerical targets for specular and dielectric transport. CPU only."""
from pathlib import Path
import json,math
import numpy as np
def interface(c,n1,n2):
 r=n1/n2
 t2=1-r*r*(1-c*c)
 if t2<=0:return 1.,None
 t=math.sqrt(t2)
 return .5*(((r*c-t)/(r*c+t))**2+((c-r*t)/(c+r*t))**2),t
report={}
for tag,a,b in [('waterAir',1.333,1.),('glassAir',1.5,1.),('waterGlass',1.333,1.5)]:
 errors=[]
 for i in range(900):
  x=math.cos(math.radians(i*.1))
  f,y=interface(x,a,b)
  assert 0<=f<=1
  if y is not None:
   g,z=interface(y,b,a)
   errors.append(max(abs(g-f),abs(z-x)))
  else:assert a*math.sqrt(1-x*x)>=b
 report[tag]=dict(normal=interface(1,a,b)[0],critical=math.degrees(math.asin(b/a)) if b<a else None,returnError=max(errors))
 assert max(errors)<1e-9
# Independent cosine integral for directional GGX under a unit white environment.
# Use deterministic hemisphere quadrature, equal solid-angle cells, no next-event sampling.
def energy(alpha,deg,res):
 z=(np.arange(res)+.5)[:,None]/res
 phi=(np.arange(2*res)+.5)*math.pi/res
 v=math.cos(math.radians(deg))
 x=np.sqrt(1-z*z)*np.cos(phi)
 p=z*v+x*math.sqrt(1-v*v)
 hz2=(z+v)**2/(2+2*p)
 D=alpha**2/(math.pi*(1+(alpha**2-1)*hz2)**2)
 G=lambda c:2*c/(c+np.sqrt(alpha**2+(1-alpha**2)*c*c))
 e=D*G(z)*G(v)*math.pi/(2*v)
 return [float(e.mean()),float((e*(.95+.05*(1-np.sqrt((1+p)*.5))**5)).mean())]
report['furnace']=[]
for a in (.10,.18,.38,.65,1.):
 for deg in range(0,81,10):
  cur=energy(a,deg,384)
  prior=energy(a,deg,192)
  assert 0<=cur[1]<=cur[0]<=1.001
  report['furnace'].append(dict(alpha=a,degrees=deg,unit=cur[0],copperRed=cur[1],resolutionDelta=abs(cur[0]-prior[0])))
Path('Evidence/boundaries.json').write_text(json.dumps(report,indent=2))
print(report['waterAir'],max(x['resolutionDelta'] for x in report['furnace']))
