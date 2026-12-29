import Foundation
import Metal

final class Quarry {
  static let tileCount = 1536, capacity = 96, strideBytes = 129 * 129 * 4
  let file: FileHandle, coarse: MTLTexture, detail: MTLTexture
  let map: MTLBuffer, draw: MTLBuffer, index: MTLBuffer
  let select: MTLComputePipelineState, face: MTLRenderPipelineState
  var slots = [Int32](repeating: -1, count: tileCount)
  var owned = [Int](repeating: -1, count: capacity)
  var loads = 0
  init(_ gpu: MTLDevice) throws {
    let shader = try String(
      contentsOf: resourceRoot.appendingPathComponent("River.metal"), encoding: .utf8)
    let extra = try String(
      contentsOf: resourceRoot.appendingPathComponent("Cliff.metal"), encoding: .utf8)
    let lib = try gpu.makeLibrary(source: shader + "\n" + extra, options: nil)
    select = try gpu.makeComputePipelineState(function: lib.makeFunction(name: "chooseTile")!)
    let pipeline = MTLRenderPipelineDescriptor()
    pipeline.vertexFunction = lib.makeFunction(name: "cliff")
    pipeline.fragmentFunction = lib.makeFunction(name: "rockFace")
    pipeline.depthAttachmentPixelFormat = .depth32Float
    pipeline.colorAttachments[0].pixelFormat = .bgra8Unorm
    face = try gpu.makeRenderPipelineState(descriptor: pipeline)
    func array(_ side: Int, _ layers: Int) -> MTLTexture {
      let d = MTLTextureDescriptor.texture2DDescriptor(
        pixelFormat: .rgba8Unorm, width: side, height: side, mipmapped: false)
      d.textureType = .type2DArray
      d.arrayLength = layers
      d.storageMode = .shared
      d.usage = .shaderRead
      return gpu.makeTexture(descriptor: d)!
    }
    coarse = array(9, Self.tileCount)
    detail = array(129, Self.capacity)
    map = gpu.makeBuffer(length: Self.tileCount * 4, options: .storageModeShared)!
    draw = gpu.makeBuffer(length: 48, options: .storageModeShared)!
    index = gpu.makeBuffer(length: Self.tileCount * 12, options: .storageModePrivate)!
    file = try FileHandle(forReadingFrom: resourceRoot.appendingPathComponent("pages.bin"))
    let bytes = try Data(contentsOf: resourceRoot.appendingPathComponent("root.bin"))
    guard bytes.count == Self.tileCount * 324 else { throw CocoaError(.fileReadCorruptFile) }
    bytes.withUnsafeBytes { raw in
      for i in 0..<Self.tileCount {
        coarse.replace(
          region: MTLRegionMake2D(0, 0, 9, 9), mipmapLevel: 0, slice: i,
          withBytes: raw.baseAddress!.advanced(by: i * 324), bytesPerRow: 36, bytesPerImage: 324)
      }
    }
  }
  func update(_ x: Float, _ y: Float, _ dist: Float, _ budget: Int) throws {
    var candidates = [(Int, Float)]()
    for id in 0..<Self.tileCount {
      let dx = Float(id % 96) - 47.5 - x
      let dy = Float(id / 96) - 7.5 - y
      if abs(dx) < (dist + 1.5) * 0.8 + 1.1 && abs(dy) < (dist + 1.5) * 0.45 + 1.1 {
        candidates.append((id, dx * dx + dy * dy))
      }
    }
    let wanted = candidates.sorted { $0.1 == $1.1 ? $0.0 < $1.0 : $0.1 < $1.1 }.prefix(
      Self.capacity
    ).map { $0.0 }
    let keep = Set(wanted)
    var available = owned.indices.filter { !keep.contains(owned[$0]) }
    loads = 0
    for id in wanted where slots[id] < 0 && loads < budget {
      guard let k = available.popLast() else { break }
      try file.seek(toOffset: UInt64(id * Self.strideBytes))
      guard let page = try file.read(upToCount: Self.strideBytes), page.count == Self.strideBytes
      else { throw CocoaError(.fileReadCorruptFile) }
      page.withUnsafeBytes { raw in
        detail.replace(
          region: MTLRegionMake2D(0, 0, 129, 129), mipmapLevel: 0, slice: k,
          withBytes: raw.baseAddress!, bytesPerRow: 516, bytesPerImage: Self.strideBytes)
      }
      if owned[k] >= 0 { slots[owned[k]] = -1 }
      owned[k] = id
      slots[id] = Int32(k)
      loads += 1
    }
    _ = slots.withUnsafeBytes { memcpy(map.contents(), $0.baseAddress!, slots.count * 4) }
  }
  func frame(
    _ r: Renderer, _ canvas: Surface, x: Float, y: Float, dist: Float, mode: Int,
    debug: Bool = false, budget: Int = 96
  ) throws -> [String: Any] {
    let t = uptimeSeconds()
    try update(x, y, dist, mode == 0 ? 0 : budget)
    let u = [F(x, y, dist, Float(mode)), F(0.8, 0.45, debug ? 1 : 0, 0)]
    let args = draw.contents().assumingMemoryBound(to: UInt32.self)
    for i in 0..<12 { args[i] = 0 }
    for j in 0...2 { args[4 * j] = UInt32(6 * (8 << (2 * j)) * (8 << (2 * j))) }
    let cmd = r.queue.makeCommandBuffer()!
    let k = cmd.makeComputeCommandEncoder()!
    k.setComputePipelineState(select)
    k.setBytes(u, length: 32, index: 0)
    k.setBuffer(map, offset: 0, index: 1)
    k.setBuffer(index, offset: 0, index: 2)
    k.setBuffer(draw, offset: 0, index: 3)
    k.dispatchThreads(
      MTLSize(width: Self.tileCount, height: 1, depth: 1),
      threadsPerThreadgroup: MTLSize(width: 64, height: 1, depth: 1))
    k.endEncoding()
    let d = MTLRenderPassDescriptor()
    d.colorAttachments[0].texture = canvas.output
    d.colorAttachments[0].loadAction = .clear
    d.colorAttachments[0].storeAction = .store
    d.depthAttachment.texture = canvas.depth
    d.depthAttachment.loadAction = .clear
    d.depthAttachment.clearDepth = 1
    let e = cmd.makeRenderCommandEncoder(descriptor: d)!
    e.setRenderPipelineState(face)
    e.setDepthStencilState(r.zTest)
    e.setVertexBytes(u, length: 32, index: 0)
    e.setFragmentBytes(u, length: 32, index: 0)
    e.setVertexBuffer(index, offset: 0, index: 1)
    e.setVertexBuffer(map, offset: 0, index: 2)
    e.setVertexTexture(coarse, index: 0)
    e.setVertexTexture(detail, index: 1)
    for j in 0...2 {
      var v = UInt32(j)
      e.setVertexBytes(&v, length: 4, index: 3)
      e.drawPrimitives(type: .triangle, indirectBuffer: draw, indirectBufferOffset: j * 16)
    }
    e.endEncoding()
    r.times = [:]
    try r.submit(cmd, "quarry")
    let elapsed = (uptimeSeconds() - t) * 1000
    let pages = [Int(args[1]), Int(args[5]), Int(args[9])]
    return [
      "x": x, "distance": dist, "gpu": r.times["quarry"]!, "ms": elapsed, "loaded": loads,
      "pages": pages, "triangles": pages[0] * 128 + pages[1] * 2048 + pages[2] * 32768,
    ]
  }
}
func quarryStudy(_ r: Renderer, _ w: Int) throws {
  let q = try Quarry(r.gpu)
  let canvas = Surface(r.gpu, w, w * 9 / 16)
  var rows = [[String: Any]]()
  for mode in [0, 1, 2] {
    for i in 0..<16 {
      let row = try q.frame(r, canvas, x: 0.25 + Float(i) * 0.032, y: 0.41, dist: 3.1, mode: mode)
      rows.append(row)
      if i == 0 {
        try canvas.save(path("cliff-\(mode).png"))
        print(row)
      }
    }
  }
  _ = try q.frame(r, canvas, x: 0.25, y: 0.41, dist: 3.1, mode: 1, debug: true)
  try canvas.save(path("lod.png"))
  var rapid = [[String: Any]]()
  for i in 0..<96 {
    let x: Float =
      i < 32
      ? -28 + 0.13 * Float(i) : i < 64 ? 28 - 0.13 * Float(i - 32) : -28 + 0.13 * Float(i - 64)
    let result = try q.frame(r, canvas, x: x, y: 0.15, dist: 2.45, mode: 1, budget: 12)
    rapid.append(result)
    if [0, 31, 32, 33, 39, 64, 71, 95].contains(i) { try canvas.save(path("jump-\(i).png")) }
  }
  let a = try Data(contentsOf: path("jump-31.png"))
  let b = try Data(contentsOf: path("jump-95.png"))
  try writeJSON(
    [
      "trials": rows, "reversal": rapid, "match": a == b, "pageBytes": Quarry.strideBytes,
      "slots": Quarry.capacity, "allocation": q.coarse.allocatedSize + q.detail.allocatedSize,
      "width": w,
    ] as [String: Any], "quarry.json")
}
