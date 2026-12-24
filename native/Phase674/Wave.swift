// Joined with the common strict setup by wave.py. Ping-pong live path indices.
let count=width*width
func storage(_ length:Int)->MTLBuffer { device.makeBuffer(length:length,options:.storageModeShared)! }
let result=storage(count*64), states=storage(count*96), indices=[storage(count*4),storage(count*4)]
memset(result.contents(),0,result.length)
let depth=Int(params[4])
let counters=storage(4*(depth+2)*last)
memset(counters.contents(),0,counters.length)
var elapsed=0.0
for s in 0..<last {
    let cmd=queue.makeCommandBuffer()!
    for bounce in 0...depth {
        let e=cmd.makeComputeCommandEncoder()!
        e.setComputePipelineState(pipeline)
        e.setAccelerationStructure(tree,bufferIndex:0)
        e.setBuffer(buffer,offset:0,index:1)
        e.setBuffer(result,offset:0,index:2)
        var data=params
        data[1]=UInt32(s)
        data[2]=UInt32(s+1)
        data.withUnsafeBytes { e.setBytes($0.baseAddress!,length:$0.count,index:3) }
        e.setBuffer(states,offset:0,index:4)
        e.setBuffer(indices[bounce%2],offset:0,index:5)
        e.setBuffer(indices[1-bounce%2],offset:0,index:6)
        e.setBuffer(counters,offset:4*s*(depth+2),index:7)
        var k=UInt32(bounce)
        e.setBytes(&k,length:4,index:8)
        e.dispatchThreads(MTLSize(width:count,height:1,depth:1),threadsPerThreadgroup:MTLSize(width:64,height:1,depth:1))
        e.endEncoding()
    }
    elapsed += try check(cmd)
}
try Data(bytes:result.contents(),count:result.length).write(to:URL(fileURLWithPath:"frame-16.bin"))
let ptr=counters.contents().assumingMemoryBound(to:UInt32.self)
print(elapsed,count*last,terminator:" ")
for k in 1...depth {
    var total=0
    for i in 0..<last {total += Int(ptr[i*(depth+2)+k])}
    print(total,terminator:" ")
}
