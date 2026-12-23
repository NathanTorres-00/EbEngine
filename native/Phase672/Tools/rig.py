"""Original three-joint swim fixture, with Blender evaluated positions as reference."""
import bpy as b,numpy as np,math,json,sys,time
from pathlib import Path
from math import sin,cos,pi
from mathutils import Matrix
sys.path.insert(0,str(Path.cwd()/'Tools'))
from convert import mesh,out,xyz,eb
b.ops.wm.read_factory_settings(use_empty=True)
start=time.perf_counter()
v=[];f=[];colors=[]
def oval(cx,cy,cz,rx,ry,rz,color,body=False,n=18,m=14):
    offset=len(v)
    for j in range(n+1):
        a=pi*(j+.02)/(n+.04)
        for i in range(m):
            q=2*pi*i/m
            x=-cos(a)
            size=sin(a)*(1-.55*x if body else 1)
            p=(cx+x*rx,cy+size*cos(q)*ry,cz+size*sin(q)*rz)
            v.append(xyz(p))
            colors.append(color(x,cos(q),sin(q)) if callable(color) else color)
            k=offset+j*m+i
            l=offset+j*m+(i+1)%m
            if j:f.extend([(k-m,l-m,k),(k,l-m,l)])
def pigment(x,y,z):
    spot=sin(x*61+cos(y*17))*sin(y*41+x*9)
    base=[.18,.30,.23] if y>.34 else [.76,.78,.66] if y<-.15 else [.72,.39,.35]
    if y>-.12 and spot>.80:return (.06,.07,.04)
    return base
oval(0,0,0,.25,.055,.045,pigment,True,96,48)
for side in [-1,1]:
    oval(-.19,.014,.038*side,.013,.013,.007,(.95,.72,.27))
    oval(-.192,.014,.043*side,.008,.009,.004,(.03,.04,.04))
    oval(-.195,.018,.047*side,.002,.002,.001,(1,1,1))
    oval(-.09,-.027,.045*side,.046,.014,.004,(.48,.34,.20))
for points in [[(.2,0),(.315,.069),(.29,0)],[(.2,0),(.29,0),(.315,-.069)],[(-.06,.04),(.03,.098),(.075,.032)],[(.09,-.03),(.16,-.069),(.16,-.02)]]:
    i=len(v);v.extend(xyz((x,y,0)) for x,y in points);colors.extend([(.38,.27,.15)]*3);f.append((i,i+1,i+2))
obj=mesh('Swimmer',v,f)
obj.data.attributes.new('pigment','FLOAT_VECTOR','POINT').data.foreach_set('vector',np.array(colors,'f').ravel())
arm=b.data.armatures.new('Spine')
rig=b.data.objects.new('Rig',arm)
b.context.collection.objects.link(rig)
b.context.view_layer.objects.active=rig
b.ops.object.mode_set(mode='EDIT')
ends=[-.25,.02,.17,.315]
for j in range(3):
    bone=arm.edit_bones.new('joint'+str(j))
    bone.head=(ends[j],0,0);bone.tail=(ends[j+1],0,0)
    if j:bone.parent=arm.edit_bones[j-1];bone.use_connect=True
b.ops.object.mode_set(mode='OBJECT')
for bone in arm.bones:obj.vertex_groups.new(name=bone.name)
for i,p in enumerate(v):
    a=min(1,max(0,(p[0]+.07)/.17));c=min(1,max(0,(p[0]-.1)/.13))
    for j,w in enumerate([1-a,a-c,c]):
        if w:obj.vertex_groups[j].add([i],w,'REPLACE')
obj.modifiers.new('Skin','ARMATURE').object=rig
scene=b.context.scene
scene.render.fps=24
scene.frame_end=24
for frame in range(1,25):
    for j,bone in enumerate(rig.pose.bones):
        bone.rotation_mode='XYZ'
        bone.rotation_euler.z=[.08,.31,.48][j]*sin(2*pi*(frame-1)/24-j*.86)
        bone.keyframe_insert('rotation_euler',frame=frame)
path=out/'swim.blend'
b.ops.wm.save_as_mainfile(filepath=str(path))
saved=time.perf_counter()
b.ops.wm.open_mainfile(filepath=str(path),load_ui=False,use_scripts=False)
obj=b.data.objects['Swimmer'];rig=b.data.objects['Rig']
scene=b.context.scene
weights=np.zeros((len(obj.data.vertices),3),'f')
for vert in obj.data.vertices:
    for g in vert.groups:weights[vert.index,g.group]=g.weight
assert np.allclose(weights.sum(axis=1),1)
points=np.array([eb(p.co) for p in obj.data.vertices],'f')
np.column_stack((points,weights,[p.vector for p in obj.data.attributes['pigment'].data])).astype('<f4').tofile(out/'swim.skin')
np.array([p.vertices for p in obj.data.polygons],'<u4').tofile(out/'swim.idx')
C=Matrix(((1,0,0,0),(0,0,1,0),(0,-1,0,0),(0,0,0,1)))
refs=[];clip=[]
for frame in range(1,25):
    scene.frame_set(frame)
    deps=b.context.evaluated_depsgraph_get()
    refs.append([eb(p.co) for p in obj.evaluated_get(deps).data.vertices])
    clip.append([C@bone.matrix@bone.bone.matrix_local.inverted()@C.inverted() for bone in rig.pose.bones])
np.array(clip,'<f4').tofile(out/'swim.clip')
np.array(refs,'<f4').tofile(out/'swim.reference')
(out/'rig.json').write_text(json.dumps(dict(vertices=len(points),triangles=len(f),extent=np.ptp(points,axis=0).tolist(),fps=24,frames=24,joints=[dict(name=bone.name,parent=bone.parent.name if bone.parent else None,rest=list(eb(bone.head_local))) for bone in rig.data.bones],authorMS=(saved-start)*1000,reopenBakeMS=(time.perf_counter()-saved)*1000),indent=2))
