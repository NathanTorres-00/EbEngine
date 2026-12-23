"""Offline single-material textured static GLB to the EB indexed mesh ABI."""
import bpy as b,numpy as np,sys,struct,time,json
from pathlib import Path
from mathutils import Matrix
root=Path.cwd()
folder=root/'Results/glb'
folder.mkdir(exist_ok=True)
test=sys.argv[-1] in ("--","test")
if test:
    b.ops.wm.open_mainfile(filepath=str(root/'Results/pack/stone.blend'),load_ui=False,use_scripts=False)
    # Mesh simplification left five coincident index triples with opposite winding.
    # Give repeated faces independent corners so Blender validation keeps both sides.
    ob=b.data.objects['stone-body']
    old=ob.data
    verts=[tuple(v.co) for v in old.vertices]
    normals=[tuple(p.vector) for p in old.attributes['eb_normal'].data]
    seen=set()
    faces=[]
    for face in old.polygons:
        ids=tuple(face.vertices)
        key=tuple(sorted(ids))
        if key in seen:
            base=len(verts)
            verts.extend(verts[i] for i in ids)
            normals.extend(normals[i] for i in ids)
            ids=(base,base+1,base+2)
        seen.add(key)
        faces.append(ids)
    fresh=b.data.meshes.new('independent corners')
    fresh.from_pydata(verts,[],faces)
    fresh.materials.append(old.materials[0])
    uv=fresh.uv_layers.new()
    for i,p in enumerate(old.uv_layers.active.data):uv.data[i].uv=p.uv
    fresh.normals_split_custom_set_from_vertices(normals)
    ob.data=fresh
    path=folder/'stone.glb'
    b.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_normals=True,export_texcoords=True,export_yup=True)
else:
    path=Path(sys.argv[-1]).resolve()
    if path.suffix.lower()!='.glb':raise ValueError('Expected GLB')
    if not (path.parent/(path.stem+'.rights.json')).is_file():raise ValueError('Provide reviewed provenance beside the GLB')
    rights=json.loads(path.with_suffix('.rights.json').read_text())
    if not (rights.get('license')=='CC0-1.0' and rights.get('source') and rights.get('authors') and rights.get('evidence')):
        raise ValueError('Review asset permissions first')
    folder=folder/path.stem
    folder.mkdir()
b.ops.wm.read_factory_settings(use_empty=True)
t=time.perf_counter()
b.ops.import_scene.gltf(filepath=str(path))
obj,=[o for o in b.context.scene.objects if o.type=='MESH']
if obj.modifiers or obj.data.shape_keys:raise ValueError('Use the rig path for deformation')
m=obj.data
mat,=m.materials
tex,=[node for node in mat.node_tree.nodes if node.type=='TEX_IMAGE']
if not tex.image.packed_file:raise ValueError('Embed a single diffuse image')
jpg=tex.image.packed_file.data
if not jpg.startswith(b'\xff\xd8'):raise ValueError('Expected JPEG')
loaded=time.perf_counter()
m.calc_loop_triangles()
xform=Matrix(((1,0,0,0),(0,0,1,0),(0,-1,0,0),(0,0,0,1)))@obj.matrix_world
normal=xform.to_3x3().inverted().transposed()
vertices={};indices=[]
for tri in m.loop_triangles:
    for j in (tri.loops if xform.determinant()>0 else reversed(tri.loops)):
        v=xform@m.vertices[m.loops[j].vertex_index].co
        n=(normal@m.corner_normals[j].vector).normalized()
        u,w=m.uv_layers.active.data[j].uv
        key=struct.pack('<8f',*v,*n,u,1-w)
        indices.append(vertices.setdefault(key,len(vertices)))
data=b''.join(vertices)
points=np.frombuffer(data,'<f4').reshape(-1,8)
if not (0<len(points)<=100000 and np.isfinite(points).all()):raise ValueError('Mesh outside supported range')
(folder/'stone-body.bin').write_bytes(struct.pack('<I',len(points))+data+np.array(indices,'<u4').tobytes())
(folder/'stone-body-diff.jpg').write_bytes(jpg)
stats=dict(importMS=(loaded-t)*1000,compileMS=(time.perf_counter()-loaded)*1000,vertices=len(points),triangles=len(indices)//3,extent=np.ptp(points[:,:3],axis=0).tolist())
if test:
    ref=json.loads((root/'Results/pack/static.json').read_text())['stone']['parts']['stone-body']
    assert stats['triangles']==ref['triangles'] and np.allclose(stats['extent'],ref['extent'],atol=1e-6,rtol=0)
else:stats['provenance']=rights
(folder/'metrics.json').write_text(json.dumps(stats,indent=2))
