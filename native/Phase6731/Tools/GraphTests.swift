import Foundation

@main struct Tests {
  static func main() throws {
    var count=0
    for samples in [1,2,4,8,9,10,12,22] {
      for bits in 0..<64 {
        let layout=Layout(samples:samples,shadow:bits&1 != 0,cull:bits&2 != 0,
                          lighting:bits&4 != 0,mirror:bits&8 != 0,twice:bits&16 != 0,
                          readback:bits&32 != 0)
        let plan=try layout.compile()
        let ns=plan.steps
        precondition(ns.last!.work == (layout.readback ? Work.readback : Work.grade))
        precondition(ns.filter{$0.work == .water}.count == samples)
        precondition(ns.filter{$0.work == .geometry}.count == samples)
        precondition(ns.filter{$0.work == .reflection}.count == (layout.mirror ? (samples>1 && layout.twice ? 2 : 1) : 0))
        precondition(plan.lifetimes.keys.contains(.raw) == layout.lighting)
        precondition(ns.filter{$0.work == .shadow}.count == (layout.shadow ? 1 : 0))
        for (i,n) in ns.enumerated() {
          precondition(plan.dependencies[i].allSatisfy{$0<i})
          for s in n.reads.union(n.writes) { precondition(plan.lifetimes[s]!.contains(i)) }
          if n.work == .water {
            precondition(plan.dependencies[i].contains(i-1))
            precondition(n.reads.contains(.sum) == (n.sample>0))
          }
        }
        for batch in 1...8 {
          let policy=QueuePolicy(batch:batch,limit:2)
          precondition(ns.filter{policy.boundary($0,total:samples)}.count == (samples-1)/batch)
        }
        count+=1
      }
    }
    for i in 0..<1440 { precondition(FilmFrame(time:Float(i)/24).index==i) }
    let dead=Node(.filter,0,[.raw],[.filtered])
    let grade=Node(.grade,0,[.sum],[.output])
    let pruned=try FrameGraph([dead,grade],imported:[.sum],goal:.output)
    precondition(pruned.steps.count==1)
    do { _=try FrameGraph([grade],imported:[],goal:.output); fatalError() } catch GraphError.missing(.sum) {}
    do { _=try FrameGraph([Node(.grade,0,[.depth],[.output])],imported:[.depth],goal:.output);fatalError() } catch GraphError.invalidDepth {}
    print("PASS",count,"layouts, 1440 frame times, pruning, missing producer and depth lifetime")
  }
}
