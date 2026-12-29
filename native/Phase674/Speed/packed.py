"""Batch the same indirect paths by ray count. No change to per-pixel RNG."""
from build import change

def transport(s):
    s=change(s,'kernel void valleyPaths(','''struct PathCell {float4 positionZ, normalID, direction;};
kernel void valleyPaths(device PathCell* cells [[buffer(8)]],
 device atomic_uint* totals [[buffer(9)]],device uint* order [[buffer(10)]],
 ''')
    return change(s,' for(int k=0;k<rays;k++){',''' uint bin=(river?0u:1u)+(rays>4?2u:0u);
 float depth=dot(p-eye,v.fwd.xyz);
 cells[idx]={float4(p,depth),float4(n,as_type<float>(idx)),float4(d,0)};
 uint slot=atomic_fetch_add_explicit(totals+bin,1u,memory_order_relaxed);
 order[bin*w*h+slot]=idx;
}
kernel void packedPaths(primitive_acceleration_structure accel [[buffer(0)]],
 device const Vertex *mesh [[buffer(1)]],constant View& v [[buffer(2)]],constant uint& pass [[buffer(3)]],
 device const PathCell* cells [[buffer(8)]],device const uint* totals [[buffer(9)]],
 device const uint* order [[buffer(10)]],
 texture2d<half,access::write> dst [[texture(0)]],
 array<texture2d<float>,3> maps [[texture(1)]],uint2 loc [[thread_position_in_grid]]){
 uint bin=loc.y, w=dst.get_width(),h=dst.get_height();
 if(loc.x>=totals[bin])return;
 uint idx=order[bin*w*h+loc.x];
 PathCell cell=cells[idx];
 float3 p=cell.positionZ.xyz,d=cell.direction.xyz,n=cell.normalID.xyz;
 float3 eye=v.eye.xyz;
 uint2 ij=uint2(idx%w,idx/w);
 uint seed=(idx+13u)*2654435761u+pass*2246822519u;
 bool river=(bin&1u)==0;
 int rays=(river?2:4)*(bin>=2?3:1);
 float3 color=0.;
 for(int k=0;k<rays;k++){''')

def renderer(s):
    s=change(s,'"valleyPaths", "gatherValley"','"valleyPaths", "packedPaths", "gatherValley"')
    s=change(s,'  var guides: [MTLBuffer]','  let cells, totals, order: MTLBuffer\n  var guides: [MTLBuffer]')
    s=change(s,'    rawGI = d.makeTexture(descriptor:gi)!','''    cells = d.makeBuffer(length:gi.width*gi.height*48,options:.storageModePrivate)!
    totals = d.makeBuffer(length:16,options:.storageModePrivate)!
    order = d.makeBuffer(length:gi.width*gi.height*16,options:.storageModePrivate)!
    rawGI = d.makeTexture(descriptor:gi)!''')
    return change(s,'    guides.reduce(0)','    cells.allocatedSize + totals.allocatedSize + order.allocatedSize + guides.reduce(0)')

def swift(s):
    s=change(s,'    for i in 0..<rounds {','''    for i in 0..<rounds {
      let reset = cmd.makeBlitCommandEncoder()!
      reset.fill(buffer:target.totals,range:0..<16,value:0)
      reset.endEncoding()''')
    return change(s,'      dispatch(e, target)\n      e.setComputePipelineState(compute["gatherValley"]!)','''      e.setBuffer(target.cells,offset:0,index:8)
      e.setBuffer(target.totals,offset:0,index:9)
      e.setBuffer(target.order,offset:0,index:10)
      dispatch(e, target)
      e.setComputePipelineState(compute["packedPaths"]!)
      e.dispatchThreads(MTLSize(width:target.rawGI.width*target.rawGI.height,height:4,depth:1),
                        threadsPerThreadgroup:MTLSize(width:64,height:1,depth:1))
      e.setComputePipelineState(compute["gatherValley"]!)''')
