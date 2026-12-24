import Foundation
import simd

@_silgen_name("groundY") func groundY(_ x: Float, _ z: Float) -> Float
let weather = min(7, max(0, Int(ProcessInfo.processInfo.environment["EB_WEATHER"] ?? "0") ?? 0))
let suns = [
  V(-0.65, 0.36, 0.61), V(-0.25, 1, 0.12), V(-0.51, 0.16, 0.85), V(-0.4, 0.65, 0.3),
  V(-0.6, 0.48, 0.35), V(-0.38, 0.36, 0.8), V(-0.52, 0.42, 0.56), V(-0.71, 0.45, 0.51),
]
let trails = ["Cloud", "Canopy", "Branches", "Dew", "River", "Dive", "Flight", "Sunset"]
let cuts = [0, 192, 384, 576, 768, 960, 1152, 1320, 1440]
func length(_ shot: Int) -> Int { cuts[shot + 1] - cuts[shot] }
func expedition(_ shot: Int, _ frame: Int) -> Camera {
  let t = Float(frame) / Float(length(shot) - 1)
  var c = Camera(route: 10 + shot, time: Float(cuts[shot] + frame) / 24)
  c.lens = 2.05
  c.aperture = 0
  c.focus = 64
  switch shot {
  case 0:
    c.origin = V(-19 + 11 * t, 46 - 24 * t, -35 + 16 * t)
    c.look = V(4, 6 + 9 * t, 39 + 4 * t)
  case 1:
    c.origin = V(-8 - 4 * t, 19 - 8 * t, -15 + 19 * t)
    c.look = V(-5, 7, 29)
  case 2:
    c.origin = V(-12 + 0.45 * sin(t * 3), 6.8 + 0.65 * t, 5 + 7 * t)
    c.look = V(-9, 6.3, 24 + 5 * t)
    c.lens = 2.18
    c.focus = 11
    c.aperture = 0.009
  case 3:
    let y = groundY(-6, 0)
    c.origin = V(-6.14 + 0.28 * t, y + 0.39 + 0.09 * t, -0.74 + 0.08 * t)
    c.look = V(-5.95 + 0.06 * t, y + 0.46, 0.07)
    c.lens = 2.45
    c.focus = 0.57 + 0.34 * t * t * (3 - 2 * t)
    c.aperture = 0.008
  case 4:
    c.origin = V(-0.3 + 4.3 * t, 0.97 - 0.48 * t, 0.1 + 3.8 * t)
    c.look = V(4.5 + 1.6 * t, 0.03, 5 + 3.5 * t)
  case 5:
    let a = min(1, max(0, (t - 0.46) * 3.7))
    let y = 1.45 - 2.02 * a * a * (3 - 2 * a)
    c.origin = V(7.09 + 0.34 * t, y, 7.1 + 3.24 * t)
    c.look = V(7.1, y + 0.2 - 0.34 * t, 14)
    c.lens = 1.84
  case 6:
    c.origin = V(-6 + 6 * t, 11.65 + 5 * t, -2 + 1.6 * t)
    c.look = V(-4.5 + 10 * t, 12.9 + 4.4 * t, 6)
    c.lens = 2.55
  default:
    c.origin = V(-2 - 8 * t, 12 + 12 * t, -7 - 15 * t)
    c.look = V(4, 15, 47)
    c.lens = 2.2 - 0.35 * t
  }
  // Isolated review cameras. Keep the production route, clock and film cuts.
  if ProcessInfo.processInfo.environment["EB_INSERT"]=="1" {
    switch shot {
    case 2:
      let z:Float=11.5+2*t
      c.origin=V(-10,groundY(-10,z)+0.42,z)
      c.look=V(-9.5,groundY(-9.5,z+2)+0.28,z+2)
      c.lens=1.65
      c.focus=1.65
    case 3:
      c.lens=4.0
      c.focus=0.57+0.34*min(1,max(0,(t-0.44)*8.3))
    case 4:
      c.origin=V(3.1+t,0.44,3.94)
      c.look=V(3.98,0.16,5.25)
      c.lens=2.65
    case 5:
      if frame<120 {
        c.origin=V(6.6+t,1.45,13.86)
        c.look=V(7.2,1.0,10.8)
        c.lens=1.35
      } else {
        c.origin=V(7.1,-0.49,9.3+t)
        c.look=V(7.7,-0.45,12)
        c.lens=2.5
      }
    default: break
    }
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
