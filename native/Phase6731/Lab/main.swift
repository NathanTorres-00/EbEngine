import AppKit
import MetalKit

let args = Array(CommandLine.arguments.dropFirst())
let start = uptimeSeconds()
let output = URL(fileURLWithPath: FileManager.default.currentDirectoryPath, isDirectory: true)
func path(_ f: String) -> URL { output.appendingPathComponent(f) }
func fail(_ text: String) -> Never {
  FileHandle.standardError.write(Data((text + "\n").utf8))
  exit(1)
}
func number(_ i: Int, _ fallback: Int, _ range: ClosedRange<Int>) -> Int {
  if args.count <= i { return fallback }
  guard let n = Int(args[i]), range.contains(n) else { fail("Expected integer in \(range)") }
  return n
}
func writeJSON(_ value: Any, _ name: String) throws {
  try JSONSerialization.data(withJSONObject: value, options: [.prettyPrinted, .sortedKeys]).write(
    to: path(name), options: .atomic)
}
func cameraAt(_ i: Int) -> Camera {
  let t = Float(i) / 24
  return Camera(
    angle: -0.15 + 0.31 * t / 5, height: 0.80 + 0.09 * sin(t * 0.79), distance: 4.25 - 0.12 * t,
    aim: 0.47, time: t)
}
func stats(_ values: [Double]) -> [String: Double] {
  let list = values.sorted()
  func pct(_ f: Double) -> Double { list[max(0, Int(ceil(Double(list.count) * f)) - 1)] }
  return [
    "p50": pct(0.5), "p95": pct(0.95), "max": list.last!,
    "average": values.reduce(0, +) / Double(list.count),
  ]
}
func memory() -> [String: Any] {
  var usage = rusage()
  getrusage(RUSAGE_SELF, &usage)
  return [
    "peakRSSBytes": usage.ru_maxrss, "thermalState": ProcessInfo.processInfo.thermalState.rawValue,
  ]
}
func benchmark(_ r: Renderer) throws {
  var results = [[String: Any]]()
  for (width, samples, count) in [
    (1280, 1, 30), (1920, 1, 30), (3840, 1, 24), (3840, 4, 12), (3840, 8, 9), (3840, 16, 6),
  ] {
    try autoreleasepool {
      let surface = Surface(r.gpu, width, width * 9 / 16)
      _ = try r.render(surface, Camera(), samples: samples)
      var frames = [Double]()
      var wall = [Double]()
      var png = [Double]()
      for i in 0..<count {
        let t = uptimeSeconds()
        frames.append(try r.render(surface, cameraAt(i * 120 / count), samples: samples))
        wall.append((uptimeSeconds() - t) * 1000)
      }
      for _ in 0..<3 {
        try autoreleasepool {
          let t = uptimeSeconds()
          _ = try r.render(surface, Camera(), samples: samples)
          try surface.save(path("bend-\(width)-\(samples).png"))
          png.append(uptimeSeconds() - t)
        }
      }
      r.trace = true
      _ = try r.render(surface, Camera(), samples: samples)
      r.trace = false
      let row: [String: Any] = [
        "width": width, "samples": samples, "frames": frames, "gpuMS": stats(frames),
        "wallMS": stats(wall), "wallSamples": wall, "pngSeconds": png, "serialPassMS": r.times,
        "metalBytes": r.gpu.currentAllocatedSize, "memory": memory(),
      ]
      results.append(row)
      print(width, samples, stats(frames), png)
      try writeJSON(results, "sweep.json")
    }
  }
}
func movie(_ r: Renderer, _ width: Int, _ samples: Int) throws {
  let t = uptimeSeconds()
  let target = Surface(r.gpu, width, width * 9 / 16)
  let canopy = args.first == "canopy"
  let travel = args.first == "travel"
  let route = number(4, 0, 0...4)
  let name =
    travel
    ? "s\(profile)-w\(weather)-\(trails[route])"
    : canopy ? "canopy-\(profile)" : profile == 3 ? "legacy" : "orbit-\(width)"
  func pose(_ i: Int) -> Camera {
    if travel { return expedition(route, i) }
    if profile == 3 { return Camera(time: Float(i) / 24, poseIndex: i) }
    if !canopy { return cameraAt(i) }
    let u = Float(i) / 119
    return Camera(
      angle: 0.16 - 0.31 * u, height: 3.9 + 5.8 * u, distance: 5.1 - 4 * u, aim: 5.3 + 4.12 * u,
      offset: 1.6 * sin(u * 3.14), time: Float(i) / 24)
  }
  let encoder = Process()
  let input = Pipe()
  encoder.executableURL = URL(fileURLWithPath: "/usr/bin/env")
  encoder.arguments = [
    "ffmpeg", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgra", "-s",
    "\(target.w)x\(target.h)", "-r", "24", "-i", "-", "-c:v", "h264_videotoolbox", "-b:v",
    width == 3840 ? "65000000" : "24000000", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
    "\(name).mp4",
  ]
  encoder.standardInput = input
  try encoder.run()
  var frames = [Double]()
  var wall = [Double]()
  for i in 0..<(travel ? 48 : profile == 3 ? 384 : 120) {
    try autoreleasepool {
      let frameStart = uptimeSeconds()
      frames.append(try r.render(target, pose(i), samples: samples))
      try input.fileHandleForWriting.write(contentsOf: target.pixels())
      wall.append((uptimeSeconds() - frameStart) * 1000)
    }
    if i % 24 == 23 {
      print(i + 1, uptimeSeconds() - t)
      fflush(stdout)
    }
  }
  try input.fileHandleForWriting.close()
  encoder.waitUntilExit()
  guard encoder.terminationStatus == 0 else { fail("Encoder failed") }
  let report: [String: Any] = [
    "scene": profile, "triangles": r.count / 3, "culling": r.visibilityMode, "mode": r.mode,
    "bake": r.transport!.metrics,
    "width": width, "samples": samples, "fps": 24, "frames": frames, "gpuMS": stats(frames),
    "wallMS": stats(wall), "wallSamples": wall, "exportSeconds": uptimeSeconds() - t,
    "processSeconds": uptimeSeconds() - start, "memory": memory(),
    "metalBytes": r.gpu.currentAllocatedSize,
  ]
  print(report["exportSeconds"]!, stats(frames))
  try writeJSON(report, "\(name).json")
}
func dual(_ r: Renderer) throws {
  let a = Surface(r.gpu, 1920, 1080)
  let b = Surface(r.gpu, 1280, 720)
  var frames = [Double]()
  var wall = [Double]()
  for i in 0..<120 {
    let first = cameraAt(i)
    var other = first
    other.angle = 0.23
    other.height = 0.43
    other.distance = 3.2
    other.aim = 0.35
    let t = uptimeSeconds()
    let firstMS = try r.render(a, first)
    let otherMS = try r.render(b, other)
    wall.append((uptimeSeconds() - t) * 1000)
    frames.append(firstMS + otherMS)
    if i == 60 {
      let before = b.pixels()
      try a.save(path("viewA.png"))
      try b.save(path("viewB.png"))
      let different = Surface(r.gpu, 640, 360)
      _ = try r.render(different, cameraAt(0))
      guard before == b.pixels() else { fail("View overwritten") }
      _ = try r.render(b, other)
      guard before == b.pixels() else { fail("Clock drift") }
    }
  }
  print("Dual", stats(frames), stats(wall))
  try writeJSON(
    [
      "frames": frames, "gpuMS": stats(frames), "wallMS": stats(wall), "wallSamples": wall,
      "memory": memory(), "independentReplay": true, "metalBytes": r.gpu.currentAllocatedSize,
    ] as [String: Any], "dual.json")
}

do {
  if args.first == "empty" {
    let gpu = MTLCreateSystemDefaultDevice()!
    let surface = Surface(gpu, 1920, 1080)
    let queue = gpu.makeCommandQueue()!
    let cmd = queue.makeCommandBuffer()!
    let pass = MTLRenderPassDescriptor()
    pass.colorAttachments[0].texture = surface.output
    pass.colorAttachments[0].loadAction = .clear
    pass.colorAttachments[0].storeAction = .store
    cmd.makeRenderCommandEncoder(descriptor: pass)!.endEncoding()
    cmd.commit()
    cmd.waitUntilCompleted()
    if let error = cmd.error { throw error }
    try withExtendedLifetime(surface) {
      try writeJSON(
        ["metalBytes": gpu.currentAllocatedSize, "memory": memory(), "device": gpu.name]
          as [String: Any], "empty.json")
    }
    exit(0)
  }
  let r = try Renderer()
  r.visibilityMode = Int(ProcessInfo.processInfo.environment["EB_CULL"] ?? "1") ?? 1

  let boot: [String: Any] = [
    "device": r.gpu.name, "triangles": r.count / 3, "readySeconds": uptimeSeconds() - start,
    "shadowMS": r.times["shadow"]!, "metalBytes": r.gpu.currentAllocatedSize, "memory": memory(),
  ]
  print(boot)
  let width = number(1, 1920, 320...4096)
  let samples = number(2, 1, 1...((args.first == "path" || args.first == "valleypath") ? 2048 : 64))
  r.mode = number(3, 3, 0...6)
  switch args.first ?? "lab" {
  case "film", "study6": try film(r, study: args.first == "study6")
  case "materials": try materialChecks(r)
  case "scout":
    r.mode = 6
    let target = Surface(r.gpu, 960, 540)
    for i in trails.indices {
      for j in [0, length(i) / 2, length(i) - 1] {
        _ = try r.render(target, expedition(i, j), samples: 2)
        try target.save(path(String(format: "scout-%d-%03d.png", i, j)))
      }
    }
  case "lab", "smoke": launchLab(r)
  case "cull": try testVisibility(r, width, samples)
  case "quarry": try quarryStudy(r, width)
  case "gate": try gate(r, width, samples)
  case "compare": try compareMotion(r, samples: samples)
  case "valleypath":
    let env=ProcessInfo.processInfo.environment
    let shot=Int(env["EB_PATH_SHOT"]!)!, frame=Int(env["EB_PATH_FRAME"]!)!
    let camera=expedition(shot, frame)
    try writeJSON(SceneContract.snapshot(camera,sampleCount:samples,w:width,h:width*9/16),"camera.json")
    if let n=Int(env["EB_SUSTAIN"] ?? "0"), n>0 {
      let canvas=Surface(r.gpu,width,width*9/16)
      var rows=[[String:Any]]()
      for i in 0..<n {
        try autoreleasepool {
          let start=uptimeSeconds()
          try r.pathStudy(width,1,kind:0,camera:expedition(shot,frame+i),target:canvas)
          rows.append(["frame":frame+i,"gpuMS":r.times["path"]!,"wall":uptimeSeconds()-start,
                       "metalBytes":r.gpu.currentAllocatedSize,"thermal":ProcessInfo.processInfo.thermalState.rawValue])
          if (i+1)%12==0 || i+1==n {try writeJSON(rows,"sustain.json")}
          if i==0 || i==n-1 {try canvas.save(path("check-\(i).png"))}
        }
      }
    } else {try r.pathStudy(width,samples,kind:number(3,0,0...2),camera:camera)}
  case "path": try r.pathStudy(width, samples, kind: number(3, 0, 0...2))
  case "study": try study(r, width, samples, Array(r.mode...number(4, r.mode, r.mode...6)))
  case "bench":
    try writeJSON(boot, "startup.json")
    try benchmark(r)
  case "dual": try dual(r)
  case "valley": try sequenceTest(r, width, samples)
  case "movie", "canopy", "travel": try movie(r, width, samples)
  case "passes", "still":
    let target = Surface(r.gpu, width, width * 9 / 16)
    for i in 0...(args.first == "passes" ? 5 : 0) {
      let t = uptimeSeconds()
      let ms = try r.render(target, Camera(pass: Float(i)), samples: samples)
      try target.save(path("pass-\(i).png"))
      let elapsed = uptimeSeconds() - t
      print("Pass", i, ms, elapsed)
      try writeJSON(
        [
          "mode": r.mode, "width": width, "samples": samples, "gpuMS": ms, "pngSeconds": elapsed,
          "bake": r.transport!.metrics,
        ] as [String: Any], "pass-\(i).json")
    }
  default: fail("Use lab, still, passes, dual, movie, bench, study, compare or path")
  }
} catch { fail(error.localizedDescription) }
