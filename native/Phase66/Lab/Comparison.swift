import Foundation
import MetalFX

// Matched camera samples, rotated order, two costs plus native versus spatial reconstruction.
func compareMotion(_ r: Renderer, samples: Int) throws {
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
  try r.prepare()
  var traces = [String: [Double]]()
  var wall = [String: [Double]]()
  let labels = ["base", "bounce", "optics", "mist", "lens", "direct", "fast", "scaled"]
  let endpoints = [
    0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100, 105, 110,
    115,
  ]
  for i in -1..<endpoints.count {
    let c = i < 0 ? Camera() : cameraAt(endpoints[i])
    for j in 0..<labels.count {
      let index = (j + max(0, i)) % labels.count
      let tag = labels[index]
      r.mode = index == 7 ? 6 : index
      let start = uptimeSeconds()
      var gpu = try r.render(index == 7 ? hd : large, c, samples: samples)
      if index == 7 {
        let cmd = r.queue.makeCommandBuffer()!
        fx.encode(commandBuffer: cmd)
        let copy = cmd.makeBlitCommandEncoder()!
        copy.copy(from: out, to: large.output)
        copy.endEncoding()
        try r.submit(cmd, "scale")
        gpu += r.times["scale"]!
      }
      let elapsed = (uptimeSeconds() - start) * 1000
      if i >= 0 {
        traces[tag, default: []].append(gpu)
        wall[tag, default: []].append(elapsed)
      }
      if i == -1 { try large.save(path(tag + ".png")) }
      if i >= 0 && [0, 4, 6, 7].contains(index) {
        try autoreleasepool { try large.pixels().write(to: path("\(tag)-\(i).bgra")) }
      }
    }
    print("comparison", i)
    fflush(stdout)
  }
  var report = [String: Any]()
  for key in labels {
    report[key] =
      ["gpu": stats(traces[key]!), "wall": stats(wall[key]!), "frames": traces[key]!]
      as [String: Any]
  }
  report["configuration"] =
    [
      "samples": samples, "frames": endpoints, "memory": memory(), "bake": r.transport!.metrics,
      "metalBytes": r.gpu.currentAllocatedSize,
    ] as [String: Any]
  try writeJSON(report, "motion-\(samples).json")
}
