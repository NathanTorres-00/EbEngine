import Foundation
import simd

@_silgen_name("groundY") func groundY(_ x: Float, _ z: Float) -> Float
let weather = min(7, max(0, Int(ProcessInfo.processInfo.environment["EB_WEATHER"] ?? "0") ?? 0))
let suns = [
  V(-0.65, 0.36, 0.61), V(-0.25, 1, 0.12), V(-0.51, 0.16, 0.85), V(-0.4, 0.65, 0.3),
  V(-0.6, 0.48, 0.35), V(-0.38, 0.36, 0.8), V(-0.52, 0.42, 0.56), V(-0.71, 0.45, 0.51),
]
let trails = ["Aerial", "Forest", "Macro"]
func expedition(_ shot: Int, _ frame: Int) -> Camera {
  let t = Float(frame) / 47
  var c = Camera(time: Float(frame) / 24)
  if shot == 0 {
    c.origin = V(-8 + 5 * t, 22 - 8 * t, -19 + 14 * t)
    c.look = V(3 + 2 * t, 17, 43 + 10 * t)
    c.lens = 2.1
    c.focus = 64
    c.aperture = 0
  } else if shot == 1 {
    c.origin = V(-12 + 0.45 * sin(t * 3), 6.8 + 0.65 * t, 5 + 7 * t)
    c.look = V(-9, 6.3, 24 + 5 * t)
    c.lens = 2.18
    c.focus = 11
    c.aperture = 0.009
  } else {
    let y = groundY(-6, 0)
    c.origin = V(-6.14 + 0.28 * t, y + 0.39 + 0.09 * t, -0.74 + 0.08 * t)
    c.look = V(-5.95 + 0.06 * t, y + 0.46, 0.07)
    c.lens = 2.45
    c.focus = 0.75 - 0.08 * t + 0.17 * pow(t, 4)
    c.aperture = 0.012
  }
  return c
}
func sequenceTest(_ r: Renderer, _ w: Int, _ spp: Int) throws {
  let target = Surface(r.gpu, w, w * 9 / 16)
  try r.prepare()
  let name = "s\(profile)-w\(weather)"
  var results: [String: Any] = [
    "device": r.gpu.name, "width": w, "samples": spp, "stage": profile, "weather": weather,
    "triangles": r.count / 3, "bake": r.transport!.metrics,
  ]
  for k in trails.indices {
    var times = [Double]()
    let first = expedition(k, 22)
    _ = try r.render(target, first, samples: spp)
    let reference = target.pixels()
    try target.save(path(name + "-" + trails[k] + ".png"))
    for i in 0..<9 { times.append(try r.render(target, expedition(k, 4 + i * 5), samples: spp)) }
    _ = try r.render(target, first, samples: spp)
    results[trails[k]] =
      ["gpu": stats(times), "trace": times, "replay": reference == target.pixels()] as [String: Any]
    print(trails[k], stats(times))
    fflush(stdout)
  }
  results["metalBytes"] = r.gpu.currentAllocatedSize
  results["memory"] = memory()
  try writeJSON(results, name + ".json")
}
