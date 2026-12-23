import Foundation

// All draws and dispatches use one ordered queue. Reads depend on the
// latest version of each resource. Physical reuse also orders readers
// before a subsequent overwrite of the same slot.
enum Slot: String, Hashable {
  case scene, light, flow, moving, shadow, lists, raw, filtered, depth
  case color, reflection, sum, output, cpu
}
enum Work: String {
  case shadow, visibility, indirect, filter, reflection, geometry, water, grade, readback
}
struct Node {
  let work: Work
  let sample: Int
  let reads, writes: Set<Slot>
  init(_ work: Work, _ sample: Int = 0, _ reads: Set<Slot>, _ writes: Set<Slot>) {
    self.work = work
    self.sample = sample
    self.reads = reads
    self.writes = writes
  }
}
struct Layout: Hashable {
  let samples: Int
  let shadow, cull, lighting, mirror, twice, readback: Bool

  func compile() throws -> FrameGraph {
    guard samples > 0 && samples <= 2048 else { throw GraphError.samples }
    var nodes = [Node]()
    var imported: Set<Slot> = [.scene,.light,.flow,.moving]
    if shadow { nodes.append(Node(.shadow,0,[.scene],[.shadow])) }
    else { imported.insert(.shadow) }
    if cull { nodes.append(Node(.visibility,0,[.scene],[.lists])) }
    if lighting {
      nodes.append(Node(.indirect,0,[.scene],[.raw]))
      nodes.append(Node(.filter,0,[.raw],[.filtered]))
    }
    var draw: Set<Slot> = [.scene,.shadow,.light,.moving]
    if cull { draw.insert(.lists) }
    if lighting { draw.insert(.filtered) }
    var resolve: Set<Slot> = [.color,.shadow,.flow]
    if mirror { resolve.insert(.reflection) }
    if lighting { resolve.insert(.filtered) }
    for i in 0..<samples {
      if mirror && (i == 0 || (twice && i == samples/2)) {
        nodes.append(Node(.reflection,i,draw,[.reflection,.depth]))
      }
      nodes.append(Node(.geometry,i,draw,[.color,.depth]))
      nodes.append(Node(.water,i,resolve,[.sum]))
      resolve.insert(.sum)
    }
    nodes.append(Node(.grade,samples-1,[.sum],[.output]))
    if readback { nodes.append(Node(.readback,0,[.output],[.cpu])) }
    return try FrameGraph(nodes,imported: imported,goal: readback ? .cpu : .output)
  }
}

enum GraphError: Error { case samples, missing(Slot), invalidDepth, missingOutput }
struct FrameGraph {
  let steps: [Node]
  let dependencies: [[Int]]
  let lifetimes: [Slot:ClosedRange<Int>]
  init(_ nodes: [Node], imported: Set<Slot>, goal: Slot) throws {
    guard nodes.contains(where: { $0.writes.contains(goal) }) else { throw GraphError.missingOutput }
    // Backward liveness removes passes that cannot affect the requested output.
    var live: Set<Slot> = [goal]
    var active = [Node]()
    for node in nodes.reversed() where !node.writes.isDisjoint(with: live) {
      if node.reads.contains(.depth) { throw GraphError.invalidDepth }
      active.append(node)
      live.subtract(node.writes)
      live.formUnion(node.reads)
    }
    if let slot = live.subtracting(imported).first { throw GraphError.missing(slot) }
    let plan = Array(active.reversed())
    var writer = [Slot:Int](), readers = [Slot:Set<Int>]()
    var edges = [[Int]](), life = [Slot:ClosedRange<Int>]()
    for (i,node) in plan.enumerated() {
      var deps = Set<Int>()
      for slot in node.reads.union(node.writes) {
        if let last = writer[slot] { deps.insert(last) }
        life[slot] = (life[slot]?.lowerBound ?? i)...i
      }
      for slot in node.writes {
        deps.formUnion(readers[slot] ?? [])
        readers[slot] = []
        writer[slot] = i
      }
      for slot in node.reads.subtracting(node.writes) { readers[slot,default:[]].insert(i) }
      edges.append(deps.sorted())
    }
    // Declaration order is a stable topological order. Never reorder sample blending.
    steps = plan
    dependencies = edges
    lifetimes = life
  }
  var report: [String:Any] {
    let passes: [[String:Any]] = steps.enumerated().map { i,node in
      ["pass": node.work.rawValue,"sample":node.sample,"after":dependencies[i],
       "reads":node.reads.map{$0.rawValue}.sorted(),"writes":node.writes.map{$0.rawValue}.sorted()]
    }
    var ranges = [String:[Int]]()
    for (slot,r) in lifetimes { ranges[slot.rawValue] = [r.lowerBound,r.upperBound] }
    return ["steps":passes,"lifetime":ranges]
  }
}

// Spatial and temporal units at the renderer boundary. Time is always
// reconstructed from the integer film index rather than an accumulated dt.
struct FilmFrame {
  let index: Int
  init(time: Float) { index = max(0,min(1439,Int((time*24).rounded()))) }
  var seconds: Float { Float(index)/24 }
}

struct QueuePolicy {
  let batch,limit: Int
  init(batch: Int, limit: Int) {
    self.batch = min(4,max(1,batch))
    self.limit = min(3,max(1,limit))
  }
  func boundary(_ step: Node,total: Int) -> Bool {
    step.work == .water && step.sample+1 < total && (step.sample+1)%batch == 0
  }
}
