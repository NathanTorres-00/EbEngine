"""Test heterogeneous extinction on native WDAS density columns and spectral integration error."""
from pathlib import Path
import json,time
import numpy as np
data=Path('Results/Cloudfull')
meta=json.loads((data/'grid.json').read_text())
field=np.memmap(data/'density.f16',mode='r',dtype='<f2',shape=tuple(meta['shape']))
# Stratify by optical depth to include nearly clear and optically thick rays.
profiles=np.array(field[:,::5,::7],dtype=np.float64).reshape(len(field),-1).T
assert np.isfinite(profiles).all() and profiles.min()>=0
sigma=profiles*4*meta['spacing']
tau=sigma.sum(1)
rays=[]
rng=np.random.default_rng(62349)
for a,b in [(0,.01),(.01,.5),(.5,1),(1,3),(3,10),(10,1e6)]:
 choices=np.flatnonzero((tau>=a)&(tau<b))
 if len(choices):rays.extend(rng.choice(choices,min(8,len(choices)),replace=False))
rays=np.asarray(rays)
dens=sigma[rays]
major=dens.max(axis=1)
expected=np.exp(-tau[rays])
start=time.monotonic()
trials=8192
idx=np.repeat(np.arange(len(rays)),trials)
pos=np.zeros(len(idx))
alive=np.ones(len(idx),bool)
steps=0
n=0
while True:
 k=np.flatnonzero(alive & (pos<dens.shape[1]) & (major[idx]>0))
 if not len(k):break
 n+=1
 pos[k]+=rng.exponential(size=len(k))/major[idx[k]]
 k=k[pos[k]<dens.shape[1]]
 steps+=len(k)
 measured=dens[idx[k],pos[k].astype(int)]
 assert (measured<=major[idx[k]]).all()
 alive[k]=rng.random(len(k))*major[idx[k]]>=measured
estimate=alive.reshape(-1,trials).mean(axis=1)
elapsed=time.monotonic()-start
error=np.abs(estimate-expected)
se=np.sqrt(expected*(1-expected)/trials)
assert np.all(error<5*se+1/trials)
report=dict(cloud=dict(model='piecewise constant, axial, reduced full grid',rays=len(rays),trialCount=trials,majorantViolations=0,maxAbs=float(error.max()),rms=float(np.sqrt((error**2).mean())),events=steps,iterations=n,seconds=elapsed))
# Use the same spectral fixture definitions without running other experiments.
from spectra import wl, cmf, spectra
report['spectra']={}
for name,curve,fit in zip(['film','water','air','leaf','dispersion'],spectra(wl),spectra(np.array([610,550,460]))):
 ref=curve@cmf
 # Monte Carlo uncertainty against integration of every wavelength in the table.
 start=time.monotonic()
 replicates=[]
 for i in range(64):
  samples=[]
  for chunk in np.array_split(np.arange(len(wl)),16):
   j=rng.choice(chunk)
   samples.append(curve[:,j,None]*cmf[j]*len(chunk))
  replicates.append(np.sum(samples,axis=0))
 rep=np.stack(replicates)
 report['spectra'][name]=dict(samples=16,repetitions=64,seconds=time.monotonic()-start,rmse=float(np.sqrt(((rep-ref)**2).mean())),meanBias=float((rep-ref).mean()),meanStd=float(np.std(rep,axis=0,ddof=1).mean()),threeBandRMSE=float(np.sqrt(((fit-ref)**2).mean())))
Path('Evidence/uncertainty.json').write_text(json.dumps(report,indent=2))
print(report['cloud'])
