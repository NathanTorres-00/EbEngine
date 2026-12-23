"""Offline allowlist and integrity checks for this library. No downloads at runtime."""
from pathlib import Path
import json,hashlib,sys,struct,math
root=Path(__file__).resolve().parent.parent
pack=root/'Results/pack'
catalog=root/'Evidence/library.json'
def digest(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def check(ok,reason):
    if not ok:raise ValueError(reason)
def metadata(key,entry):
    if key in ('tree','stone'):
        slug={'tree':'tree_small_02','stone':'rock_boulder_cracked'}[key]
        check(entry['source']=='https://polyhaven.com/a/'+slug and entry['license']=='CC0-1.0' and entry['evidence']=='https://polyhaven.com/license','Unknown rights')
        return dict(commercial=True,modify=True,redistribute=True,attributionRequired=False,scope='asset files only')
    check(key=='rig' and entry['source']=='Tools/rig.py' and entry['license']=='project-only','Unreviewed source')
    return dict(commercial=None,modify=True,redistribute=False,attributionRequired=None,scope='local fixture')
def inspect(name,raw):
    if name.endswith('.bin'):
        if name=='ash-leaves.bin':
            check(len(raw)==4800*12,'Bad crown length')
            floats=raw
        else:
            check(len(raw)>=4,'No header')
            n,=struct.unpack_from('<I',raw)
            offset=4+32*n
            check(0<n<=100000 and offset<len(raw) and (len(raw)-offset)%12==0,'Invalid geometry size')
            check(max(memoryview(raw)[offset:].cast('I'))<n,'Bad index')
            floats=raw[4:offset]
        check(all(map(math.isfinite,memoryview(floats).cast('f'))),'Invalid coordinate')
def inventory():
    rights=json.loads((root/'Tools/provenance.json').read_text())
    static=json.loads((pack/'static.json').read_text())
    records={}
    for key,prefix in [('stone','stone-'),('tree','ash-'),('rig','swim.')]:
        info=rights[key]
        allow=metadata(key,info)
        files={}
        for p in sorted(pack.glob(prefix+'*')):
            if p.suffix not in ['.skin','.idx','.clip','.bin','.jpg']:continue
            check(not p.is_symlink(),'External link')
            inspect(p.name,p.read_bytes())
            h=digest(p)
            if key!='rig':check(h==digest(root.parent.parent/'public/field'/p.name),'Source mismatch')
            files[p.name]=dict(sha256=h,bytes=p.stat().st_size)
        check(len(files)=={'stone':3,'tree':9,'rig':3}[key],'Missing dependencies')
        records[key]=dict(rights=info,permissions=allow,files=files)
    return dict(version=1,units='metres',up='Y',byteOrder='little',blender=static['version'],assets=records)
def validate():
    check(inventory()==json.loads(catalog.read_text()),'Library changed, revalidate sources')
if __name__=='__main__':
    if '--publish' in sys.argv:
        catalog.write_text(json.dumps(inventory(),indent=2))
    validate()
    for bad in [lambda:metadata('tree',dict(source='unapproved')),lambda:inspect('stone-body.bin',b'bad'),
                lambda:inspect('ash-body.bin',struct.pack('<I8f3I',1,*([0]*8),1,0,0)),
                lambda:inspect('ash-body.bin',struct.pack('<I8f3I',1,math.nan,*([0]*7),0,0,0))]:
        try:bad()
        except ValueError:continue
        raise AssertionError('Invalid asset accepted')
    print('PASS asset inventory, permissions, truncation, indices and finite values')
