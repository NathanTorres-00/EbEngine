import Foundation
import Metal
let args=CommandLine.arguments
let root=URL(fileURLWithPath:args[1])
let dst=root.appendingPathComponent("matched")
try FileManager.default.createDirectory(at:dst,withIntermediateDirectories:false)
let meta=try JSONSerialization.jsonObject(with:Data(contentsOf:root.appendingPathComponent("grid.json"))) as! [String:Any]
let dims=meta["shape"] as! [Int], org=meta["origin"] as! [Double]
var lo=SIMD4<Float>(Float(org[0]),Float(org[1]),Float(org[2]),Float(meta["spacing"] as! Double))
let gpu=MTLCreateSystemDefaultDevice()!,queue=gpu.makeCommandQueue()!
let desc=MTLTextureDescriptor()
desc.textureType = .type3D
desc.pixelFormat = .r16Float
desc.width=dims[2]
desc.height=dims[1]
desc.depth=dims[0]
desc.storageMode = .shared
desc.usage = .shaderRead
let input=gpu.makeTexture(descriptor:desc)!
let data=try Data(contentsOf:root.appendingPathComponent("density.f16"),options:.mappedIfSafe)
precondition(data.count==dims.reduce(2,*))
data.withUnsafeBytes { input.replace(region:MTLRegionMake3D(0,0,0,dims[2],dims[1],dims[0]),mipmapLevel:0,slice:0,withBytes:$0.baseAddress!,bytesPerRow:dims[2]*2,bytesPerImage:dims[2]*dims[1]*2) }
let output=gpu.makeBuffer(length:333*180*16,options:.storageModeShared)!
let lib=try gpu.makeLibrary(source:String(contentsOfFile:"Media/Cloud.metal",encoding:.utf8),options:nil)
let pipeline=try gpu.makeComputePipelineState(function:lib.makeFunction(name:"volume")!)
var results=[[String:Any]]()
for index in 0...2 {
 var mode=UInt32(index)
 let cmd=queue.makeCommandBuffer()!,e=cmd.makeComputeCommandEncoder()!
 e.setComputePipelineState(pipeline)
 e.setTexture(input,index:0)
 e.setBuffer(output,offset:0,index:0)
 e.setBytes(&lo,length:16,index:1)
 e.setBytes(&mode,length:4,index:2)
 e.dispatchThreads(MTLSize(width:333,height:180,depth:1),threadsPerThreadgroup:MTLSize(width:8,height:8,depth:1))
 e.endEncoding()
 cmd.commit()
 cmd.waitUntilCompleted()
 if let error=cmd.error {throw error}
 let bytes=Data(bytesNoCopy:output.contents(),count:333*180*16,deallocator:.none)
 try bytes.write(to:dst.appendingPathComponent("volume-\(index).f32"),options:.withoutOverwriting)
 results.append(["mode":index,"metal":gpu.currentAllocatedSize,"ms":1000*(cmd.gpuEndTime-cmd.gpuStartTime)])
}
try JSONSerialization.data(withJSONObject:results).write(to:dst.appendingPathComponent("times.json"))
print(args[1],results)
