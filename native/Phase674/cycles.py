"""Independent CPU reference. Blender -b --factory-startup --python-exit-code 1 -P cycles.py"""
import bpy,sys,math,time,json,array
from pathlib import Path
sys.path.insert(0,str(Path.cwd()))
from Scene import scene
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
s.render.engine='CYCLES'
s.cycles.device='CPU'
s.cycles.samples=4096
s.cycles.seed=191
s.cycles.use_adaptive_sampling=False
s.cycles.use_denoising=False
s.cycles.max_bounces=8
s.cycles.diffuse_bounces=8
s.cycles.sample_clamp_direct=0
s.cycles.sample_clamp_indirect=0
s.cycles.pixel_filter_type='BOX'
s.world=bpy.data.worlds.new('Black')
s.world.use_nodes=True
s.world.node_tree.nodes.clear()
s.render.resolution_x=s.render.resolution_y=96
s.render.resolution_percentage=100
s.render.image_settings.file_format='OPEN_EXR'
s.render.image_settings.color_mode='RGB'
s.render.image_settings.color_depth='32'
folder=Path('Results/BlackCycles').resolve()
folder.mkdir()
s.render.filepath=str(folder/'linear.exr')
cam=bpy.data.cameras.new('Pinhole')
cam.lens=cam.sensor_width/.68
s.camera=bpy.data.objects.new('Camera',cam)
s.collection.objects.link(s.camera)
s.camera.location=(0,1,3.2)
for i,t in enumerate(scene()):
    m=bpy.data.meshes.new(str(i))
    m.from_pydata([(x,y,-z) for x,y,z in t['points']],[],[(0,2,1)])
    m.update()
    ob=bpy.data.objects.new(str(i),m)
    s.collection.objects.link(ob)
    mat=bpy.data.materials.new(str(i))
    mat.use_nodes=True
    nodes=mat.node_tree.nodes
    nodes.clear()
    out=nodes.new('ShaderNodeOutputMaterial')
    bsdf=nodes.new('ShaderNodeEmission' if t['mode'] else 'ShaderNodeBsdfDiffuse')
    bsdf.inputs[0].default_value=(*t['rgb'],1)
    if not t['mode']:bsdf.inputs['Roughness'].default_value=0
    mat.node_tree.links.new(bsdf.outputs[0],out.inputs[0])
    m.materials.append(mat)
start=time.monotonic()
bpy.ops.render.render(write_still=True)
elapsed=time.monotonic()-start
im=bpy.data.images.load(s.render.filepath)
pixels=array.array('f',im.pixels)
with (folder/'rgb.bin').open('xb') as f:
    for y in reversed(range(96)):pixels[y*384:(y+1)*384].tofile(f)
(folder/'metadata.json').write_text(json.dumps(dict(version=bpy.app.version_string,seconds=elapsed,backend='Cycles CPU',samples=s.cycles.samples,filter=s.cycles.pixel_filter_type,depth=s.cycles.max_bounces)))
