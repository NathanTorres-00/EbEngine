import Foundation
import Metal

let device = MTLCreateSystemDefaultDevice()!
let queue = device.makeCommandQueue()!
let folder = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
let options = MTLCompileOptions()
options.mathMode = .safe
let library = try device.makeLibrary(source: String(contentsOf: folder.appendingPathComponent("tests.metal"),encoding: .utf8), options: options)
let interfaces = try device.makeComputePipelineState(function: library.makeFunction(name:"interfaces")!)
let lights = try device.makeComputePipelineState(function: library.makeFunction(name:"lights")!)
let raw = device.makeBuffer(length: 4096*9*32, options: .storageModeShared)!
let count = 32768
func launch(_ test: MTLComputePipelineState, _ width: Int, _ height: Int, _ mode: Int = 0, _ seed: Int = 0) throws -> Double {
    let command = queue.makeCommandBuffer()!
    let encoder = command.makeComputeCommandEncoder()!
    encoder.setComputePipelineState(test)
    encoder.setBuffer(raw,offset:0,index:0)
    if test === lights {
        var m = UInt32(mode)
        // Distinct sample ranges for every replicate
        var salt = UInt32(seed) << 24
        encoder.setBytes(&m,length:4,index:1)
        encoder.setBytes(&salt,length:4,index:2)
    }
    encoder.dispatchThreads(MTLSize(width:width,height:height,depth:1),threadsPerThreadgroup:MTLSize(width:64,height:1,depth:1))
    encoder.endEncoding()
    command.commit()
    command.waitUntilCompleted()
    if let error=command.error {throw error}
    return (command.gpuEndTime-command.gpuStartTime)*1000
}
let slab = try launch(interfaces,4096,9)
try Data(bytes:raw.contents(),count:raw.length).write(to:folder.appendingPathComponent("slabs.bin"),options:.withoutOverwriting)
var times = [[Double]]()
var data = Data()
for seed in 0...16 {
    for j in 0..<9 {
        let mode = (j+seed)%9
        let ms = try launch(lights,count,1,mode,seed)
        if seed>0 {
            times.append([Double(seed),Double(mode),ms])
            data.append(raw.contents().assumingMemoryBound(to:UInt8.self),count:count*4)
        }
    }
}
try data.write(to:folder.appendingPathComponent("samples.bin"),options:.withoutOverwriting)
let record:[String:Any]=["device":device.name,"slab":slab,"times":times]
try JSONSerialization.data(withJSONObject:record).write(to:folder.appendingPathComponent("timing.json"),options:.withoutOverwriting)
