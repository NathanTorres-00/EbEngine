import Foundation
import Metal

/// Numerical acceptance for the shared surface definition. Prints every violated bound.
func materialChecks(_ r: Renderer) throws {
  let names = ["dielectric", "metal", "wet", "fuzz", "thin sheet", "film", "legacy 6.7.2"]
  let count = names.count * 64
  let out = r.gpu.makeBuffer(length: count * 32, options: .storageModeShared)!
  var kinds = UInt32(names.count)
  let cmd = r.queue.makeCommandBuffer()!
  let e = cmd.makeComputeCommandEncoder()!
  e.setComputePipelineState(r.compute["furnace"]!)
  e.setBuffer(out, offset: 0, index: 0)
  e.setBytes(&kinds, length: 4, index: 1)
  e.dispatchThreads(
    MTLSize(width: count, height: 1, depth: 1),
    threadsPerThreadgroup: MTLSize(width: 8, height: 1, depth: 1))
  e.endEncoding()
  try r.submit(cmd, "furnace")
  let v = out.contents().bindMemory(to: F.self, capacity: count * 2)
  var report = [[String: Any]]()
  var failed = [String]()
  for (k, name) in names.enumerated() {
    let rows = (0..<64).map { v[(k * 64 + $0) * 2] }
    let peak = rows.map { max($0.x, max($0.y, $0.z)) }
    let energy = peak.max()!, floor = peak.min()!, swap = rows.map { $0.w }.max()!
    let finite = rows.allSatisfy { $0.x.isFinite && $0.y.isFinite && $0.z.isFinite }
    // White inputs may lose multiply scattered light, most visibly in rough metal.
    // They may not create it. Allow four percent for the analytic fits.
    let bound: Float = 1.04, least: Float = k == 1 ? 0.28 : 0.72
    let ok = finite && energy <= bound && floor >= least && swap < 0.02
    print(
      ok ? "PASS" : "FAIL", name,
      String(format: "energy %.3f to %.3f, reciprocity error %.4f", floor, energy, swap))
    if ProcessInfo.processInfo.environment["EB_TABLE"] != nil {
      for i in 0..<8 { print(name, peak[(i * 8)..<(i * 8 + 8)].map { String(format: "%.2f", $0) }.joined(separator: " ")) }
    }
    if !ok { failed.append(name) }
    report.append([
      "material": name, "min": floor, "max": energy, "reciprocity": swap, "passed": ok,
    ])
  }
  try writeJSON(report, "materials.json")
  // The retired lobe must fail, otherwise these checks prove nothing.
  guard failed == ["legacy 6.7.2"] else { fail("Material checks failed: \(failed)") }
  try r.materialSheet(path("materials.png"))
  print("Shared surface checks passed. The retired lobe fails as expected.")
}
