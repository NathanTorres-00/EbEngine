// Built with the strict Metal setup from main.swift. An 8x8 group owns one tile.
let pixels=width*width
let bytes=pixels*64
let result=device.makeBuffer(length:bytes,options:.storageModeShared)!
let ptr=result.contents().assumingMemoryBound(to:Float.self)
let side=width/8
let n=side*side
let ids=Array(0..<n)
precondition(width%8==0 && n%16==0 && last==16 && first==0)
func draw(_ tiles:[Int],_ lo:Int,_ hi:Int)throws -> Double {
    let dispatch=tiles.map { UInt32($0) }
    let cmd=queue.makeCommandBuffer()!
    let e=cmd.makeComputeCommandEncoder()!
    e.setComputePipelineState(pipeline)
    e.setAccelerationStructure(tree,bufferIndex:0)
    e.setBuffer(buffer,offset:0,index:1)
    e.setBuffer(result,offset:0,index:2)
    var data=params
    data[1]=UInt32(lo)
    data[2]=UInt32(hi)
    data.withUnsafeBytes { e.setBytes($0.baseAddress!,length:$0.count,index:3) }
    dispatch.withUnsafeBytes { e.setBytes($0.baseAddress!,length:$0.count,index:4) }
    e.dispatchThreadgroups(MTLSize(width:tiles.count,height:1,depth:1),threadsPerThreadgroup:MTLSize(width:8,height:8,depth:1))
    e.endEncoding()
    return try check(cmd)
}
func offset(_ tile:Int,_ pixel:Int)->Int {
    ((tile/side*8+pixel/8)*width+tile%side*8+pixel%8)*16
}
func validate(_ expected:[Int]){
    for i in ids {for j in 0..<64 {
        let a=offset(i,j)
        precondition(ptr[a+3]==Float(expected[i]) && ptr[a+7]==0)
        for c in 0..<16 {precondition(ptr[a+c].isFinite)}
    }}
}
func snapshot()->Data {Data(bytes:result.contents(),count:bytes)}
func save(_ name:String,_ bytes:Data)throws {
    try bytes.write(to:URL(fileURLWithPath:name+".bin"),options:.withoutOverwriting)
}
memset(result.contents(),0,bytes)
let straight=try draw(ids,0,16)
let control=snapshot()
try save("control",control)
validate(ids.map{_ in 16})
memset(result.contents(),0,bytes)
let partial=try draw(Array(ids.prefix(n/2)),0,16)
validate(ids.map{$0<n/2 ? 16:0})
try save("partial",snapshot())
memset(result.contents(),0,bytes)
let stored=try Data(contentsOf:URL(fileURLWithPath:"partial.bin"))
precondition(stored.count==bytes)
stored.copyBytes(to:result.contents().assumingMemoryBound(to:UInt8.self),count:bytes)
validate(ids.map{$0<n/2 ? 16:0})
let resumed=try draw(Array(ids.suffix(n/2).reversed()),0,16)
precondition(snapshot()==control)
var reports=[[String:Any]]()
for pass in 0..<6 {
    for adaptive in (pass%2==0 ? [false,true] : [true,false]) {
        memset(result.contents(),0,bytes)
        let start=ProcessInfo.processInfo.systemUptime
        var times=[Double]()
        var allocation=ids.map{_ in 16}
        if adaptive {
            times.append(try draw(ids,0,4))
            let variance=ids.map { i -> Float in
                var sum:Float=0
                for j in 0..<64 {
                    let a=offset(i,j)
                    sum+=sqrt(max(0,(ptr[a+4]+ptr[a+5]+ptr[a+6])/9))
                }
                return sum
            }
            let ranked=ids.sorted {variance[$0]<variance[$1]}
            for (index,tile) in ranked.enumerated(){
                allocation[tile]=index<6*n/16 ? 8 : index>=13*n/16 ? 32 : 16
            }
            let packed=ranked.reversed().map{ $0 + (allocation[$0]<<16) }
            times.append(try draw(packed,4,0))
        } else {times.append(try draw(Array(ids.reversed()),0,16))}
        let ms=1000*(ProcessInfo.processInfo.systemUptime-start)
        validate(allocation)
        precondition(allocation.reduce(0,+)==n*16)
        if !adaptive {precondition(snapshot()==control)}
        if pass==0 && adaptive {try save("adaptive",snapshot())}
        reports.append(["adaptive":adaptive,"gpu":times.reduce(0,+),"wallMS":ms,"pilotGPU":adaptive ? times[0]:0])
    }
}
// Bracket equal-time fixed estimates without interpolating image errors.
for i in 0..<4 {
    for count in (i%2==0 ? [16,18,20,22,24,28] : [28,24,22,20,18,16]) {
        memset(result.contents(),0,bytes)
        let start=ProcessInfo.processInfo.systemUptime
        let gpu=try draw(ids,0,count)
        let wall=1000*(ProcessInfo.processInfo.systemUptime-start)
        validate(ids.map{_ in count})
        if i==0 {try save("fixed-\(count)",snapshot())}
        reports.append(["count":count,"gpu":gpu,"wallMS":wall])
    }
}
let obj:[String:Any]=["straight":straight,"crop":partial,"resume":resumed,"passes":reports]
try JSONSerialization.data(withJSONObject:obj,options:.prettyPrinted).write(to:URL(fileURLWithPath:"runs.json"))
