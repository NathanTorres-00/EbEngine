"""Native Apple tile experiment. Compile this only for the isolated worker."""
from pathlib import Path

def shader(s):
    s=s.replace('template<bool cutout>\ninline half4 valleySurface','template<bool cutout,int group=0>\ninline half4 valleySurface')
    assert 'int group=0' in s
    s=s.replace('if(id<.5){','if(group!=2 && id<.5){').replace('}else if(id<1.5){','}else if(group!=2 && id<1.5){').replace('}else if(id<2.5){','}else if(group!=2 && id<2.5){')
    s=s.replace('}else if(id<3.5){','}else if(group==1){return half4(0);\n }else if(id<3.5){')
    return s+'\n'+Path(__file__).with_name('foliage.metal').read_text()

def renderer(s):
    s=s.replace('  let water: MTLTexture','''  private var localPlanes = [MTLTexture]()
  private lazy var noDepth: MTLDepthStencilState = gpu.makeDepthStencilState(descriptor:MTLDepthStencilDescriptor())!
  let water: MTLTexture''')
    s=s.replace('    for (name,vs) in entries {','''    entries += [("classify","scene"),("foliage","screen"),("movingTile","scene")]
    for (name,vs) in entries {
      let tiledPass = ["classify","foliage","movingTile"].contains(name)''')
    s=s.replace('      if multi || name == "bubbleMask"', '      if tiledPass || multi || name == "bubbleMask"')
    s=s.replace('let valleyName = [','let valleyName = ["movingTile":"valleyShade",')
    s=s.replace('        if name == "resolve" {','''        if tiledPass {
          for i in 1...2 { d.colorAttachments[i].pixelFormat = .rgba32Float }
        }
        if name == "resolve" {''')
    s=s.replace('    if let z = depth {','''    if name == "classify", let target = color {
      if localPlanes.first?.width != target.width || localPlanes.first?.height != target.height {
        let td=MTLTextureDescriptor.texture2DDescriptor(pixelFormat:.rgba32Float,width:target.width,height:target.height,mipmapped:false)
        td.storageMode = .memoryless
        td.usage = .renderTarget
        localPlanes=(0..<2).map { _ in gpu.makeTexture(descriptor:td)! }
      }
      for i in 1...2 {
        let a=d.colorAttachments[i]!
        a.texture=localPlanes[i-1]
        a.loadAction = .clear
        a.clearColor=MTLClearColorMake(0,0,0,0)
        a.storeAction = .dontCare
      }
    }
    if let z = depth {''')
    s=s.replace('if name == "bubbleMask" || name == "shade"', 'if name == "classify" || name == "bubbleMask" || name == "shade"')
    s=s.replace('        let e = multi ? start','''        let deferred = opaque && !multi && camera.route >= 10
        let e = multi ? start''')
    s=s.replace('start(cmd, opaque ? "opaque" : "shade", reflected', 'start(cmd, deferred ? "classify" : (opaque ? "opaque" : "shade"), reflected')
    s=s.replace('        if living > 0 {\n          if opaque { e.setRenderPipelineState(pipelines[multi ? "msShade":"shade"]!) }','''        if deferred {
          e.setRenderPipelineState(pipelines["foliage"]!)
          e.setDepthStencilState(noDepth)
          e.drawPrimitives(type:.triangle,vertexStart:0,vertexCount:3)
          e.setDepthStencilState(zTest)
        }
        if living > 0 {
          if opaque { e.setRenderPipelineState(pipelines[deferred ? "movingTile" : (multi ? "msShade":"shade")]!) }''')
    assert 'let deferred' in s and 'if deferred' in s
    return s
