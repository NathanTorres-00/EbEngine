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
