// Independent scoring fork of Phase6731A/energy.swift at 2dcc32b. Uses its fixtures unchanged.
import Foundation
import Metal
struct Case { var base, f0, through, a, b: SIMD4<Float> }
struct Result { var mean, error, ambient, swap: SIMD4<Float> }
struct Kind { var name: String; var base: SIMD3<Float>; var f0 = SIMD3<Float>(repeating: 0.04); var through = SIMD3<Float>(); var metal: Float = 0, wet: Float = 0, wetRough: Float = 0.12, fuzz: Float = 0, film: Float = 0; var rough: Float? = nil; var mode: Float = 0 }
let one = SIMD3<Float>(repeating: 1), half = SIMD3<Float>(repeating: 0.5)
let kinds = [
  Kind(name: "control: Lambert 0.5", base: one, mode: 1), Kind(name: "control: sheet 0.5", base: one, mode: 3), Kind(name: "control: +5% defect", base: one, mode: 2),
  // White inputs expose created energy.
  Kind(name: "dielectric", base: one), Kind(name: "low index f0 0.02", base: one, f0: .init(repeating: 0.02)),
  Kind(name: "metal", base: one, f0: one, metal: 1), Kind(name: "wet", base: one, wet: 1), Kind(name: "half wet", base: one, wet: 0.5),
  Kind(name: "fuzz", base: one, fuzz: 1), Kind(name: "fuzz and wet", base: one, wet: 1, fuzz: 1),
  Kind(name: "thin sheet", base: half, through: half), Kind(name: "thin sheet, fuzz", base: half, through: half, fuzz: 1),
  Kind(name: "film 215 nm", base: .init(repeating: 0.6), f0: .init(repeating: 0.35), film: 215),
  Kind(name: "film 315 nm", base: .init(repeating: 0.6), f0: .init(repeating: 0.35), film: 315),
  // Brightest values the film's shader can produce.
  Kind(name: "film: petal", base: [0.27, 0.175, 0.52], through: [0.30, 0.20, 0.50], fuzz: 0.45, rough: 0.58),
  Kind(name: "film: lupine leaf", base: [0.115, 0.15, 0.034], through: [0.17, 0.25, 0.03], fuzz: 0.12, rough: 0.47),
  Kind(name: "film: trout belly", base: [0.70, 0.68, 0.62], f0: .init(repeating: 0.34), film: 265, rough: 0.34),
  Kind(name: "film: waterfall", base: [0.80, 0.835, 0.85], through: [0.44, 0.459, 0.4675], rough: 0.30),
  Kind(name: "film: spray", base: [0.72, 0.78, 0.82], through: .init(repeating: 0.35), rough: 0.7),
]
let gpu = MTLCreateSystemDefaultDevice()!, queue = gpu.makeCommandQueue()!
let args = CommandLine.arguments
let material = try String(contentsOfFile: args[1], encoding: .utf8), test = try String(contentsOfFile: args[2], encoding: .utf8)
let lib = try gpu.makeLibrary(source: "#include <metal_stdlib>\nusing namespace metal;\n" + material + test, options: nil)
let pipe = try gpu.makeComputePipelineState(function: lib.makeFunction(name: "energy")!)
let R = 14, M = 16
var cases = [Case]()
for k in kinds { for r in 0..<R { for m in 0..<M {
  let rough = k.rough ?? 0.10 + 0.90 * Float(r) / Float(R - 1), mu = 0.03 + 0.969 * Float(m) / Float(M - 1)
  cases.append(Case(base: .init(k.base, 0), f0: .init(k.f0, 0), through: .init(k.through, 0), a: [rough, k.metal, k.wet, k.wetRough], b: [k.fuzz, k.film, mu, k.mode]))
} } }
var mean = [SIMD4<Double>](repeating: .zero, count: cases.count), err = mean
var last = [Result]()
var swapMax = [SIMD4<Float>](repeating:.zero,count:cases.count)
let passes = 48
let input = gpu.makeBuffer(bytes: cases, length: cases.count * MemoryLayout<Case>.stride)!
let output = gpu.makeBuffer(length: cases.count * MemoryLayout<Result>.stride)!
for p in 0..<passes {
  var pass = UInt32(p); let cmd = queue.makeCommandBuffer()!, e = cmd.makeComputeCommandEncoder()!
  e.setComputePipelineState(pipe); e.setBuffer(output, offset: 0, index: 0); e.setBuffer(input, offset: 0, index: 1); e.setBytes(&pass, length: 4, index: 2)
  e.dispatchThreads(MTLSize(width: cases.count, height: 1, depth: 1), threadsPerThreadgroup: MTLSize(width: 16, height: 1, depth: 1))
  e.endEncoding(); cmd.commit(); cmd.waitUntilCompleted()
  if let x = cmd.error { fatalError("\(x)") }
  last = Array(UnsafeBufferPointer(start: output.contents().bindMemory(to: Result.self, capacity: cases.count), count: cases.count))
  for i in cases.indices { for c in 0..<3 { let row = last[i]
    precondition([row.mean[c],row.ambient[c],row.swap[c],row.error[c]].allSatisfy { $0.isFinite } && row.error[c] >= 0)
    swapMax[i][c] = max(swapMax[i][c],row.swap[c])
    mean[i][c] += Double(last[i].mean[c]) / Double(passes); err[i][c] += Double(last[i].error[c]) / Double(passes * passes) } }
}
var report = [[String: Any]](), verdicts = [String: String]()
func pad(_ s: String, _ n: Int) -> String { s.padding(toLength: n, withPad: " ", startingAt: 0) }
print(pad("material", 22), "direct max ± 3se   at rough,mu   chan  over 1%   ambient max  swap  verdict")
for (k, kind) in kinds.enumerated() {
  let range = k * R * M..<(k + 1) * R * M
  var upper = -Double.infinity
  var top = (v: -1.0, e: 0.0, i: 0, c: 0), amb = (v: Float(-1), i: 0), swap: Float = 0, over = 0, sure = false, finite = true
  for i in range { for c in 0..<3 {
    let v = mean[i][c], s = 3 * err[i][c].squareRoot()
    finite = finite && v.isFinite && last[i].ambient[c].isFinite
    upper = max(upper,v+s)
    if v > top.v { top = (v, s, i, c) }
    if v - s > 1.01 { over += 1; sure = true }
    if last[i].ambient[c] > amb.v { amb = (last[i].ambient[c], i) }
    swap = max(swap, swapMax[i][c])
  } }
  let verdict = !finite || sure || (kind.mode == 0 && amb.v > 1.01) ? "FAIL" : upper > 1.01 ? "UNSURE" : "PASS"
  verdicts[kind.name] = verdict
  let isControl = kind.mode > 0, ambient = isControl ? "-" : String(format: "%.3f %@", amb.v, amb.v > 1.01 ? "FAIL" : "ok")
  let a = cases[top.i]
  print(pad(kind.name, 22), String(format: "%.4f ± %.4f    %.2f, %.2f     %@    %3d/%d   %@   %.4f  %@", top.v, top.e, a.a.x, a.b.z, ["R", "G", "B"][top.c], over, R * M * 3, pad(ambient, 11), swap, verdict))
  report.append(["upper":upper,"material": kind.name, "max": top.v, "threeSigma": top.e, "roughness": a.a.x, "mu": a.b.z, "channel": top.c, "overOnePercent": over, "cells": R * M * 3, "ambientMax": amb.v, "ambientRoughness": cases[amb.i].a.x, "ambientMu": cases[amb.i].b.z, "reciprocity": swap, "verdict": verdict])
}
if let want = ProcessInfo.processInfo.environment["TABLE"], let k = kinds.firstIndex(where: { $0.name == want }) {
  print("rows roughness .10 to 1, columns mu .03 to 1")
  for r in 0..<R { print((0..<M).map { m in let x = mean[k * R * M + r * M + m]; return String(format: "%.3f", max(x.x, max(x.y, x.z))) }.joined(separator: " ")) }
}
try JSONSerialization.data(withJSONObject: report, options: [.prettyPrinted, .sortedKeys]).write(to: URL(fileURLWithPath: args[3]))
let lambert = mean[0..<2 * R * M].map { abs($0.x - 0.5) }.max()!
guard lambert < 0.004, verdicts["control: +5% defect"] == "FAIL" else { print("The harness failed its own controls", lambert); exit(2) }
print("Harness controls behave: Lambert within \(String(format: "%.4f", lambert)) of 0.5, injected defect caught.")
