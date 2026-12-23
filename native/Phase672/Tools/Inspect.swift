import Foundation
import MetalKit
import simd
typealias P = SIMD3<Float>
typealias F = SIMD4<Float>
struct Vertex {
    var p,n,color:F
}
struct Mesh {
    var points:[Vertex]
    var indices:[UInt32]
    var texture:String
}
func time()->Double { ProcessInfo.processInfo.systemUptime*1000 }
func read<T>(_ path:String,_ type:T.Type) throws -> [T] {
    let raw=try Data(contentsOf:URL(fileURLWithPath:path))
    guard !raw.isEmpty, raw.count % MemoryLayout<T>.stride == 0 else {throw CocoaError(.fileReadCorruptFile)}
    return raw.withUnsafeBytes { Array($0.bindMemory(to:T.self)) }
}
func vec(_ a:[Float],_ i:Int)->P { P(a[i],a[i+1],a[i+2]) }
func field(_ path:String,_ k:String,_ mapped:Bool=false)throws->Mesh {
    let file=path+"/"+k
    let a=try read(file+".bin",Float.self)
    var points=[Vertex](),idx=[UInt32]()
    if k=="ash-leaves" {
        guard a.count%3==0,a.allSatisfy({$0.isFinite}) else {throw CocoaError(.fileReadCorruptFile)}
        for j in stride(from:0,to:a.count,by:3) {
            let p=vec(a,j)
            for l in 0..<3 {
                let phi=Float(j+l)*2.39996
                let d=P(cos(phi),sin(phi*13)*0.46,sin(phi))*0.136
                let w=P(-sin(phi),0,cos(phi))*0.046
                let base=UInt32(points.count)
                let n=simd_normalize(simd_cross(w,d))
                let mid=p+d*0.5+P(0,0.026,0)
                if mapped {
                    let corners=[p-w,p+w,p+d+w,p+d-w]
                    let uv=[SIMD2<Float>(0.050,0.410),SIMD2<Float>(0.228,0.410),SIMD2<Float>(0.228,0.308),SIMD2<Float>(0.050,0.308)]
                    for i in 0..<4 {
                        points.append(Vertex(p:F(corners[i],uv[i].x),n:F(n,uv[i].y),color:F(1,1,1,3)))
                    }
                } else {
                for q in [p,mid+w,p+d,mid-w] {
                    points.append(Vertex(p:F(q,0),n:F(n,0),color:F(0.14,0.29+0.09*cos(phi),0.043,1)))
                }
                }
                idx += [base,base+1,base+2,base,base+2,base+3]
            }
        }
    } else {
        let count=Int(a[0].bitPattern)
        let first=1+count*8
        guard count>0,count<=100000,first<a.count,(a.count-first)%3==0,a[1..<first].allSatisfy({$0.isFinite}) else { throw CocoaError(.fileReadCorruptFile) }
        for j in stride(from:1,to:first,by:8) {
            points.append(Vertex(p:F(vec(a,j),a[j+6]),n:F(vec(a,j+3),a[j+7]),color:F(1,1,1,mapped && k != "ash-branch" ? 2 : 0)))
        }
        idx=a[first...].map{$0.bitPattern}
        guard idx.allSatisfy({$0<count}) else {throw CocoaError(.fileReadCorruptFile)}
    }
    return Mesh(points:points,indices:idx,texture:file+"-diff.jpg")
}
let gpu=MTLCreateSystemDefaultDevice()!
let queue=gpu.makeCommandQueue()!
let loader=MTKTextureLoader(device:gpu)
let source=try String(contentsOfFile:"Tools/Inspect.metal",encoding:.utf8)
let lib=try gpu.makeLibrary(source:source,options:nil)
let config=MTLRenderPipelineDescriptor()
config.vertexFunction=lib.makeFunction(name:"projectAsset")
config.fragmentFunction=lib.makeFunction(name:"shadeAsset")
config.colorAttachments[0].pixelFormat = .rgba8Unorm_srgb
config.depthAttachmentPixelFormat = .depth32Float
let pipeline=try gpu.makeRenderPipelineState(descriptor:config)
let desc=MTLDepthStencilDescriptor()
desc.isDepthWriteEnabled=true
desc.depthCompareFunction = .less
let zState=gpu.makeDepthStencilState(descriptor:desc)!
let W=960,H=720
func surface(_ format:MTLPixelFormat,_ storage:MTLStorageMode)->MTLTexture {
    let d=MTLTextureDescriptor.texture2DDescriptor(pixelFormat:format,width:W,height:H,mipmapped:false)
    d.storageMode=storage
    d.usage = .renderTarget
    return gpu.makeTexture(descriptor:d)!
}
let color=surface(.rgba8Unorm_srgb,.shared), depth=surface(.depth32Float,.memoryless)
let output="Results/"
var metrics=[[String:Any]]()
var textures=[String:MTLTexture]()
func draw(_ meshes:[Mesh],_ camera:[F],_ key:String,_ frame:Int)throws {
    let begin=time()
    let pass=MTLRenderPassDescriptor()
    pass.colorAttachments[0].texture=color
    pass.colorAttachments[0].loadAction = .clear
    pass.colorAttachments[0].clearColor=MTLClearColorMake(0.027,0.047,0.057,1)
    pass.colorAttachments[0].storeAction = .store
    pass.depthAttachment.texture=depth
    pass.depthAttachment.loadAction = .clear
    pass.depthAttachment.storeAction = .dontCare
    pass.depthAttachment.clearDepth=1
    let cmd=queue.makeCommandBuffer()!
    let e=cmd.makeRenderCommandEncoder(descriptor:pass)!
    e.setRenderPipelineState(pipeline)
    e.setDepthStencilState(zState)
    e.setVertexBytes(camera,length:32,index:1)
    var bytes=0
    for m in meshes {
        let v=gpu.makeBuffer(bytes:m.points,length:m.points.count*MemoryLayout<Vertex>.stride)!
        let indices=gpu.makeBuffer(bytes:m.indices,length:4*m.indices.count)!
        bytes += v.allocatedSize+indices.allocatedSize
        if textures[m.texture]==nil {
            textures[m.texture]=try loader.newTexture(URL:URL(fileURLWithPath:m.texture),options:[.SRGB:true,.generateMipmaps:true])
        }
        for (i,suffix) in ["diff","nor_gl","alpha"].enumerated() {
            let path=m.texture.replacingOccurrences(of:"-diff.jpg",with:"-"+suffix+".jpg")
            if key.contains("Mapped") && textures[path]==nil && FileManager.default.fileExists(atPath:path) {
                textures[path]=try loader.newTexture(URL:URL(fileURLWithPath:path),options:[.SRGB:false,.generateMipmaps:true])
            }
            e.setFragmentTexture(textures[path] ?? textures[m.texture],index:i)
        }
        e.setVertexBuffer(v,offset:0,index:0)
        e.drawIndexedPrimitives(type:.triangle,indexCount:m.indices.count,indexType:.uint32,indexBuffer:indices,indexBufferOffset:0)
    }
    e.endEncoding()
    cmd.commit()
    cmd.waitUntilCompleted()
    if let error=cmd.error {throw error}
    metrics.append(["key":key,"frame":frame,"uploadDrawMS":time()-begin,"gpuMS":1000*(cmd.gpuEndTime-cmd.gpuStartTime),"buffers":bytes,"metal":gpu.currentAllocatedSize])
    if frame<0 { return }
    var data=Data(count:W*H*4)
    data.withUnsafeMutableBytes { color.getBytes($0.baseAddress!,bytesPerRow:W*4,from:MTLRegionMake2D(0,0,W,H),mipmapLevel:0) }
    try data.write(to:URL(fileURLWithPath:output+key+String(frame)+".rgba"))
}
let folder="Results/pack/"
var stats=[String:Any]()
stats["device"]=gpu.name
for (label,parts) in [("stone",["stone-body"]),("tree",["ash-body","ash-branch","ash-leaves"])] {
    var camera=[F]()
    var variants=[("Source","../../public/field"),("Native","Results/pack"),("Mapped","Results/pack")]
    if label=="stone" { variants.append(("GLB","Results/glb")) }
    for (key,dir) in variants {
        let start=time()
        let meshes=try parts.map{try field(dir,$0,key=="Mapped")}
        stats[label+key+"MS"]=time()-start
        if camera.isEmpty {
            var lo=P(repeating:Float.infinity),hi = -lo
            for m in meshes {for v in m.points {
                let p=P(v.p.x,v.p.y,v.p.z)
                lo=simd_min(lo,p);hi=simd_max(hi,p)
            }}
            camera=[F((lo+hi)*0.5,1.79/(hi-lo).max()),F(0.53,0.18,0,0)]
        }
        try draw(meshes,camera,label+key,0)
        if key != "Source" {
            var zoom=camera
            zoom[0].w *= 2.6
            if label=="tree" {zoom[0].y+=0.82}
            try draw(meshes,zoom,label+"Detail"+key,0)
            for i in 1...9 { try draw(meshes,zoom,label+"Detail"+key,-i) }
        }
    }
    textures.removeAll()
}
let start=time()
let skin=try read(folder+"swim.skin",Float.self),clip=try read(folder+"swim.clip",Float.self)
let idx=try read(folder+"swim.idx",UInt32.self)
let count=skin.count/9
guard count>0,skin.count==count*9,idx.count%3==0,idx.allSatisfy({$0<count}),clip.count==24*48,clip.allSatisfy({$0.isFinite}),skin.allSatisfy({$0.isFinite}) else {throw CocoaError(.fileReadCorruptFile)}
stats["rigLoadMS"]=time()-start
let reference=try read(folder+"swim.reference",Float.self)
precondition(reference.count==24*count*3)
var peak:Float=0, times=[Double]()
for frame in 0..<24 {
    try autoreleasepool {
        let t=time()
        var positions=[P]()
        for j in 0..<count {
            let a=j*9
            let p=F(vec(skin,a),1)
            let weights=vec(skin,a+3)
            precondition(abs(weights.sum()-1)<0.00001 && weights.min()>=0)
            var q=P.zero
            for k in 0..<3 where weights[k]>0 {
                let base=frame*48+k*16
                for r in 0..<3 {
                    let h=base+r*4
                    q[r]+=weights[k]*simd_dot(p,F(vec(clip,h),clip[h+3]))
                }
            }
            positions.append(q)
        }
        times.append(time()-t)
        let ref=(0..<count).map{vec(reference,(frame*count+$0)*3)}
        for i in 0..<count {peak=max(peak,simd_distance(positions[i],ref[i]))}
        for (label,ps) in [("Source",ref),("Native",positions)] {
            var normals=[P](repeating:.zero,count:count)
            for j in stride(from:0,to:idx.count,by:3) {
                let a=Int(idx[j]),b=Int(idx[j+1]),c=Int(idx[j+2])
                let n=simd_cross(ps[b]-ps[a],ps[c]-ps[a])
                normals[a]+=n;normals[b]+=n;normals[c]+=n
            }
            let vertices=(0..<count).map{ Vertex(p:F(ps[$0],0),n:F(simd_normalize(normals[$0]),0),color:F(vec(skin,$0*9+6),1)) }
            let mesh=Mesh(points:vertices,indices:idx,texture:folder+"stone-body-diff.jpg")
            try draw([mesh],[F(0.025,0,0,3.65),F(-0.35,0.68,0,0)],"rig"+label,frame)
        }
    }
}
precondition(peak<0.00001)
stats["maxPoseMetres"]=peak
stats["skinMS"]=times
stats["draws"]=metrics
try JSONSerialization.data(withJSONObject:stats,options:[.prettyPrinted,.sortedKeys]).write(to:URL(fileURLWithPath:output+"native.json"))
