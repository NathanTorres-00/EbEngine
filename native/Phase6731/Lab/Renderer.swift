import Foundation
import MetalKit
import simd

@_silgen_name("makeScene") private func makeScene(
  _ count: UnsafeMutablePointer<Int32>, _ level: Int32, _ path: UnsafePointer<CChar>
)
  -> UnsafeRawPointer
@_silgen_name("releaseScene") private func releaseScene()
@_silgen_name("rockNormals") private func rockNormals(_ n: UnsafeMutablePointer<Int32>)
  -> UnsafeRawPointer
typealias V = SIMD3<Float>
typealias F = SIMD4<Float>
let coverageSamples = ProcessInfo.processInfo.environment["EB_MSAA"] == "2" ? 2 : 1
let resourceRoot = Bundle.main.resourceURL!
func uptimeSeconds() -> Double { ProcessInfo.processInfo.systemUptime }

private let poses =
  (try! Data(contentsOf: resourceRoot.appendingPathComponent("legacy.bin"), options: .mappedIfSafe))
  .prefix(384 * 24).withUnsafeBytes { Array($0.bindMemory(to: Float.self)) }
private let valleySun: V = {
  let xyz = try! JSONDecoder().decode(
    [Float].self, from: Data(contentsOf: resourceRoot.appendingPathComponent("sun.json")))
  return V(xyz[0], xyz[1], xyz[2])
}()
@_silgen_name("life") private func life(
  _ frame: Int32, _ stage: Int32, _ route: Int32, _ count: UnsafeMutablePointer<Int32>
) -> UnsafeRawPointer?
let qualityTier = min(3,max(1,Int(ProcessInfo.processInfo.environment["EB_TIER"] ?? "2") ?? 2))
// Cumulative experiments, 0 retains the original render path.
let optimization = Int(ProcessInfo.processInfo.environment["EB_OPT"] ?? "7")!
let architecture = min(5,max(1,Int(ProcessInfo.processInfo.environment["EB_GRAPH"] ?? "3") ?? 3))
let clusterVertices = optimization >= 5 ? 96 : 288

struct Camera {
  var route: Int = 0
  var angle: Float = 0
  var height: Float = 0.86
  var distance: Float = 4.0
  var aim: Float = 0.47
  var offset: Float = 0
  var time: Float = 0
  var pass: Float = 0

  var origin: V? = nil, look: V? = nil
  var lens: Float = 2.5, focus: Float = 3.8, aperture: Float = 0.024
  var poseIndex: Int? = nil
  func uniforms(_ aspect: Float, _ jitter: SIMD2<Float>, _ weight: Float, mirror: Bool) -> [F] {
    var eye = V(offset + sin(angle) * distance, height, -cos(angle) * distance)
    var forward = normalize(V(offset, aim, 0) - eye)
    var scale: Float = 2.5
    if let index = poseIndex {
      let i = index * 6
      eye = V(poses[i], poses[i + 1], poses[i + 2])
      let a = poses[i + 3]
      let b = poses[i + 4]
      forward = V(sin(a) * cos(b), sin(b), cos(a) * cos(b))
      scale = poses[i + 5]
    }
    if let origin, let look {
      eye = origin
      forward = normalize(look - origin)
      scale = lens
    }
    let right = normalize(cross(V(0, 1, 0), forward))
    let sign = V(1, mirror ? -1 : 1, 1)
    return [
      F(eye * sign, sign.y), F(forward * sign, time), F(right * sign, scale / aspect),
      F(cross(forward, right) * sign, scale),
      F(
        normalize(
          route == 17
            ? V(-0.59, 0.23 - 0.016 * (time - 55), 0.81)
            : profile >= 4 ? suns[weather] : profile == 3 ? valleySun : V(0.62, 0.49, 0.72)), 0),
      F(jitter.x, jitter.y, pass, weight),
    ]
  }
}

func texture(_ device: MTLDevice, _ w: Int, _ h: Int, _ format: MTLPixelFormat, cpu: Bool = false)
  -> MTLTexture
{
  let d = MTLTextureDescriptor.texture2DDescriptor(
    pixelFormat: format, width: w, height: h, mipmapped: false)
  d.storageMode = cpu ? .shared : .private
  d.usage = [.renderTarget, .shaderRead]
  return device.makeTexture(descriptor: d)!
}

final class Surface {
  let rawGI: MTLTexture, filteredGI: MTLTexture
  /// Reprojected light, swapped each frame. Valid only for consecutive frames of one shot.
  var historyGI: [MTLTexture]
  var guides: [MTLBuffer]
  let diagnostic = ProcessInfo.processInfo.environment["EB_DIAGNOSTIC"] == "1"
  let historyMode = Int(ProcessInfo.processInfo.environment["EB_HISTORY"] ?? "1") ?? 1
  var lightView = [F](), lightTick = -9, lightRoute = -1
  let w: Int, h: Int
  let msColor: MTLTexture?, msDepth: MTLTexture?
  let color: MTLTexture, reflection: MTLTexture, depth: MTLTexture, sum: MTLTexture,
    output: MTLTexture
  init(_ d: MTLDevice, _ width: Int, _ height: Int) {
    let gi = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .rgba16Float, width:max(1,width/12),height:max(1,height/12),mipmapped:false)
    gi.usage = [.shaderRead,.shaderWrite]
    gi.storageMode = .private
    guides = (0..<2).map { _ in d.makeBuffer(length:gi.width*gi.height*32, options:.storageModeShared)! }
    rawGI = d.makeTexture(descriptor:gi)!
    filteredGI = d.makeTexture(descriptor:gi)!
    historyGI = [d.makeTexture(descriptor:gi)!,d.makeTexture(descriptor:gi)!]
    w = width
    h = height
    if coverageSamples > 1 {
      let desc = MTLTextureDescriptor()
      desc.textureType = .type2DMultisample
      desc.width = w
      desc.height = h
      desc.usage = .renderTarget
      desc.storageMode = .memoryless
      desc.sampleCount = coverageSamples
      desc.pixelFormat = .rgba16Float
      msColor = d.makeTexture(descriptor:desc)!
      desc.pixelFormat = .depth32Float
      msDepth = d.makeTexture(descriptor:desc)!
    } else {
      msColor = nil
      msDepth = nil
    }
    color = texture(d, w, h, .rgba16Float)
    reflection = texture(d, w, h, .rgba16Float)
    // Cleared per draw pass, never sampled. Persistent shadows have their own texture.
    if architecture >= 2 && d.supportsFamily(.apple1) {
      let desc = MTLTextureDescriptor.texture2DDescriptor(pixelFormat:.depth32Float,width:w,height:h,mipmapped:false)
      desc.storageMode = .memoryless
      desc.usage = .renderTarget
      depth = d.makeTexture(descriptor:desc) ?? texture(d,w,h,.depth32Float)
    } else {
      depth = texture(d,w,h,.depth32Float)
    }
    sum = texture(d, w, h, .rgba16Float, cpu:diagnostic)
    output = texture(d, w, h, .bgra8Unorm, cpu: true)
  }
  // A slot stays leased until the serial video writer releases it.
  var leasedOutput: MTLBuffer?
  var destination: MTLBuffer { leasedOutput ?? readback }
  var frameBytes: Int {
    guides.reduce(0){ $0+$1.allocatedSize } + historyGI.reduce(0){ $0+$1.allocatedSize } + [rawGI,filteredGI,color,reflection,depth,sum,output].reduce(0){ $0+$1.allocatedSize }
  }
  lazy var readback: MTLBuffer = output.device.makeBuffer(length: w*h*4, options: .storageModeShared)!
  func pixels() -> Data {
    var result = Data(count: w * h * 4)
    result.withUnsafeMutableBytes { ptr in
      output.getBytes(
        ptr.baseAddress!, bytesPerRow: w * 4, from: MTLRegionMake2D(0, 0, w, h), mipmapLevel: 0)
    }
    return result
  }
  func image() -> CGImage {
    let info =
      CGBitmapInfo.byteOrder32Little.rawValue | CGImageAlphaInfo.premultipliedFirst.rawValue
    return CGImage(
      width: w, height: h, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: w * 4,
      space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGBitmapInfo(rawValue: info),
      provider: CGDataProvider(data: pixels() as CFData)!, decode: nil, shouldInterpolate: true,
      intent: .defaultIntent)!
  }
  func save(_ url: URL) throws {
    guard let dest = CGImageDestinationCreateWithURL(url as CFURL, "public.png" as CFString, 1, nil)
    else { throw CocoaError(.fileWriteUnknown) }
    CGImageDestinationAddImage(dest, image(), nil)
    if !CGImageDestinationFinalize(dest) { throw CocoaError(.fileWriteUnknown) }
  }
}

final class Renderer {
  let water: MTLTexture
  private lazy var photons = gpu.makeBuffer(length:256*256*16,options:.storageModeShared)!
  private lazy var irradianceMap:MTLTexture = {
    let d=MTLTextureDescriptor.texture2DDescriptor(pixelFormat:.rgba16Float,width:256,height:256,mipmapped:false)
    d.storageMode = .private
    d.usage = [.shaderRead,.shaderWrite]
    return gpu.makeTexture(descriptor:d)!
  }()
  private let fluxScale=Int(ProcessInfo.processInfo.environment["EB_FLUX"] ?? "0") ?? 0
  private let saveFlux=ProcessInfo.processInfo.environment["EB_FLUX_CAPTURE"]=="1"
  let cache: Data
  private var dynamic: MTLBuffer
  private var spare: MTLBuffer?
  private var prepared: (tick:Int,route:UInt32,count:Int32)?
  private(set) var preparedHits = 0
  var nextCamera: Camera?

  // life() has process-global scratch storage. Only the serial producer calls it.
  // Copy immediately, into a buffer whose previous GPU reads retired last frame.
  private func animated(_ tick:Int,_ route:UInt32,into buffer:MTLBuffer) -> Int32 {
    var n:Int32 = 0
    if let ptr = life(Int32(tick),Int32(profile),Int32(route),&n), n > 0 {
      precondition(Int(n)*32 <= buffer.length)
      memcpy(buffer.contents(),ptr,Int(n)*32)
    }
    return n
  }
  private func prepareNext() {
    guard architecture >= 5, profile >= 8, let camera = nextCamera else { return }
    let tick = FilmFrame(time:camera.time).index, route = UInt32(camera.route)
    if spare == nil { spare = gpu.makeBuffer(length:dynamic.length,options:.storageModeShared) }
    guard let target = spare else { return }
    prepared = (tick,route,animated(tick,route,into:target))
  }
  var animationBytes: Int { dynamic.allocatedSize + (spare?.allocatedSize ?? 0) }
  let normals: MTLBuffer
  let gpu: MTLDevice, queue: MTLCommandQueue
  let shadow: MTLTexture, mesh: MTLBuffer, count: Int, zTest: MTLDepthStencilState
  var maps = [MTLTexture]()
  var pipelines = [String: MTLRenderPipelineState]()
  var times = [String: Double]()
  var visibilityMode = 0
  var visibility: Visibility?
  lazy var invalidLinear: MTLBuffer = gpu.makeBuffer(length:4,options:.storageModeShared)!
  var trace = false
  var linearReadback = false
  var usePaths = ProcessInfo.processInfo.environment["EB_PATHS"] != "0"
  var waitMS = 0.0
  var mode = 1
  var transport: Transport?
  var compute = [String: MTLComputePipelineState]()
  func prepare() throws {
    if transport == nil { transport = try Transport(self) }
  }
  init() throws {
    guard let d = MTLCreateSystemDefaultDevice() else {
      throw NSError(domain: "Metal unavailable", code: 1)
    }
    gpu = d
    cache = try Data(
      contentsOf: ProcessInfo.processInfo.environment["EB_FLOW"].map { URL(fileURLWithPath: $0) }
        ?? resourceRoot.appendingPathComponent("flow.bin"), options: .mappedIfSafe)
    guard cache.count == 1440 * 192 * 256 * 16 else { throw CocoaError(.fileReadCorruptFile) }
    let descriptor = MTLTextureDescriptor.texture2DDescriptor(
      pixelFormat: .rgba32Float, width: 192, height: 256, mipmapped: false)
    descriptor.storageMode = .shared
    descriptor.usage = .shaderRead
    water = d.makeTexture(descriptor: descriptor)!
    dynamic = d.makeBuffer(length: 32 * 1024 * 1024, options: .storageModeShared)!
    queue = d.makeCommandQueue()!
    var n: Int32 = 0
    let pointer = makeScene(&n, Int32(profile), resourceRoot.path)
    let study = ProcessInfo.processInfo.environment["EB_PATH_SHOT"].flatMap(Int.init)
    var additional: Int32 = 0
    if let study = study {
      guard (0..<8).contains(study) else { throw CocoaError(.fileReadCorruptFile) }
      let frame = Int(ProcessInfo.processInfo.environment["EB_PATH_FRAME"] ?? "96")!
      let tmp = d.makeBuffer(bytes:pointer,length:Int(n)*32,options:.storageModeShared)!
      // The animation builder shares the static mesh scratch array. Save geometry first.
      if let animated = life(Int32(cuts[study]+frame),Int32(profile),Int32(study+10),&additional) {
        precondition(Int(additional)*32 <= dynamic.length)
        memcpy(dynamic.contents(),animated,Int(additional)*32)
      }
      count=Int(n+additional)
      mesh=d.makeBuffer(length:count*32,options:.storageModeShared)!
      memcpy(mesh.contents(),tmp.contents(),Int(n)*32)
      memcpy(mesh.contents().advanced(by:Int(n)*32),dynamic.contents(),Int(additional)*32)
    } else {
      count = Int(n)
      mesh = d.makeBuffer(bytes: pointer, length: count * 32, options: .storageModeShared)!
    }
    let normalPointer = rockNormals(&n)
    normals = d.makeBuffer(bytes: normalPointer, length: Int(n) * 16, options: .storageModeShared)!
    releaseScene()
    shadow = texture(d, 4096, 4096, .depth32Float)
    let depth = MTLDepthStencilDescriptor()
    depth.depthCompareFunction = .less
    depth.isDepthWriteEnabled = true
    zTest = d.makeDepthStencilState(descriptor: depth)!
    let loader = MTKTextureLoader(device: d)
    struct Material: Decodable {
      let name: String
      let slot: Int
    }
    let library = try JSONDecoder().decode(
      [Material].self, from: Data(contentsOf: resourceRoot.appendingPathComponent("Materials.json"))
    )
    guard library.map({ $0.slot }) == [0, 1, 2] else { throw CocoaError(.fileReadCorruptFile) }
    for material in library {
      let surface = material.name
      for type in ["diff", "nor_gl", "arm"] {
        let url = resourceRoot.appendingPathComponent(surface + "_" + type + "_1k.jpg")
        maps.append(
          try loader.newTexture(URL: url, options: [.SRGB: type == "diff", .generateMipmaps: true]))
      }
    }
    try reload()
  }
  func reload(_ file: URL? = nil) throws {
    let water = try String(
      contentsOf: resourceRoot.appendingPathComponent("Water.metal"), encoding: .utf8)
    let source = try String(
      contentsOf: file ?? resourceRoot.appendingPathComponent("River.metal"), encoding: .utf8
    ).replacingOccurrences(of: "#include \"Water.metal\"", with: water)
    let secondary = try String(
      contentsOf: resourceRoot.appendingPathComponent("Transport.metal"), encoding: .utf8)
    let extra = try String(
      contentsOf: resourceRoot.appendingPathComponent("Visibility.metal"), encoding: .utf8)
    let shared = try String(
      contentsOf: resourceRoot.appendingPathComponent("Material.metal"), encoding: .utf8)
    let study = try String(
      contentsOf: resourceRoot.appendingPathComponent("Study.metal"), encoding: .utf8)
    let valley = try String(
      contentsOf: resourceRoot.appendingPathComponent("Valley.metal"), encoding: .utf8)
    let lib = try gpu.makeLibrary(
      source: "#define CLUSTER_VERTICES \(clusterVertices)\n#define TIER \(qualityTier)\n#define STAGE \(profile)\n#define WEATHER \(weather)\n#include <metal_stdlib>\nusing namespace metal;\n" + shared + "\n" + source + "\n" + valley + "\n" + secondary
        + "\n" + extra + "\n" + study, options: nil)
    var kernels = [String: MTLComputePipelineState]()
    for name in [
      "valleyPaths", "gatherValley", "filterValley", "irradiance", "cameraPaths", "boundMesh", "selectClusters", "localOffsets", "gather", "furnace", "skyHarmonics",
    ] {
      kernels[name] = try gpu.makeComputePipelineState(function: lib.makeFunction(name: name)!)
    }
    guard
      Set(["caster", "scene", "shade", "screen", "resolve", "finish"]).isSubset(
        of: Set(lib.functionNames))
    else {
      throw NSError(
        domain: "EBLab", code: 2,
        userInfo: [NSLocalizedDescriptionKey: "Expected River.metal entry points"])
    }
    for name in ["poolPhotons","poolFilter","primaryProbe"] where lib.functionNames.contains(name) {
      kernels[name] = try gpu.makeComputePipelineState(function:lib.makeFunction(name:name)!)
    }
    var next = [String: MTLRenderPipelineState]()
    var entries = [
      ("cover", "cover"), ("caster", "caster"), ("shade", "scene"), ("opaque", "scene"), ("resolve", "screen"),
      ("msOpaque","scene"), ("msShade","scene"), ("finish", "screen"), ("materialSheet", "screen"),
    ]
    if lib.functionNames.contains("bubbleMask") { entries.append(("bubbleMask","scene")) }
    for (name,vs) in entries {
      let d = MTLRenderPipelineDescriptor()
      let multi = name == "msOpaque" || name == "msShade"
      if multi && coverageSamples == 1 { continue }
      if multi { d.rasterSampleCount = coverageSamples }
      d.vertexFunction = lib.makeFunction(name: vs)
      if multi || name == "bubbleMask" || name == "cover" || name == "caster" || name == "shade" || name == "opaque" {
        d.depthAttachmentPixelFormat = .depth32Float
      }
      if name != "caster" && name != "cover" {
        let valleyName = ["msOpaque":"valleyOpaque","msShade":"valleyShade","shade": "valleyShade", "opaque": "valleyOpaque"][name]
        d.fragmentFunction = lib.makeFunction(name: profile == 12 ? valleyName ?? name : name)
        let att = d.colorAttachments[0]!
        att.pixelFormat = name == "finish" || name == "materialSheet" ? .bgra8Unorm : .rgba16Float
        if name == "resolve" {
          att.isBlendingEnabled = true
          att.destinationRGBBlendFactor = .one
          att.destinationAlphaBlendFactor = .one
        }
      }
      next[name] = try gpu.makeRenderPipelineState(descriptor: d)
    }
    compute = kernels
    transport = nil
    pipelines = next
    try bake()
    visibility = try Visibility(self)
  }
  func submit(_ cmd: MTLCommandBuffer, _ label: String) throws {
    cmd.commit()
    try collect(cmd, label)
  }
  private func collect(_ cmd: MTLCommandBuffer, _ label: String) throws {
    let beginWait = uptimeSeconds()
    cmd.waitUntilCompleted()
    waitMS += (uptimeSeconds() - beginWait) * 1000
    if let err = cmd.error { throw err }
    times[label, default: 0] += (cmd.gpuEndTime - cmd.gpuStartTime) * 1000
  }
  func bake(_ camera: Camera = Camera()) throws {
    let cmd = queue.makeCommandBuffer()!
    encodeShadow(cmd,camera)
    try submit(cmd, "shadow")
  }
  private func encodeShadow(_ cmd: MTLCommandBuffer,_ camera: Camera) {
    let u = camera.uniforms(1, .zero, 1, mirror: false)
    let encoder = start(cmd, "caster", nil, shadow, u)
    encoder.setDepthBias(1, slopeScale: 1, clamp: 0)
    encoder.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: count)
    encoder.endEncoding()
  }
  func start(
    _ cmd: MTLCommandBuffer, _ name: String, _ color: MTLTexture?, _ depth: MTLTexture?, _ u: [F],
    load: Bool = false, resolveTo: MTLTexture? = nil
  ) -> MTLRenderCommandEncoder {
    let d = MTLRenderPassDescriptor()
    if let c = color {
      let a = d.colorAttachments[0]!
      a.texture = c
      a.loadAction = load ? .load : .clear
      a.storeAction = resolveTo == nil ? .store : .multisampleResolve
      a.resolveTexture = resolveTo
      a.clearColor = MTLClearColorMake(0, 0, 0, 0)
    }
    if let z = depth {
      d.depthAttachment.texture = z
      d.depthAttachment.clearDepth = 1
      d.depthAttachment.loadAction = .clear
      d.depthAttachment.storeAction = name == "caster" ? .store : .dontCare
    }
    let e = cmd.makeRenderCommandEncoder(descriptor: d)!
    e.label = name
    e.setRenderPipelineState(pipelines[name]!)
    if depth != nil {
      e.setDepthStencilState(zTest)
      if name == "bubbleMask" || name == "shade" || name == "opaque" || name == "msOpaque" || name == "msShade" {
        var size = UInt32(normals.length)
        if name == "opaque" || name == "msOpaque" {
          e.setFragmentBuffer(mesh,offset:0,index:0)
          e.setFragmentBuffer(normals,offset:0,index:2)
          e.setFragmentBytes(&size,length:4,index:3)
        }
        e.setVertexBytes(&size, length: 4, index: 3)
        e.setVertexBuffer(normals, offset: 0, index: 2)
      }
      e.setVertexBuffer(mesh, offset: 0, index: 0)
      e.setVertexBytes(u, length: 96, index: 1)
    }
    if name == "finish" {
      var route: UInt32 = 0
      e.setFragmentBytes(&route,length:4,index:2)
      e.setFragmentBuffer(invalidLinear,offset:0,index:3)
    }
    if name != "caster" { e.setFragmentBytes(u, length: 96, index: 1) }
    return e
  }
  /// Nine sky coefficients, refreshed only when the sun moves.
  private lazy var skyField = gpu.makeBuffer(length: 9 * 16, options: .storageModePrivate)!
  private var skyLight: F?
  private lazy var noLight: MTLTexture = {
    let d = MTLTextureDescriptor.texture2DDescriptor(
      pixelFormat: .rgba16Float, width: 1, height: 1, mipmapped: false)
    d.usage = .shaderRead
    return gpu.makeTexture(descriptor: d)!
  }()
  private func encodeSky(_ cmd: MTLCommandBuffer, _ camera: Camera) {
    let u = camera.uniforms(1, .zero, 1, mirror: false)
    guard skyLight != u[4] else { return }
    skyLight = u[4]
    let e = cmd.makeComputeCommandEncoder()!
    e.setComputePipelineState(compute["skyHarmonics"]!)
    e.setBuffer(skyField, offset: 0, index: 0)
    e.setBytes(u, length: 96, index: 1)
    e.dispatchThreads(
      MTLSize(width: 1, height: 1, depth: 1),
      threadsPerThreadgroup: MTLSize(width: 1, height: 1, depth: 1))
    e.endEncoding()
  }
  /// Controlled spheres, shaded by the exact functions used in the film.
  func materialSheet(_ url: URL) throws {
    try prepare()
    let target = Surface(gpu, 3840, 2880)
    let u = Camera(route: 10).uniforms(4 / 3, .zero, 1, mirror: false)
    let cmd = queue.makeCommandBuffer()!
    encodeSky(cmd, Camera(route: 10))
    let e = start(cmd, "materialSheet", target.output, nil, u)
    var size = F(3840, 2880, 0, 0)
    e.setFragmentBuffer(skyField, offset: 0, index: 6)
    e.setFragmentBytes(&size, length: 16, index: 7)
    e.setFragmentTexture(shadow, index: 0)
    e.setFragmentTextures(maps, range: 1..<10)
    e.setFragmentTexture(transport!.grid, index: 10)
    e.setFragmentTexture(noLight, index: 11)
    e.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 3)
    e.endEncoding()
    try submit(cmd, "materials")
    try target.save(url)
  }
  private var wasGolden = false
  private var plans = [Layout:FrameGraph]()
  private(set) var planBuilds = 0
  private(set) var submissions = 0
  private(set) var peakPending = 0
  private(set) var gpuSpanMS = 0.0
  private(set) var lastPlan: FrameGraph?
  let policy = QueuePolicy(
    batch:Int(ProcessInfo.processInfo.environment["EB_BATCH"] ?? "") ?? (architecture >= 4 ? 2 : 4),
    limit:Int(ProcessInfo.processInfo.environment["EB_PENDING"] ?? "") ?? (architecture >= 4 ? 3 : 2))

  func render(_ target: Surface, _ camera: Camera, samples: Int = 1) throws -> Double {
    try prepare()
    times = [:]
    let refresh = camera.route == 17 || wasGolden
    submissions = 0
    peakPending = 0
    gpuSpanMS = 0
    var pending = [MTLCommandBuffer]()
    var firstStart = Double.infinity, lastEnd = 0.0
    func retire(_ completed: MTLCommandBuffer,_ label: String) throws {
      try collect(completed,label)
      firstStart = min(firstStart,completed.gpuStartTime)
      lastEnd = max(lastEnd,completed.gpuEndTime)
    }
    // A failed submission must also drain prior work before the next frame can overwrite buffers.
    defer { for part in pending { part.waitUntilCompleted() } }
    var route = UInt32(camera.route)
    let tick = FilmFrame(time:camera.time).index
    var living: Int32 = 0
    var submerged = false
    if profile >= 8 {
      cache.withUnsafeBytes { data in
        // For this pinhole shot, a bilinear sample faded toward zero cannot
        // be below both zero and the minimum height of every flow texel.
        // Only then can we prove the mirror is unreachable by all samples.
        if optimization >= 7, camera.route == 15, camera.aperture == 0,
           let eye = camera.origin, eye.y < -0.001 {
          let field = data.bindMemory(to: F.self)
          let offset = tick * 192 * 256
          submerged = field[offset..<(offset + 192 * 256)].allSatisfy { $0.x > eye.y + 0.001 }
        }
        water.replace(
          region: MTLRegionMake2D(0, 0, 192, 256), mipmapLevel: 0,
          withBytes: data.baseAddress!.advanced(by: tick * 192 * 256 * 16), bytesPerRow: 192 * 16)
      }
      if let cached = prepared, cached.tick == tick, cached.route == route, let ready = spare {
        spare = dynamic
        dynamic = ready
        living = cached.count
        preparedHits += 1
      } else {
        living = animated(tick,route,into:dynamic)
      }
      prepared = nil
    }
    let isolated = submerged && profile == 12 && pipelines["bubbleMask"] != nil && living>=21600 && coverageSamples==1 && architecture==4
    var lensEnabled:UInt32 = isolated ? 1 : 0
    var u = [F]()
    var paths: UInt32 = usePaths && camera.pass == 0 && mode == 6 ? 1 : 0
    let layout = Layout(samples:samples,shadow:refresh,cull:visibilityMode>0,lighting:paths != 0,
      mirror:!submerged && camera.pass == 0,twice:route == 14 || route == 15,readback:linearReadback)
    let plan: FrameGraph
    if let cached = plans[layout] { plan = cached }
    else {
      plan = try layout.compile()
      if plans.count >= 64 { plans.removeAll(keepingCapacity:true) }
      plans[layout] = plan
      planBuilds += 1
    }
    lastPlan = plan
    var cmd = queue.makeCommandBuffer()!
    encodeSky(cmd, camera)
    if let photonPipeline=compute["poolPhotons"] {
      precondition((1...6).contains(fluxScale))
      let clear=cmd.makeBlitCommandEncoder()!
      clear.fill(buffer:photons,range:0..<photons.length,value:0)
      clear.endEncoding()
      let view=camera.uniforms(Float(target.w)/Float(target.h),.zero,1,mirror:false)
      var size=UInt32(320*fluxScale)
      for (kernel,n) in [(photonPipeline,Int(size)),(compute["poolFilter"]!,256)] {
        let encoder=cmd.makeComputeCommandEncoder()!
        encoder.setComputePipelineState(kernel)
        encoder.setBuffer(photons,offset:0,index:0)
        encoder.setBytes(view,length:96,index:1)
        encoder.setBytes(&size,length:4,index:2)
        encoder.setTexture(water,index:0)
        encoder.setTexture(irradianceMap,index:1)
        encoder.dispatchThreads(MTLSize(width:n,height:n,depth:1),threadsPerThreadgroup:MTLSize(width:8,height:8,depth:1))
        encoder.endEncoding()
      }
      if saveFlux {
        try submit(cmd,"flux")
        try Data(bytes:photons.contents(),count:photons.length).write(to:path("flux-\(tick).bin"))
        cmd=queue.makeCommandBuffer()!
      }
    }
    for (index,step) in plan.steps.enumerated() {
      let i = step.sample
      switch step.work {
      case .shadow: encodeShadow(cmd,camera)
      case .visibility:
        visibility!.run(self,cmd,camera,Float(target.w)/Float(target.h),
                        mirror:architecture == 1 || plan.lifetimes[.reflection] != nil)
      case .indirect: indirect(cmd,camera,target)
      case .filter: filterIndirect(cmd,target)
      case .reflection,.geometry:
        let reflected = step.work == .reflection
        let j = Float(i) + 0.5
        let jitter =
          samples == 1
          ? SIMD2<Float>.zero
          : SIMD2(
            (2 * j / Float(samples) - 1) / Float(target.w),
            (2 * fmod(j * 0.618034, 1) - 1) / Float(target.h))
        u = camera.uniforms(
          Float(target.w) / Float(target.h), jitter, 1 / Float(samples), mirror: reflected)
        u[4].w = Float(mode)
        if (mode == 4 || mode == 6) && samples > 1 {
          // Thin lens. Shift the eye on the aperture and shear projection
          // to keep every point on the 3.8 m plane registered.
          let theta = j * 2.399963 + 0.32 * sin(j * 17.93)
          let radius = camera.aperture * sqrt(j / Float(samples))
          let x = cos(theta) * radius
          let y = sin(theta) * radius
          u[0] += F(u[2].x, u[2].y, u[2].z, 0) * x + F(u[3].x, u[3].y, u[3].z, 0) * y
          u[5].x += x * u[2].w / camera.focus
          u[5].y += y * u[3].w / camera.focus
        }
        let opaque = optimization >= 6 && !reflected && profile == 12
        let multi = !reflected && profile == 12 && coverageSamples == 2
        let e = multi ? start(cmd,opaque ? "msOpaque":"msShade",target.msColor,target.msDepth,u,resolveTo:target.color)
                      : start(cmd, opaque ? "opaque" : "shade", reflected ? target.reflection : target.color, target.depth, u)
        e.setFragmentTexture(water,index:12)
        if compute["poolPhotons"] != nil {e.setFragmentTexture(irradianceMap,index:13)}
        e.setFragmentTexture(transport!.grid, index: 10)
        e.setFragmentTexture(paths != 0 ? target.filteredGI : noLight, index: 11)
        e.setFragmentBuffer(skyField, offset: 0, index: 6)
        var extent = F(Float(target.w), Float(target.h), camera.focus, 2 / (u[3].w * Float(target.h)))
        e.setFragmentBytes(&extent, length: 16, index: 7)
        e.setFragmentTexture(shadow, index: 0)
        e.setFragmentTextures(maps, range: 1..<10)
        let index = reflected ? 1 : 0
        var settings = SIMD2<UInt32>(UInt32(visibilityMode), UInt32(count))
        e.setVertexBuffer(visibility!.lists[index], offset: 0, index: 4)
        e.setVertexBytes(&settings, length: 8, index: 5)
        if visibilityMode > 0 {
          e.drawPrimitives(
            type: .triangle, indirectBuffer: visibility!.args[index], indirectBufferOffset: 0)
        } else {
          e.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: count)
        }
        if living > 0 {
          if opaque { e.setRenderPipelineState(pipelines[multi ? "msShade":"shade"]!) }
          settings = SIMD2(0, UInt32(living))
          e.setVertexBuffer(dynamic, offset: 0, index: 0)
          e.setVertexBytes(&settings, length: 8, index: 5)
          e.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: Int(living) - (isolated ? 21600 : 0))
        }
        e.endEncoding()
        if isolated && !reflected {
          // This camera has no mirror pass. Reuse its transient texture for frontmost bubbles.
          let mask=start(cmd,"bubbleMask",target.reflection,target.depth,u)
          mask.setVertexBuffer(dynamic,offset:0,index:0)
          mask.setVertexBuffer(visibility!.lists[0],offset:0,index:4)
          mask.setVertexBytes(&settings,length:8,index:5)
          mask.drawPrimitives(type:.triangle,vertexStart:Int(living)-21600,vertexCount:21600)
          mask.endEncoding()
        }
      case .water:
        let e = start(cmd, "resolve", target.sum, nil, u, load: i > 0)
        e.setFragmentTexture(target.filteredGI,index:4)
        if pipelines["bubbleMask"] != nil {e.setFragmentBytes(&lensEnabled,length:4,index:5)}
        e.setFragmentBytes(&paths,length:4,index:3)
        e.setFragmentTexture(water, index: 3)
        e.setFragmentBytes(&route, length: 4, index: 2)
        e.setFragmentTextures([target.color, target.reflection, shadow], range: 0..<3)
        e.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 3)
        e.endEncoding()
      case .grade:
        let finish = start(cmd, "finish", target.output, nil, u)
        finish.setFragmentBytes(&route,length:4,index:2)
        finish.setFragmentTexture(target.sum, index: 0)
        finish.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 3)
        finish.endEncoding()
      case .readback:
        let blit = cmd.makeBlitCommandEncoder()!
        blit.copy(from: target.output, sourceSlice: 0, sourceLevel: 0,
                  sourceOrigin: MTLOrigin(x: 0,y: 0,z: 0),
                  sourceSize: MTLSize(width: target.w, height: target.h, depth: 1),
                  to: target.destination, destinationOffset: 0, destinationBytesPerRow: target.w*4,
                  destinationBytesPerImage: target.w*target.h*4)
        blit.endEncoding()
      }
      let last = index == plan.steps.count-1
      if trace || last || policy.boundary(step,total:samples) {
        let label = trace ? step.work.rawValue : "frame"
        cmd.label = label
        cmd.commit()
        submissions += 1
        pending.append(cmd)
        if last { prepareNext() }
        peakPending = max(peakPending,pending.count)
        if trace || pending.count >= policy.limit {
          try retire(pending.removeFirst(),label)
        }
        if !last { cmd = queue.makeCommandBuffer()! }
      }
    }
    while !pending.isEmpty { try retire(pending.removeFirst(),"frame") }
    wasGolden = camera.route == 17
    gpuSpanMS = (lastEnd-firstStart)*1000
    return gpuSpanMS
  }
}
