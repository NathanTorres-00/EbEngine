"""Pack extra linear maps next to the color textures and verify embedded bytes on reopen."""
import bpy as b,sys,json,time
from pathlib import Path
sys.path.insert(0,str(Path.cwd()/'Tools'))
from convert import src,out,sha
record={}
for label,files in [('tree',['ash-body-nor_gl','ash-leaves-alpha','ash-leaves-nor_gl']),('stone',['stone-body-nor_gl'])]:
    t=time.perf_counter()
    b.ops.wm.open_mainfile(filepath=str(out/(label+'.blend')),load_ui=False,use_scripts=False)
    for key in files:
        tex=b.data.images.load(str(src/(key+'.jpg')))
        tex.name=key
        tex.colorspace_settings.name='Non-Color'
        tex.pack()
        mat=b.data.materials[key.rsplit('-',1)[0]]
        nodes=mat.node_tree.nodes
        shader=nodes.get('Principled BSDF')
        texture=nodes.new('ShaderNodeTexImage')
        texture.image=tex
        connect=mat.node_tree.links.new
        if key.endswith('alpha'):
            connect(texture.outputs['Color'],shader.inputs['Alpha'])
        else:
            normal=nodes.new('ShaderNodeNormalMap')
            connect(texture.outputs['Color'],normal.inputs['Color'])
            connect(normal.outputs['Normal'],shader.inputs['Normal'])
    file=out/(label+'-mapped.blend')
    b.ops.wm.save_as_mainfile(filepath=str(file))
    b.ops.wm.open_mainfile(filepath=str(file),load_ui=False,use_scripts=False)
    for key in files:
        tex=b.data.images[key]
        path=out/(key+'.jpg')
        path.write_bytes(tex.packed_file.data)
        assert sha(path)==sha(src/path.name) and tex.colorspace_settings.name=='Non-Color'
        record[key]=dict(sha=sha(path),size=list(tex.size),space=tex.colorspace_settings.name)
    record[label+'MS']=(time.perf_counter()-t)*1000
(out/'maps.json').write_text(json.dumps(record,indent=2))
