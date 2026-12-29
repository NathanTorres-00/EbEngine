import Foundation
import Metal

guard let gpu = MTLCreateSystemDefaultDevice() else { fatalError("No GPU") }
do {
  let lib = try gpu.makeLibrary(
    source: String(contentsOfFile: "native/Metal/River.metal", encoding: .utf8), options: nil)
  print(lib.functionNames)
} catch {
  print(error.localizedDescription)
  exit(1)
}
