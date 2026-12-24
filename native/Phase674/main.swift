import Foundation
import Metal

func check(_ command: MTLCommandBuffer) throws -> Double {
    command.commit()
    command.waitUntilCompleted()
    if let error = command.error { throw error }
    return (command.gpuEndTime-command.gpuStartTime)*1000
}
let args = CommandLine.arguments
guard args.count == 8, let device = MTLCreateSystemDefaultDevice(), device.supportsRaytracing,
      let queue = device.makeCommandQueue() else { fatalError("Need a Metal ray query device and run configuration") }
let params = args.dropFirst().map { UInt32($0)! }
let width=Int(params[0]), first=Int(params[1]), last=Int(params[2])
let mesh = try Data(contentsOf:URL(fileURLWithPath:"mesh.bin"))
precondition(mesh.count%96==0 && mesh.count>0)
let buffer = mesh.withUnsafeBytes { device.makeBuffer(bytes:$0.baseAddress!,length:mesh.count,options:.storageModeShared)! }
let geom=MTLAccelerationStructureTriangleGeometryDescriptor()
geom.vertexBuffer=buffer
geom.vertexStride=32
geom.vertexFormat = .float3
geom.triangleCount=mesh.count/96
geom.opaque=true
let desc=MTLPrimitiveAccelerationStructureDescriptor()
desc.geometryDescriptors=[geom]
let sizes=device.accelerationStructureSizes(descriptor:desc)
let tree=device.makeAccelerationStructure(size:sizes.accelerationStructureSize)!
let scratch=device.makeBuffer(length:sizes.buildScratchBufferSize,options:.storageModePrivate)!
let build=queue.makeCommandBuffer()!
let enc=build.makeAccelerationStructureCommandEncoder()!
enc.build(accelerationStructure:tree,descriptor:desc,scratchBuffer:scratch,scratchBufferOffset:0)
enc.endEncoding()
let buildMS=try check(build)
let options=MTLCompileOptions()
options.fastMathEnabled=false
let lib=try device.makeLibrary(source:try String(contentsOfFile:"Trace.metal",encoding:.utf8),options:options)
let pipeline=try device.makeComputePipelineState(function:lib.makeFunction(name:"trace")!)
// Study textures are optional. Existing strict Cornell runs bind no extra resources.
let textures = try ["albedo.rgba","normal.rgba"].map { name -> MTLTexture? in
    if !FileManager.default.fileExists(atPath:name) { return nil }
    let pixels=try Data(contentsOf:URL(fileURLWithPath:name))
    let side=Int(sqrt(Double(pixels.count/4)))
    precondition(side*side*4==pixels.count)
    let descriptor=MTLTextureDescriptor.texture2DDescriptor(pixelFormat:name=="albedo.rgba" ? .rgba8Unorm_srgb : .rgba8Unorm,width:side,height:side,mipmapped:false)
    descriptor.storageMode = .shared
    descriptor.usage = .shaderRead
    let texture=device.makeTexture(descriptor:descriptor)!
    pixels.withUnsafeBytes { texture.replace(region:MTLRegionMake2D(0,0,side,side),mipmapLevel:0,withBytes:$0.baseAddress!,bytesPerRow:side*4) }
    return texture
}
let bytes=width*width*64
let result=device.makeBuffer(length:bytes,options:.storageModeShared)!
if first>0 {
    let prior=try Data(contentsOf:URL(fileURLWithPath:"frame-\(first).bin"))
    precondition(prior.count==bytes)
    prior.copyBytes(to:result.contents().assumingMemoryBound(to:UInt8.self),count:bytes)
} else { memset(result.contents(),0,bytes) }
var done=first, elapsed=0.0
while done<last {
    let step=min(last,done==0 ? 1 : min(done*2,done+64))
    let cmd=queue.makeCommandBuffer()!
    let e=cmd.makeComputeCommandEncoder()!
    e.setComputePipelineState(pipeline)
    e.setAccelerationStructure(tree,bufferIndex:0)
    e.setTextures(textures,range:0..<textures.count)
    e.setBuffer(buffer,offset:0,index:1)
    e.setBuffer(result,offset:0,index:2)
    var data=params
    data[1]=UInt32(done)
    data[2]=UInt32(step)
    data.withUnsafeBytes { e.setBytes($0.baseAddress!,length:$0.count,index:3) }
    e.dispatchThreads(MTLSize(width:width,height:width,depth:1),threadsPerThreadgroup:MTLSize(width:8,height:8,depth:1))
    e.endEncoding()
    elapsed += try check(cmd)
    done=step
    if (textures[0] == nil && done.nonzeroBitCount==1) || done==last {
        let out=Data(bytesNoCopy:result.contents(),count:bytes,deallocator:.none)
        try out.write(to:URL(fileURLWithPath:"frame-\(done).bin"),options:.withoutOverwriting)
        print(done,elapsed,buildMS,tree.size,device.currentAllocatedSize)
        fflush(stdout)
    }
}
