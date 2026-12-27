import Foundation
import Metal

final class Transport {
  let accel: MTLAccelerationStructure
  let grid: MTLTexture
  let metrics: [String: Double]
  init(_ r: Renderer) throws {
    let gpu = r.gpu
    guard gpu.supportsRaytracing else {
      throw NSError(domain: "Metal ray queries unavailable", code: 1)
    }
    let geom = MTLAccelerationStructureTriangleGeometryDescriptor()
    geom.vertexBuffer = r.mesh
    geom.vertexStride = 32
    geom.vertexFormat = .float3
    geom.triangleCount = r.count / 3
    geom.opaque = true
    let desc = MTLPrimitiveAccelerationStructureDescriptor()
    desc.geometryDescriptors = [geom]
    let size = gpu.accelerationStructureSizes(descriptor: desc)
    let start = uptimeSeconds()
    guard let tree = gpu.makeAccelerationStructure(size: size.accelerationStructureSize),
      let scratch = gpu.makeBuffer(
        length: size.buildScratchBufferSize, options: .storageModePrivate)
    else { throw CocoaError(.fileWriteOutOfSpace) }
    accel = tree
    let cmd = r.queue.makeCommandBuffer()!
    let enc = cmd.makeAccelerationStructureCommandEncoder()!
    enc.build(
      accelerationStructure: tree, descriptor: desc, scratchBuffer: scratch, scratchBufferOffset: 0)
    enc.endEncoding()
    try r.submit(cmd, "tree")
    let t = MTLTextureDescriptor()
    t.textureType = .type3D
    t.width = 40
    t.height = 12
    t.depth = 44
    t.pixelFormat = .rgba16Float
    t.storageMode = .private
    t.usage = [.shaderRead, .shaderWrite]
    grid = gpu.makeTexture(descriptor: t)!
    let u = Camera().uniforms(1, .zero, 1, mirror: false)
    let job = r.queue.makeCommandBuffer()!
    let e = job.makeComputeCommandEncoder()!
    e.setComputePipelineState(r.compute["irradiance"]!)
    e.setAccelerationStructure(tree, bufferIndex: 0)
    e.setBuffer(r.mesh, offset: 0, index: 1)
    e.setBytes(u, length: 96, index: 2)
    e.setTexture(grid, index: 0)
    e.dispatchThreadgroups(
      MTLSize(width: t.width, height: t.height, depth: t.depth),
      threadsPerThreadgroup: MTLSize(width: 64, height: 1, depth: 1))
    e.endEncoding()
    try r.submit(job, "probes")
    metrics = [
      "wallSeconds": uptimeSeconds() - start, "treeMS": r.times["tree"]!,
      "gridMS": r.times["probes"]!, "treeMB": Double(tree.size) / 1e6,
    ]
    print(metrics)
  }
}

extension Renderer {
  func pathStudy(
    _ width: Int, _ limit: Int, kind: Int, camera: Camera = Camera(), target: Surface? = nil
  ) throws {
    try prepare()
    let canvas = target ?? Surface(gpu, width, width * 9 / 16)
    let d = MTLTextureDescriptor.texture2DDescriptor(
      pixelFormat: .rgba32Float, width: canvas.w, height: canvas.h, mipmapped: false)
    d.usage = [.shaderRead, .shaderWrite]
    d.storageMode = .shared
    let history = gpu.makeTexture(descriptor: d)!
    let tick=FilmFrame(time:camera.time).index
    cache.withUnsafeBytes { raw in
      water.replace(region:MTLRegionMake2D(0,0,192,256),mipmapLevel:0,withBytes:raw.baseAddress!.advanced(by:tick*192*256*16),bytesPerRow:192*16)
    }
    var values = camera.uniforms(Float(canvas.w) / Float(canvas.h), .zero, 1, mirror: false)
    values[5].x=camera.aperture
    values[5].y=camera.focus
    var n = 0
    var rows = [[String: Any]]()
    let label = ["path", "glass", "sun"][kind]
    let groupSize = max(1, min(8, 500000 / (width * canvas.h)))
    if ProcessInfo.processInfo.environment["EB_PROBE"]=="1" {
      let output=gpu.makeBuffer(length:width*canvas.h*32,options:.storageModeShared)!
      let cmd=queue.makeCommandBuffer()!
      let encoder=cmd.makeComputeCommandEncoder()!
      encoder.setComputePipelineState(compute["primaryProbe"]!)
      encoder.setAccelerationStructure(transport!.accel,bufferIndex:0)
      encoder.setBuffer(mesh,offset:0,index:1)
      encoder.setBytes(values,length:96,index:2)
      encoder.setBuffer(output,offset:0,index:3)
      encoder.dispatchThreads(MTLSize(width:width,height:canvas.h,depth:1),threadsPerThreadgroup:MTLSize(width:8,height:8,depth:1))
      encoder.endEncoding()
      try submit(cmd,"primary")
      try Data(bytes:output.contents(),count:output.length).write(to:path("primary.bin"))
      var tris=Data()
      let words=output.contents().assumingMemoryBound(to:Float.self)
      for i in 0..<(width*canvas.h) {
        let id=Int(words[i*8])
        guard id>=0 && id<=count/3 else {fail("invalid primitive")}
        if id != 0 {tris.append(mesh.contents().advanced(by:(id-1)*96).assumingMemoryBound(to:UInt8.self),count:96)}
      }
      try tris.write(to:path("hits.bin"))
    }
    times = [:]
    var elapsed = 0.0
    while n < limit {
      let t = uptimeSeconds()
      let checkpointLimit = [1,4,16,32,64,128,256,512,1024,2048].first { $0 > n } ?? limit
      let step = min(min(limit,checkpointLimit) - n, min(max(1, n), groupSize))
      let rowsPerTile = min(canvas.h, max(1, 900000 / (width * step)))
      let checkpoint =
        n + step == limit || (target == nil && [1, 4, 16, 32, 64, 128, 256, 512, 1024].contains(n + step))
      for y in stride(from: 0, to: canvas.h, by: rowsPerTile) {
        var settings = SIMD4<UInt32>(UInt32(n), UInt32(step), UInt32(kind), UInt32(y))
        let cmd = queue.makeCommandBuffer()!
        let e = cmd.makeComputeCommandEncoder()!
        e.setComputePipelineState(compute["cameraPaths"]!)
        e.setAccelerationStructure(transport!.accel, bufferIndex: 0)
        e.setBuffer(mesh, offset: 0, index: 1)
        e.setBytes(values, length: 96, index: 2)
        e.setBytes(&settings, length: 16, index: 3)
        e.setTexture(water,index:4)
        e.setTexture(history, index: 0)
        e.setTextures([maps[0], maps[3], maps[6]], range: 1..<4)
        e.dispatchThreads(
          MTLSize(width: canvas.w, height: min(rowsPerTile, canvas.h - y), depth: 1),
          threadsPerThreadgroup: MTLSize(width: 8, height: 8, depth: 1))
        e.endEncoding()
        if checkpoint && y + rowsPerTile >= canvas.h {
          let f = start(cmd, "finish", canvas.output, nil, values)
          f.setFragmentTexture(history, index: 0)
          f.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 3)
          f.endEncoding()
        }
        try submit(cmd, "path")
      }
      n += step
      elapsed += uptimeSeconds() - t
      if checkpoint && target == nil {
        let name = "\(label)-\(width)-\(n)"
        try canvas.save(path(name + ".png"))
        var values = [Float](repeating: 0, count: canvas.w * canvas.h * 4)
        values.withUnsafeMutableBytes {
          history.getBytes(
            $0.baseAddress!, bytesPerRow: canvas.w * 16,
            from: MTLRegionMake2D(0, 0, canvas.w, canvas.h), mipmapLevel: 0)
        }
        guard values.allSatisfy({ $0.isFinite }) else { fail("nonfinite radiance") }
        try values.withUnsafeBytes { try Data($0).write(to: path(name + ".f32")) }
        print(name, elapsed)
        fflush(stdout)
        rows.append([
          "name": name, "spp": n, "gpuMS": times["path"]!, "wall": elapsed,
          "metalBytes": gpu.currentAllocatedSize, "bake": transport!.metrics,
        ])
        try writeJSON(rows, "\(label)-\(width).json")
      }
    }
  }
}

extension Renderer {
  private func dispatch(_ e: MTLComputeCommandEncoder, _ target: Surface) {
    e.dispatchThreads(
      MTLSize(width: target.rawGI.width, height: target.rawGI.height, depth: 1),
      threadsPerThreadgroup: MTLSize(width: 8, height: 8, depth: 1))
  }
  /// Four rays per cell each frame, accumulated along the known camera motion. A cut, a seek or
  /// a new surface restarts from eight rounds, so any shot reproduces from its first frame.
  func indirect(_ cmd: MTLCommandBuffer, _ camera: Camera, _ target: Surface) {
    let u = camera.uniforms(Float(target.w)/Float(target.h), .zero, 1, mirror: false)
    let tick = FilmFrame(time: camera.time).index
    let follows = target.historyMode != 0 && target.lightRoute == camera.route && target.lightTick == tick - 1
    let rounds = follows ? 1 : 8
    let before = follows ? target.lightView : u
    for i in 0..<rounds {
      let e = cmd.makeComputeCommandEncoder()!
      e.setComputePipelineState(compute["valleyPaths"]!)
      e.setAccelerationStructure(transport!.accel, bufferIndex: 0)
      e.setBuffer(mesh, offset: 0, index: 1)
      e.setBytes(u, length: 96, index: 2)
      var pass = UInt32(tick * 8 + i)
      e.setBytes(&pass, length: 4, index: 3)
      e.setBuffer(target.guides[1],offset:0,index:4)
      e.setBuffer(target.guides[0],offset:0,index:5)
      e.setBytes(before,length:96,index:6)
      var consecutive: UInt32 = follows ? 1 : 0
      e.setBytes(&consecutive,length:4,index:7)
      e.setTextures([target.rawGI,maps[0],maps[3],maps[6]],range: 0..<4)
      dispatch(e, target)
      e.setComputePipelineState(compute["gatherValley"]!)
      e.setTextures([target.rawGI,target.historyGI[0],target.historyGI[1]],range: 0..<3)
      e.setBytes(u, length: 96, index: 0)
      e.setBytes(before, length: 96, index: 1)
      var share: Float = follows ? -1 : 1 / Float(i + 1)
      e.setBytes(&share, length: 4, index: 2)
      e.setBuffer(target.guides[0],offset:0,index:3)
      e.setBuffer(target.guides[1],offset:0,index:4)
      var guarded: UInt32 = target.historyMode == 2 ? 1 : 0
      e.setBytes(&guarded,length:4,index:5)
      dispatch(e, target)
      e.endEncoding()
      target.guides.swapAt(0,1)
      target.historyGI.swapAt(0, 1)
    }
    target.lightView = u
    target.lightTick = tick
    target.lightRoute = camera.route
  }
  func filterIndirect(_ cmd: MTLCommandBuffer, _ target: Surface) {
    let f = cmd.makeComputeCommandEncoder()!
    f.setComputePipelineState(compute["filterValley"]!)
    f.setTextures([target.historyGI[0],target.filteredGI],range: 0..<2)
    dispatch(f, target)
    f.endEncoding()
  }
}
