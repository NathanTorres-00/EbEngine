"""Stream density through bounded slabs. Never materialize the 26 GB dense grid."""
import numpy as np,openvdb as v,json,sys,time,resource,os,shutil
from pathlib import Path
tag=sys.argv[1]
factor={'sixteenth':1,'eighth':1,'quarter':1,'half':2,'full':4}[tag]
src=Path('../../../zealChapel/wdas_cloud')/('wdas_cloud'+('' if tag=='full' else '_'+tag)+'.vdb')
t=time.monotonic()
assert shutil.disk_usage('.').free>17*2**30
grid=v.read(str(src),'density')
lo,hi=grid.evalActiveVoxelBoundingBox()
shape=(np.array(hi)-lo+factor)//factor
size=grid.transform.voxelSize()[0]
directory=Path('Results')/('Cloud'+tag)
directory.mkdir()
with (directory/'density.f16').open('xb') as out:
 for k in range(0,shape[0],4):
    count=min(4,shape[0]-k)
    a=np.zeros((count*factor,shape[1]*factor,shape[2]*factor),'f4')
    grid.copyToArray(a,ijk=(int(lo[0]+k*factor),lo[1],lo[2]))
    if factor>1:a=a.reshape(count,factor,shape[1],factor,shape[2],factor).mean(axis=(1,3,5))
    assert np.isfinite(a).all() and a.min()>=0 and a.max()<=1.00001
    a.astype('<f2').tofile(out)
meta=dict(tag=tag,shape=shape.tolist(),origin=(np.array(lo)*size+(factor-1)*size*.5).tolist(),spacing=size*factor,downsample=factor,active=grid.activeVoxelCount(),bytes=grid.memUsage(),seconds=time.monotonic()-t,rss=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss)
(directory/'grid.json').write_text(json.dumps(meta,indent=2))
print(meta,flush=True)
