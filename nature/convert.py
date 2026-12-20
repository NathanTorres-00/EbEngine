"""Pack a Y-up OpenVDB fog grid into X-fast RG8 density + directional transmission."""
import sys, time, math, json, os
from pathlib import Path
import openvdb as vdb
import numpy as np

def pack(src, dst):
    start = time.monotonic()
    grids = vdb.readAllGridMetadata(str(src))
    grid = next((g for g in grids if g.name == "density"), None)
    if grid is None or not isinstance(grid, vdb.FloatGrid):
        raise ValueError("Choose an OpenVDB with a float density grid.")
    meta = grid.metadata
    if meta.get("file_mem_bytes", 0) > 5500000000:
        raise ValueError("This grid exceeds the local memory budget.")
    grid = vdb.read(str(src), "density")
    lo, hi = grid.evalActiveVoxelBoundingBox()
    dims = np.subtract(hi,lo)+1
    if min(dims)<1 or np.prod(dims.astype(float))>9e9 or max(dims)>5000:
        raise ValueError("Unsupported active voxel bounds.")
    # Read in slabs. The Disney full-size bounding box would require 26 GB dense.
    stride = max(1,math.ceil(max(dims)/352))
    nx,ny,nz = map(int,np.ceil(dims/stride))
    density = np.zeros((nx,ny,nz), np.float32)
    block = max(1,16000000//(ny*nz*stride**3))
    for i in range(0,nx,block):
        size = min(block,nx-i)
        a = np.zeros((size*stride,ny*stride,nz*stride),np.float32)
        grid.copyToArray(a,ijk=(lo[0]+i*stride,lo[1],lo[2]))
        density[i:i+size] = a.reshape(size,stride,ny,stride,nz,stride).mean(axis=(1,3,5))
    del grid,a
    if not np.isfinite(density).all() or density.max()<=0:
        raise ValueError("No finite cloud density.")
    density /= density.max()
    # The view looks down the original X axis. The sun is above and to the left.
    # Two propagation lengths leave soft ambient light inside shaded lobes.
    rg=np.zeros((nx,ny,nz,2),np.uint8)
    rg[:,:,:,0]=np.rint(255*np.sqrt(density.clip(0,1)))
    depth=np.zeros((nx,nz),np.float32)
    for y in reversed(range(ny)):
        above=np.pad(depth,((0,1),(1,0)))
        depth=(above[:-1,:-1]*.46+above[:-1,1:]*.34+above[1:,:-1]*.12+above[1:,1:]*.08)
        depth+=density[:,y,:]*(250/nz)
        rg[:,y,:,1]=np.rint((np.exp(-depth*.16)*.63+np.exp(-depth*.021)*.37)*255)
    # No wrap at the boundary, including samples outside the occupied box.
    with open(dst,'wb') as f:
        f.write(b'EBV1')
        np.array([nz,ny,nx],dtype='<u4').tofile(f)
        rg.tofile(f)
    print(json.dumps(dict(source=Path(src).name,dimensions=dims.tolist(),packed=[nz,ny,nx],bytes=rg.nbytes,seconds=round(time.monotonic()-start,2))))
if __name__=='__main__':
    pack(*sys.argv[1:3])
