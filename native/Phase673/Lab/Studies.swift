import Foundation
import MetalKit

func study(_ r: Renderer, _ width: Int, _ samples: Int, _ stages: [Int]) throws {
  let target = Surface(r.gpu, width, width * 9 / 16)
  try r.prepare()
  for mode in stages {
    let id = "s\(mode)-\(width)-\(samples)"
    r.mode = mode
    _ = try r.render(target, Camera(), samples: samples)
    var frames = [Double]()
    var png = [Double]()
    var wall = [Double]()
    for i in 0..<9 {
      let t = uptimeSeconds()
      frames.append(try r.render(target, cameraAt(i * 14), samples: samples))
      wall.append((uptimeSeconds() - t) * 1000)
    }
    for _ in 0..<3 {
      try autoreleasepool {
        let t = uptimeSeconds()
        _ = try r.render(target, Camera(), samples: samples)
        try target.save(path(id + ".png"))
        png.append(uptimeSeconds() - t)
      }
    }
    r.trace = true
    _ = try r.render(target, Camera(), samples: samples)
    r.trace = false
    try writeJSON(
      [
        "mode": mode, "width": width, "samples": samples, "gpu": stats(frames), "raw": frames,
        "wall": stats(wall), "png": png, "memory": memory(),
        "metalBytes": r.gpu.currentAllocatedSize, "bake": r.transport!.metrics, "passes": r.times,
      ] as [String: Any], id + ".json")
    print(id, stats(frames), png)
    fflush(stdout)
  }
}

let profile = Int(ProcessInfo.processInfo.environment["EB_SCENE"] ?? "12") ?? 12
let frameNames = ["bend", "stone", "crown", "bank"]
let shots = [
  Camera(), Camera(angle: 0.09, height: 0.63, distance: 2.02, aim: 0.48, offset: -1.13),
  Camera(angle: 0.16, height: 3.9, distance: 5.1, aim: 5.3, offset: 0),
  Camera(angle: -0.26, height: 0.58, distance: 3.25, aim: 0.52, offset: 1.67),
]
func gate(_ r: Renderer, _ width: Int, _ spp: Int) throws {
  let canvas = Surface(r.gpu, width, width * 9 / 16)
  try r.prepare()
  var log = [String: Any]()
  for i in shots.indices {
    let name = frameNames[i]
    var raw = [Double]()
    _ = try r.render(canvas, shots[i], samples: spp)
    for j in 0..<9 {
      var c = shots[i]
      c.angle += Float(j - 4) * 0.014
      raw.append(try r.render(canvas, c, samples: spp))
    }
    let t = uptimeSeconds()
    _ = try r.render(canvas, shots[i], samples: spp)
    try canvas.save(path("g\(profile)-\(name).png"))
    log[name] =
      ["gpu": stats(raw), "raw": raw, "imageSeconds": uptimeSeconds() - t] as [String: Any]
    print(name, stats(raw))
    fflush(stdout)
  }
  log["scene"] =
    [
      "width": width, "spp": spp, "triangles": r.count / 3, "memory": memory(),
      "metal": r.gpu.currentAllocatedSize, "bake": r.transport!.metrics,
    ] as [String: Any]
  try writeJSON(log, "g\(profile).json")
}
