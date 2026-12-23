import Foundation
import MetalFX

func film(_ r: Renderer, study: Bool) throws {
  let env = ProcessInfo.processInfo.environment
  let shot = Int(env["EB_SHOT"] ?? "0")!
  let samples = Int(env["EB_SAMPLES"] ?? "8")!
  let shift = Float(env["EB_SHIFT"] ?? "0")!
  let scaled = env["EB_SCALE"] == "1"
  r.mode = 6
  let large = Surface(r.gpu, 3840, 2160)
  var hd: Surface?
  var fx: MTLFXSpatialScaler?
  var out: MTLTexture?
  if scaled || optimization < 2 {
    guard MTLFXSpatialScalerDescriptor.supportsDevice(r.gpu) else { fail("MetalFX unavailable") }
    let d = MTLFXSpatialScalerDescriptor()
    d.inputWidth = 2560
    d.inputHeight = 1440
    d.outputWidth = 3840
    d.outputHeight = 2160
    d.colorTextureFormat = .bgra8Unorm
    d.outputTextureFormat = .bgra8Unorm
    d.colorProcessingMode = .perceptual
    guard let scaler = d.makeSpatialScaler(device: r.gpu) else { fail("MetalFX initialization failed") }
    hd = Surface(r.gpu, 2560, 1440)
    let format = MTLTextureDescriptor.texture2DDescriptor(
      pixelFormat: .bgra8Unorm, width: 3840, height: 2160, mipmapped: false)
    format.storageMode = .private
    format.usage = scaler.outputTextureUsage.union([.shaderRead, .shaderWrite])
    out = r.gpu.makeTexture(descriptor: format)!
    scaler.colorTexture = hd!.output
    scaler.outputTexture = out
    fx = scaler
  }
  r.linearReadback = optimization >= 4 && !scaled && !study
  func frame(_ i: Int, _ j: Int, _ spatial: Bool, _ spp: Int) throws -> Double {
    var c = expedition(i, j)
    c.origin!.x += shift
    var gpu = try r.render(spatial ? hd! : large, c, samples: spp)
    if spatial {
      let cmd = r.queue.makeCommandBuffer()!
      fx!.encode(commandBuffer: cmd)
      let copy = cmd.makeBlitCommandEncoder()!
      copy.copy(from: out!, to: large.output)
      copy.endEncoding()
      try r.submit(cmd, "scale")
      gpu += r.times["scale"]!
    }
    return gpu
  }
  if study && env["EB_SCREEN"] == "1" {
    try r.prepare()
    if env["EB_SNAPSHOT"] == "1" {
      let url = URL(fileURLWithPath:"vertices.bin")
      try Data(bytesNoCopy:r.mesh.contents(),count:r.count*32,deallocator:.none).write(to:url,options:.withoutOverwriting)
      try Data(bytesNoCopy:r.normals.contents(),count:r.normals.length,deallocator:.none).write(to:URL(fileURLWithPath:"normals.bin"),options:.withoutOverwriting)
    }
    let counts = env["EB_COUNTS"]!.split(separator:",").map { Int($0)! }
    var records = [[String:Any]]()
    let points = [146,96,96,96,96,96,84,60,155]
    let wanted = Set((env["EB_POINTS"] ?? "").split(separator:",").compactMap { Int($0) })
    r.linearReadback = optimization >= 4
    for rep in 0..<Int(env["EB_REPS"] ?? "3")! {
      for id in points.indices where wanted.isEmpty || wanted.contains(id) {
        let shotID = id == 8 ? 5 : id
        r.trace = env["EB_TRACE"] == "1"
        let t = uptimeSeconds()
        let gpu = try frame(shotID, points[id],false,counts[shotID])
        let a = uptimeSeconds()
        if !r.linearReadback { _ = large.pixels() }
        let end = uptimeSeconds()
        records.append(["point":id,"rep":rep,"gpu":gpu,"passes":r.times,
                        "transient":large.depth.storageMode == .memoryless,"surfaces":large.frameBytes,
                        "submissions":r.submissions,"peakPending":r.peakPending,"builds":r.planBuilds,
                        "wall":(end-t)*1000,"read":(end-a)*1000,
                        "metal":r.gpu.currentAllocatedSize,"spp":counts[shotID]])
        if rep == 0 {
          if large.diagnostic {
            var values = [UInt16](repeating:0,count:large.w*large.h*4)
            values.withUnsafeMutableBytes { ptr in
              large.sum.getBytes(ptr.baseAddress!,bytesPerRow:large.w*8,from:MTLRegionMake2D(0,0,large.w,large.h),mipmapLevel:0)
            }
            try values.withUnsafeBytes { try Data($0).write(to:URL(fileURLWithPath:"linear-\(id).f16")) }
          }
          try writeJSON(SceneContract.snapshot(expedition(shotID,points[id]), sampleCount:counts[shotID],w:large.w,h:large.h),"scene-\(id).json")
          if r.linearReadback {
            precondition(large.pixels() == Data(bytes:large.destination.contents(),count: large.w*large.h*4))
          }
          try writeJSON(r.lastPlan!.report,"graph-"+String(id)+".json")
          try large.save(path("shot-"+String(id)+".png"))
        }
      }
      try writeJSON(records,"screen.json")
      print("screen",optimization,rep,uptimeSeconds()-start)
      fflush(stdout)
    }
    return
  }
  if study {
    var records = [[String:Any]]()
    try r.prepare()
    let counts=env["EB_COUNTS"]!.split(separator:",").map{Int($0)!}
    for i in trails.indices {
      let j=[146,96,96,96,96,96,84,60][i]
      for rep in 0..<3 {
        for pass in 0..<2 {
        r.usePaths = (pass+rep)%2==0
        let t=uptimeSeconds()
        let gpu=try frame(i,j,false,counts[i])
        let ms=(uptimeSeconds()-t)*1000
        records.append(["paths":r.usePaths,"shot":i,"samples":counts[i],"gpu":gpu,"ms":ms])
        if rep==0 {try large.save(path((r.usePaths ? "shot-" : "off-")+String(i)+".png"))}
        }
      }
      r.usePaths = true
      if i==5 {
        _ = try frame(i,155,false,counts[i])
        try large.save(path("shot-8.png"))
      }
      try writeJSON(records,"study.json")
      print(i,counts[i],records.last!["ms"]!)
      fflush(stdout)
    }
    return
  }
  let encoder = Process()
  let input = Pipe()
  encoder.executableURL = URL(fileURLWithPath: "/usr/bin/env")
  encoder.arguments = [
    "ffmpeg", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgra", "-s", "3840x2160",
    "-r", "24", "-i", "-", "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p",
    "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-c:v",
    "h264_videotoolbox", "-b:v", "130000000", "-bf", "0", "take.mp4",
  ]
  encoder.standardInput = input
  let bytes = large.w * large.h * 4
  let sink = architecture >= 3 && r.linearReadback
    ? try FilmSink(r.gpu,input.fileHandleForWriting,bytes:bytes) : nil
  try encoder.run()
  defer {
    if encoder.isRunning {
      _ = try? sink?.drain()
      try? input.fileHandleForWriting.close()
      encoder.waitUntilExit()
    }
  }
  let ready = uptimeSeconds()
  var frames = [[String: Any]]()
  let limit = Int(env["EB_CLIP"] ?? "0") ?? 0
  let count = limit > 0 ? min(limit,length(shot)) : length(shot)
  let first = limit > 0 ? min(length(shot)-count,max(0,Int(env["EB_START"] ?? "") ?? (length(shot)-count)/2)) : 0
  for j in 0..<count {
    try autoreleasepool {
      r.waitMS = 0
      let t = uptimeSeconds()
      large.leasedOutput = sink?.acquire(j)
      let lease = uptimeSeconds()
      r.nextCamera = architecture >= 5 && j+1 < count ? expedition(shot,j+first+1) : nil
      let gpu = try frame(shot, j+first, scaled, samples)
      let a = uptimeSeconds()
      if large.diagnostic {
        let g = large.guides[0]
        try Data(bytesNoCopy:g.contents(),count:g.length,deallocator:.none).write(to:URL(fileURLWithPath:"guide-\(j).bin"))
      }
      let b: Double
      if let sink = sink {
        b = uptimeSeconds()
        sink.enqueue(j,bytes:bytes)
      } else {
        let data = r.linearReadback
          ? Data(bytesNoCopy:large.destination.contents(),count:bytes,deallocator:.none)
          : large.pixels()
        b = uptimeSeconds()
        try input.fileHandleForWriting.write(contentsOf:data)
      }
      let end = uptimeSeconds()
      var row = memory()
      let invalid = r.invalidLinear.contents().load(as:UInt32.self)
      if invalid != 0 { fail("Non-finite linear samples before display") }
      row["invalidLinear"] = invalid
      row["index"] = cuts[shot] + j + first
      row["slotWait"] = (lease-t)*1000
      row["submissions"] = r.submissions
      row["peakPending"] = r.peakPending
      row["planBuilds"] = r.planBuilds
      row["gpuSum"] = r.times.values.reduce(0,+)
      row["gpu"] = gpu
      row["wait"] = r.waitMS
      row["render"] = (a - lease) * 1000
      row["read"] = (b - a) * 1000
      row["pipe"] = (end - b) * 1000
      row["ms"] = (end - t) * 1000
      row["metal"] = r.gpu.currentAllocatedSize
      frames.append(row)
    }
    if j % 24 == 23 {
      print(shot, j + 1, uptimeSeconds() - start)
      fflush(stdout)
    }
  }
  let drain = uptimeSeconds()
  if let sink = sink {
    let durations = try sink.drain()
    for i in frames.indices {
      frames[i]["enqueue"] = frames[i]["pipe"]
      frames[i]["pipe"] = durations[i]
    }
  }
  try input.fileHandleForWriting.close()
  encoder.waitUntilExit()
  guard encoder.terminationStatus == 0 else { fail("Encoder failed") }
  try writeJSON(
    [
      "frames": frames, "ready": ready - start,
      "preparedHits":r.preparedHits,"animationBytes":r.animationBytes,
      "architecture":architecture,"surfaceBytes":large.frameBytes,
      "outputSlots":sink == nil ? 1 : 2,"writerBytes":sink?.allocatedBytes ?? (r.linearReadback ? large.readback.allocatedSize : 0),
      "memoryless":large.depth.storageMode == .memoryless, "batch":r.policy.batch,"limit":r.policy.limit, "close": uptimeSeconds() - drain,
      "device": r.gpu.name, "shot": shot, "spp": samples, "scaled": scaled, "shift": shift,
    ], "take.json")
}
