"""Shared diffuse scan calibration. Y-up to Z-up, preserving image handedness."""
import bpy,numpy as np,time,json,math
from pathlib import Path
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
s.render.engine='CYCLES'
s.cycles.device='CPU'
s.cycles.samples=512
s.cycles.seed=1117
s.cycles.max_bounces=s.cycles.diffuse_bounces=4
s.cycles.use_denoising=False
s.cycles.use_adaptive_sampling=False
s.cycles.pixel_filter_type='BOX'
s.cycles.sample_clamp_direct=s.cycles.sample_clamp_indirect=0
s.world=bpy.data.worlds.new('Uniform')
s.world.use_nodes=True
s.world.node_tree.nodes.get('Background').inputs[0].default_value=(.51,.64,.81,1)
s.render.resolution_x=s.render.resolution_y=128
s.render.resolution_percentage=100
s.render.image_settings.file_format='OPEN_EXR'
s.render.image_settings.color_mode='RGB'
s.render.image_settings.color_depth='32'
d=Path('Results/StoneCycles').resolve()
d.mkdir()
s.render.filepath=str(d/'linear.exr')
cam=bpy.data.cameras.new('Pinhole')
cam.lens=cam.sensor_width/.714
s.camera=bpy.data.objects.new('Camera',cam)
s.collection.objects.link(s.camera)
s.camera.location=(math.sin(.24)*2.42,-math.cos(.24)*2.42,.85)
s.camera.rotation_euler=(Vector((0,0,-.08))-s.camera.location).to_track_quat('-Z','Y').to_euler()
v=np.fromfile('Results/StoneDiffuse/mesh.bin','<f4').reshape(-1,8)
m=bpy.data.meshes.new('Scan')
faces=np.arange(len(v),dtype=np.int32).reshape(-1,3)[:,[0,2,1]]
m.from_pydata(v[:,[0,2,1]].tolist(),[],faces.tolist())
m.update()
uv=m.uv_layers.new()
uv.data.foreach_set('uv',np.ascontiguousarray(v[faces.ravel()][:,[3,7]]).ravel())
obj=bpy.data.objects.new('Stone',m)
s.collection.objects.link(obj)
mat=bpy.data.materials.new('Calibrated Lambert')
mat.use_nodes=True
nodes=mat.node_tree.nodes
nodes.clear()
out=nodes.new('ShaderNodeOutputMaterial')
bsdf=nodes.new('ShaderNodeBsdfDiffuse')
bsdf.inputs['Roughness'].default_value=0
tex=nodes.new('ShaderNodeTexImage')
tex.image=bpy.data.images.load(str(Path('Results/StoneDiffuse/texture.png').resolve()))
mat.node_tree.links.new(tex.outputs[0],bsdf.inputs[0])
mat.node_tree.links.new(bsdf.outputs[0],out.inputs[0])
m.materials.append(mat)
t=time.monotonic()
bpy.ops.render.render(write_still=True)
wall=time.monotonic()-t
im=bpy.data.images.load(s.render.filepath)
rgb=np.array(im.pixels,dtype='f4').reshape(128,128,4)[::-1,:,:3]
rgb.tofile(d/'linear.bin')
x=np.fromfile('Results/StoneDiffuse/frame-512.bin','<f4').reshape(128,128,16)
delta=rgb-x[:,:,:3]
delta.tofile(d/'signed.bin')
np.abs(delta).tofile(d/'absolute.bin')
stats=dict(seconds=wall,spp=512,version=bpy.app.version_string,rmse=float(np.sqrt((delta**2).mean())),p95=float(np.percentile(abs(delta),95)),mean=delta.mean((0,1)).tolist())
print(stats)
Path('Evidence/stone-cycles.json').write_text(json.dumps(stats,indent=2))
for name,val in [('Cycles',rgb),('Metal',x[:,:,:3]),('Error10',abs(delta)*10)]:
 (d/f'{name}.ppm').write_bytes(b'P6\n128 128\n255\n'+np.uint8(255*np.clip(val,0,1)**(1/2.2)).tobytes())
