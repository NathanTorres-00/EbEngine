import Foundation
import MetalFX

func film(_ r: Renderer, study: Bool) throws {
  let env = ProcessInfo.processInfo.environment
  let shot = Int(env["EB_SHOT"] ?? "0")!
  let samples = Int(env["EB_SAMPLES"] ?? "8")!
  let shift = Float(env["EB_SHIFT"] ?? "0")!
  let scaled = env["EB_SCALE"] == "1"
  r.mode = 6
  guard MTLFXSpatialScalerDescriptor.supportsDevice(r.gpu) else { fail("MetalFX unavailable") }
  let d = MTLFXSpatialScalerDescriptor()
  d.inputWidth = 2560
  d.inputHeight = 1440
  d.outputWidth = 3840
  d.outputHeight = 2160
  d.colorTextureFormat = .bgra8Unorm
  d.outputTextureFormat = .bgra8Unorm
  d.colorProcessingMode = .perceptual
  guard let fx = d.makeSpatialScaler(device: r.gpu) else { fail("MetalFX initialization failed") }
  let hd = Surface(r.gpu, 2560, 1440)
  let large = Surface(r.gpu, 3840, 2160)
  let format = MTLTextureDescriptor.texture2DDescriptor(
    pixelFormat: .bgra8Unorm, width: 3840, height: 2160, mipmapped: false)
  format.storageMode = .private
  format.usage = fx.outputTextureUsage.union([.shaderRead, .shaderWrite])
  let out = r.gpu.makeTexture(descriptor: format)!
  fx.colorTexture = hd.output
  fx.outputTexture = out
  func frame(_ i: Int, _ j: Int, _ spatial: Bool, _ spp: Int) throws -> Double {
    var c = expedition(i, j)
    c.origin!.x += shift
    var gpu = try r.render(spatial ? hd : large, c, samples: spp)
    if spatial {
      let cmd = r.queue.makeCommandBuffer()!
      fx.encode(commandBuffer: cmd)
      let copy = cmd.makeBlitCommandEncoder()!
      copy.copy(from: out, to: large.output)
      copy.endEncoding()
      try r.submit(cmd, "scale")
      gpu += r.times["scale"]!
    }
    return gpu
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
  try encoder.run()
  let ready = uptimeSeconds()
  var frames = [[String: Any]]()
  for j in 0..<length(shot) {
    try autoreleasepool {
      r.waitMS = 0
      let t = uptimeSeconds()
      let gpu = try frame(shot, j, scaled, samples)
      let a = uptimeSeconds()
      let data = large.pixels()
      let b = uptimeSeconds()
      try input.fileHandleForWriting.write(contentsOf: data)
      let end = uptimeSeconds()
      var row = memory()
      row["index"] = cuts[shot] + j
      row["gpu"] = gpu
      row["wait"] = r.waitMS
      row["render"] = (a - t) * 1000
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
  try input.fileHandleForWriting.close()
  encoder.waitUntilExit()
  guard encoder.terminationStatus == 0 else { fail("Encoder failed") }
  try writeJSON(
    [
      "frames": frames, "ready": ready - start, "close": uptimeSeconds() - drain,
      "device": r.gpu.name, "shot": shot, "spp": samples, "scaled": scaled, "shift": shift,
    ], "take.json")
}
