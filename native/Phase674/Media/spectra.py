from pathlib import Path
import ast
import numpy as np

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
