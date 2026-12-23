import Foundation
import Metal

// Single producer, serial consumer. The renderer waits for its Metal fence
// before enqueueing, and cannot acquire a slot again until write() returns.
final class FilmSink: @unchecked Sendable {
  private let writer = DispatchQueue(label:"studio.ebengine.film")
  private let slots: [MTLBuffer]
  private let free: [DispatchSemaphore]
  private let file: FileHandle
  private var error: Error?
  private var durations = [Double]()
  private var next = 0
  init(_ device: MTLDevice, _ file: FileHandle, bytes: Int) throws {
    self.file = file
    slots = try (0..<2).map { _ in
      guard let slot = device.makeBuffer(length:bytes,options:.storageModeShared) else {
        throw CocoaError(.fileWriteOutOfSpace)
      }
      return slot
    }
    free = slots.map { _ in DispatchSemaphore(value:1) }
  }
  var allocatedBytes: Int { slots.reduce(0){$0+$1.allocatedSize} }
  func acquire(_ frame: Int) -> MTLBuffer {
    precondition(frame == next)
    let i = frame % slots.count
    free[i].wait()
    return slots[i]
  }
  func enqueue(_ frame: Int, bytes: Int) {
    precondition(frame == next)
    let i = next % slots.count
    next += 1
    writer.async { [self] in
      defer { free[i].signal() }
      if error != nil { return }
      let begin = uptimeSeconds()
      do {
        try autoreleasepool {
          let data = Data(bytesNoCopy:slots[i].contents(),count:bytes,deallocator:.none)
          try file.write(contentsOf:data)
        }
        durations.append((uptimeSeconds()-begin)*1000)
      } catch let failure { error = failure }
    }
  }
  func drain() throws -> [Double] {
    try writer.sync {
      if let failure = error { throw failure }
      precondition(durations.count == next)
      return durations
    }
  }
}
