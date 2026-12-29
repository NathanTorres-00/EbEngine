"""Generate the isolated persistent-worker variant without editing the reviewed engine."""
from build import change
from trial import *
here=Path('../Phase674/Speed')
def make(name,source,variant="base"):
    import tile, packed
    assert variant in ("base","tile","packed","select")
    assert name.isalnum() and source.isalnum() and name.startswith('StayC')
    check(.5)
    dest=Path('build')/(name+'.app')
    if dest.exists():raise FileExistsError(dest)
    local=Path('build')/name
    local.mkdir()
    for path in Path('Lab').glob('*.swift'):
        s=path.read_text()
        if path.name=='Film.swift':
            s=change(s,'study: Bool) throws {','study: Bool, selected:Int?=nil, budget:Int?=nil, epoch:Double=start) throws {')
            s=change(s,'let shot = Int','let shot = selected ?? Int')
            s=change(s,'let samples = Int','let samples = budget ?? Int')
            s=change(s,'"ready": ready - start','"ready": ready - epoch')
            s=change(s,'r.nextCamera = architecture >= 5 &&','r.nextCamera =')
            s=change(s,'let ready = uptimeSeconds()','let hitsBefore = r.preparedHits\n  let ready = uptimeSeconds()')
            s=change(s,'"preparedHits":r.preparedHits','"preparedHits":r.preparedHits-hitsBefore')
        elif path.name=='main.swift':
            s=change(s,'case "film", "study6":','case "sequence": try renderSequence(r)\n  case "film", "study6":')
        elif path.name=='Renderer.swift':
            s=change(s,'guard architecture >= 5, profile >= 8','guard profile >= 8')
            if variant=='tile':s=tile.renderer(s)
            if variant=='select':
                s=change(tile.renderer(s),'camera.route >= 10','[10,11,12,16,17].contains(camera.route)')
            if variant=='packed':s=packed.renderer(s)
        elif path.name=='Transport.swift' and variant=='packed':s=packed.swift(s)
        (local/path.name).write_text(s)
    sp.run(['cp','-cR','build/'+source+'.app',dest],check=True)
    if variant=='tile':
        path=dest/'Contents/Resources/Valley.metal'
        path.write_text(tile.shader(path.read_text()))
    if variant=='packed':
        path=dest/'Contents/Resources/Transport.metal'
        path.write_text(packed.transport(path.read_text()))
    obj=local/'scene.o'
    sp.run(['clang++','-std=c++17','-O3','-DEB_CREST','-DEB_OPTICS','-c','Core/Scene.cpp','-o',obj],check=True)
    sp.run(['swiftc','-j','5','-module-cache-path','build/modules','-O',*sorted(local.glob('*.swift')),here/'worker.swift',obj,'-lc++','-o',dest/'Contents/MacOS/eblab'],check=True)
    sp.run(['codesign','--force','--sign','-',dest],check=True)
if __name__=='__main__':make(*sys.argv[1:])
