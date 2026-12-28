import Foundation
// One immutable geometry upload and acceleration structure per film.
// Each shot still creates an empty lighting history and its own encoder.
func renderSequence(_ renderer: Renderer) throws {
  let counts = ProcessInfo.processInfo.environment["EB_COUNTS"]!.split(separator:",").map { Int($0)! }
  precondition(counts.count == trails.count && counts.allSatisfy { $0 > 0 })
  while let line = readLine() {
    guard let shot = Int(line), trails.indices.contains(shot) else { fail("Invalid shot") }
    let begun = uptimeSeconds()
    try autoreleasepool {
      try film(renderer, study:false, selected:shot, budget:counts[shot], epoch:begun)
    }
    print("complete-shot",shot)
    fflush(stdout)
  }
}
