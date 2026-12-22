import Foundation
import Metal

@_silgen_name("opaqueCount") private func opaqueCount() -> Int32
final class Visibility {
  let bounds: MTLBuffer, lists: [MTLBuffer], args: [MTLBuffer], cover: MTLTexture
  let mask: MTLBuffer, blocks: MTLBuffer
  let clusters: Int
  let blockers: Int
  init(_ r: Renderer) throws {
    let device = r.gpu
    let n = (r.count + clusterVertices - 1) / clusterVertices
    mask = device.makeBuffer(length: n * 4, options: .storageModePrivate)!
    blocks = device.makeBuffer(length: ((n + 255) / 256) * 4, options: .storageModePrivate)!
    clusters = n
    blockers = Int(opaqueCount())
    bounds = device.makeBuffer(length: n * 16, options: .storageModePrivate)!
    lists = (0..<2).map { _ in device.makeBuffer(length: n * 4, options: .storageModePrivate)! }
    args = (0..<2).map { _ in device.makeBuffer(length: 32, options: .storageModeShared)! }
    cover = texture(device, 256, 144, .depth32Float)
    var count = UInt32(r.count)
    let cmd = r.queue.makeCommandBuffer()!
    let e = cmd.makeComputeCommandEncoder()!
    e.setComputePipelineState(r.compute["boundMesh"]!)
    e.setBuffer(r.mesh, offset: 0, index: 0)
    e.setBuffer(bounds, offset: 0, index: 1)
    e.setBytes(&count, length: 4, index: 2)
    e.dispatchThreads(
      MTLSize(width: n, height: 1, depth: 1),
      threadsPerThreadgroup: MTLSize(width: 64, height: 1, depth: 1))
    e.endEncoding()
    try r.submit(cmd, "clusterBuild")
  }
  func run(_ r: Renderer, _ cmd: MTLCommandBuffer, _ c: Camera, _ aspect: Float, mirror: Bool = true) {
    let occlude = r.visibilityMode > 1
    if occlude {
      let d = MTLRenderPassDescriptor()
      d.depthAttachment.texture = cover
      d.depthAttachment.loadAction = .clear
      d.depthAttachment.storeAction = .store
      d.depthAttachment.clearDepth = 1
      let e = cmd.makeRenderCommandEncoder(descriptor: d)!
      let u = c.uniforms(aspect, .zero, 0, mirror: false)
      e.setRenderPipelineState(r.pipelines["cover"]!)
      e.setDepthStencilState(r.zTest)
      e.setVertexBuffer(r.mesh, offset: 0, index: 0)
      e.setVertexBytes(u, length: 96, index: 1)
      e.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: blockers)
      e.endEncoding()
    }
    for view in 0..<(mirror ? 2 : 1) {
      // Render() waits for completion before these shared argument buffers are reused.
      let header = args[view].contents().assumingMemoryBound(to: UInt32.self)
      for i in 0..<8 { header[i] = i == 1 ? 1 : 0 }
      let u = c.uniforms(aspect, .zero, occlude ? 1 : 0, mirror: view == 1)
      let e = cmd.makeComputeCommandEncoder()!
      e.setComputePipelineState(r.compute["selectClusters"]!)
      e.setBuffer(bounds, offset: 0, index: 0)
      e.setBytes(u, length: 96, index: 1)
      e.setBuffer(args[view], offset: 0, index: 2)
      e.setBuffer(mask, offset: 0, index: 3)
      e.setTexture(cover, index: 0)
      e.dispatchThreads(
        MTLSize(width: clusters, height: 1, depth: 1),
        threadsPerThreadgroup: MTLSize(width: 64, height: 1, depth: 1))
      var n = UInt32(clusters)
      let grid = MTLSize(width: (clusters + 255) / 256, height: 1, depth: 1)
      let group = MTLSize(width: 32, height: 1, depth: 1)
      e.setBuffer(mask, offset: 0, index: 0)
      e.setBuffer(blocks, offset: 0, index: 1)
      e.setComputePipelineState(r.compute["localOffsets"]!)
      e.setBytes(&n, length: 4, index: 2)
      e.dispatchThreads(grid, threadsPerThreadgroup: group)
      e.setComputePipelineState(r.compute["gather"]!)
      e.setBuffer(lists[view], offset: 0, index: 2)
      e.setBuffer(args[view], offset: 0, index: 3)
      e.setBytes(&n, length: 4, index: 4)
      e.dispatchThreads(grid, threadsPerThreadgroup: group)
      e.endEncoding()
    }
  }
  func report(_ i: Int = 0) -> [String: Int] {
    let values = args[i].contents().assumingMemoryBound(to: UInt32.self)
    return [
      "total": clusters, "submitted": Int(values[0]) / clusterVertices, "frustum": Int(values[4]),
      "depth": Int(values[5]),
    ]
  }
}

func testVisibility(_ r: Renderer, _ width: Int, _ spp: Int) throws {
  let canvas = Surface(r.gpu, width, width * 9 / 16)
  try r.prepare()
  var samples = [[Double]](repeating: [], count: 3)
  var log = [[String: Any]]()
  for j in 0..<24 {
    let c = j < 4 ? shots[j] : cameraAt((j - 4) * 6)
    var views = [Int: Data]()
    for n in 0..<3 {
      r.visibilityMode = (n + j) % 3
      let ms = try r.render(canvas, c, samples: spp)
      samples[r.visibilityMode].append(ms)
      views[r.visibilityMode] = canvas.pixels()
      if j < 4 { try canvas.save(path("cull-\(r.visibilityMode)-\(j).png")) }
      if r.visibilityMode > 0 {
        let v = r.visibility!.report()
        precondition(v["total"]! == v["submitted"]! + v["frustum"]! + v["depth"]!)
        log.append([
          "frame": j, "mode": r.visibilityMode, "gpu": ms, "primary": v,
          "reflection": r.visibility!.report(1),
        ])
      }
    }
    for k in 1...2 {
      let error = views[0]!.withUnsafeBytes { (a: UnsafeRawBufferPointer) in
        views[k]!.withUnsafeBytes { (b: UnsafeRawBufferPointer) -> Int in
          var d = 0
          for i in 0..<a.count where abs(Int(a[i]) - Int(b[i])) > 3 { d += 1 }
          return d
        }
      }
      log.append(["changedChannels": error, "mode": k, "frame": j])
    }
  }
  print(samples.map(stats))
  try writeJSON(
    ["width": width, "spp": spp, "raw": samples, "gpu": samples.map(stats), "records": log]
      as [String: Any], "visibility-\(width).json")
}
