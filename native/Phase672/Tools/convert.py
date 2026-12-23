"""Blender background bridge. Y-up metres in EB, Z-up metres in Blender."""
import bpy as b, numpy as np, struct, math, hashlib, time, json, sys
from pathlib import Path
from math import sin,cos,pi
root=Path.cwd()
src=root.parent.parent/'public/field'
out=root/'Results'/sys.argv[-1]
out.mkdir(exist_ok=True)
t=time.perf_counter
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def eb(v):return (v[0],v[2],-v[1])
def xyz(v):return (v[0],-v[2],v[1])
def mesh(name,verts,faces):
    m=b.data.meshes.new(name)
    m.from_pydata(verts,[],faces)
    m.update()
    ob=b.data.objects.new(name,m)
    b.context.collection.objects.link(ob)
    return ob
def material(ob,path):
    mat=b.data.materials.new(ob.name)
    mat.use_nodes=True
    tex=mat.node_tree.nodes.new('ShaderNodeTexImage')
    tex.image=b.data.images.load(str(path))
    tex.image.pack()
    mat.node_tree.links.new(tex.outputs['Color'],mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
    ob.data.materials.append(mat)
def read(name):
    path=src/(name+'.bin')
    raw=path.read_bytes()
    if name=='ash-leaves':
        mesh(name,[xyz(p) for p in np.frombuffer(raw,'<f4').reshape(-1,3)],[])
    else:
        n=struct.unpack_from('<I',raw)[0]
        a=np.frombuffer(raw,'<f4',8*n,4).reshape(n,8)
        idx=np.frombuffer(raw,'<u4',offset=4+32*n).reshape(-1,3)
        assert np.isfinite(a).all() and idx.max()<n
        ob=mesh(name,[xyz(p) for p in a],idx.tolist())
        m=ob.data
        # Preserve full precision author normals through Blender's split-normal quantization.
        normals=m.attributes.new('eb_normal','FLOAT_VECTOR','POINT')
        normals.data.foreach_set('vector',np.array([xyz(p[3:]) for p in a],dtype='f').ravel())
        # Blender's UV origin is lower-left. Keep author V so 1-(1-v) never rounds a film UV.
        original=m.attributes.new('eb_v','FLOAT','POINT')
        original.data.foreach_set('value',a[:,7].copy())
        uv=m.uv_layers.new()
        coords=a[idx.ravel(),6:].copy()
        coords[:,1]=1-coords[:,1]
        uv.data.foreach_set('uv',coords.ravel())
        m.normals_split_custom_set_from_vertices([xyz(p[3:]) for p in a])
    material(b.data.objects[name],src/(name+'-diff.jpg'))
def export(name):
    ob=b.data.objects[name]
    m=ob.data
    pos=np.array([eb(v.co) for v in m.vertices],dtype='<f4')
    dest=out/(name+'.bin')
    if name=='ash-leaves':
        dest.write_bytes(pos.tobytes())
    else:
        idx=np.array([l.vertex_index for l in m.loops],dtype='<u4')
        assert all(len(f.vertices)==3 for f in m.polygons)
        normal=np.array([eb(v.vector) for v in m.attributes['eb_normal'].data],dtype='f')
        uvs=np.array([p.uv for p in m.uv_layers.active.data],dtype='f')
        uv=np.zeros((len(pos),2),dtype='f')
        uv[idx]=uvs
        assert np.array_equal(uv[idx],uvs),'Split UV seams before export'
        author=np.array([p.value for p in m.attributes['eb_v'].data],dtype='f')
        assert np.array_equal(uv[:,1],1-author)
        uv[:,1]=author
        dest.write_bytes(struct.pack('<I',len(pos))+np.column_stack((pos,normal,uv)).tobytes()+idx.tobytes())
    assert sha(dest)==sha(src/dest.name),name
    tex=next(n.image for n in ob.data.materials[0].node_tree.nodes if n.type=='TEX_IMAGE')
    jpg=out/(name+'-diff.jpg')
    jpg.write_bytes(tex.packed_file.data)
    assert sha(jpg)==sha(src/jpg.name)
    return dict(vertices=len(pos),triangles=len(m.polygons),bytes=dest.stat().st_size,extent=np.ptp(pos,axis=0).tolist(),sha=sha(dest),diffuse=sha(jpg))
def roundtrip(label,names):
    b.ops.wm.read_factory_settings(use_empty=True)
    start=t()
    for name in names:read(name)
    loaded=t()
    file=out/(label+'.blend')
    b.ops.wm.save_as_mainfile(filepath=str(file))
    b.ops.wm.open_mainfile(filepath=str(file),load_ui=False,use_scripts=False)
    opened=t()
    parts={k:export(k) for k in names}
    return dict(parts=parts,importMS=1000*(loaded-start),saveOpenMS=1000*(opened-loaded),exportMS=1000*(t()-opened))
if __name__=='__main__':
    results={'version':b.app.version_string,'units':'m','up':'Y'}
    for label,names in [('stone',['stone-body']),('tree',['ash-body','ash-branch','ash-leaves'])]:
        results[label]=roundtrip(label,names)
    (out/'static.json').write_text(json.dumps(results,indent=2))
