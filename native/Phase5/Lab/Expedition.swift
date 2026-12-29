import Foundation
import simd

@_silgen_name("groundY") func groundY(_ x: Float, _ z: Float) -> Float
let weather = min(7, max(0, Int(ProcessInfo.processInfo.environment["EB_WEATHER"] ?? "0") ?? 0))
let suns = [
  V(-0.65, 0.36, 0.61), V(-0.25, 1, 0.12), V(-0.51, 0.16, 0.85), V(-0.4, 0.65, 0.3),
  V(-0.6, 0.48, 0.35), V(-0.38, 0.36, 0.8), V(-0.52, 0.42, 0.56), V(-0.71, 0.45, 0.51),
]
let trails = ["River", "Falls", "Rain", "Flock", "Trout"]
func expedition(_ shot: Int, _ frame: Int) -> Camera {
  let t = Float(frame) / 47
  var c = Camera(time: Float(frame) / 24)
  c.route = shot
  c.aperture = 0.003
  c.focus = 4
  c.lens = 2.05
  switch shot {
  case 0:
    c.origin = V(-0.3 + 4.3 * t, 0.97 - 0.48 * t, 0.1 + 3.8 * t)
    c.look = V(4.5 + 1.6 * t, 0.03, 5 + 3.5 * t)
  case 1:
    let a = min(1, max(0, (t - 0.46) * 3.7))
    let y = 1.45 - 2.02 * a * a * (3 - 2 * a)
    c.origin = V(6.78 + 0.34 * t, y, 7.1 + 3.24 * t)
    c.look = V(7.1, y + 0.2 - 0.34 * t, 14)
    c.lens = 1.84
  case 2:
    c.origin = V(2 + t, 1.7, 1 + 1.1 * t)
    c.look = V(6.3, 0.53, 9)
  case 3:
    c.origin = V(-6 + 6 * t, 11.65 + 5 * t, -2 + 1.6 * t)
    c.look = V(-4.5 + 10 * t, 12.9 + 4.4 * t, 6)
    c.focus = 11
    c.lens = 2.55
  default:
    c.origin = V(6.41 + 0.13 * t, -0.28, 9.89 + 0.58 * t)
    c.look = V(8.08 + 0.28 * t, -0.39, 10.45 + 0.64 * t)
    c.focus = 1.64
    c.lens = 1.98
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
