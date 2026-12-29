// Hierarchical height tiles. The root is always available. Page IDs index
// a bounded, shared height/albedo cache, with -1 indicating a missing tile.
struct CliffView {float4 eye;float4 lens;}; // xy camera, z distance, w requested quality
struct TileVertex {float4 pos [[position]];float3 p;float3 tint;float level;float3 normal;};
kernel void chooseTile(constant CliffView& v [[buffer(0)]],device int const* slots [[buffer(1)]],
 device uint* indices [[buffer(2)]],device atomic_uint *args [[buffer(3)]],uint id [[thread_position_in_grid]]){
 float2 center=float2(id%96,id/96)-float2(47.5,7.5);
 float2 delta=abs(center-v.eye.xy);
 if(any(delta>(v.eye.z+1.5)*v.lens.xy+.51))return;
 float dist=length(float3(delta,v.eye.z));
 uint lod=0;
 if(slots[id]>=0 && v.eye.w>0)lod=v.eye.w>1?2u:(dist<3.91?2u:1u);
 uint slot=atomic_fetch_add_explicit(args+lod*4+1,1,memory_order_relaxed);
 indices[lod*1536+slot]=id;
}
vertex TileVertex cliff(uint vid [[vertex_id]],uint iid [[instance_id]],constant CliffView& v [[buffer(0)]],
 device uint const* indices [[buffer(1)]],device int const* slots [[buffer(2)]],constant uint& level [[buffer(3)]],
 texture2d_array<float,access::read> root [[texture(0)]],texture2d_array<float,access::read> cache [[texture(1)]]){
 uint id=indices[level*1536+iid],n=8u<<(2*level);
 constexpr uint2 corners[6]={{0,0},{1,0},{1,1},{0,0},{1,1},{0,1}};
 uint2 xy=uint2((vid/6)%n,(vid/6)/n)+corners[vid%6];
 float2 u=float2(xy)/float(n);
 float4 data;float3 nrm=float3(0,0,-1);
 if(level==0)data=root.read(xy,id);
 else{
  data=cache.read(xy*(128/n),uint(slots[id]));
  // All boundary vertices lie on the parent's piecewise-linear edge.
  uint2 px=xy*(128/n);
  int2 coord=int2(px);
  uint k=uint(slots[id]);
  int2 sx=int2(2,0),sy=int2(0,2);
  float dx=cache.read(uint2(min(coord+sx,128)),k).x-cache.read(uint2(max(coord-sx,0)),k).x;
  float dy=cache.read(uint2(min(coord+sy,128)),k).x-cache.read(uint2(max(coord-sy,0)),k).x;
  nrm=normalize(float3(-dx*43.,-dy*43.,-1.));
  float edge=min(min(u.x,u.y),min(1.-u.x,1.-u.y));
  if(edge<.115){
    float2 grid=u*8.;
    uint2 a=uint2(grid);
    uint2 b=min(a+1,uint2(8));
    float border=mix(mix(root.read(a,id).x,root.read(uint2(b.x,a.y),id).x,fract(grid.x)),
      mix(root.read(uint2(a.x,b.y),id).x,root.read(b,id).x,fract(grid.x)),fract(grid.y));
    data.x=mix(border,data.x,smoothstep(0.,.095,edge));
  }
 }
 float2 loc=float2(id%96,id/96)-float2(48,8)+u;
 float z=1.65*(.55-data.r);
 float w=v.eye.z+z;
 TileVertex o;
 o.p=float3(loc,z);o.pos=float4((loc-v.eye.xy)/v.lens.xy,w-.03,w);
 o.normal=nrm;o.tint=data.gba;o.level=level;return o;
}
fragment half4 rockFace(TileVertex in [[stage_in]],constant CliffView& v [[buffer(0)]]){
 float3 n=normalize(cross(dfdx(in.p),dfdy(in.p)));
 if(n.z>0)n=-n;
 if(in.level>0)n=normalize(mix(n,in.normal,.78));
 float3 L=normalize(float3(-.76,.68,-.36));
 float d=saturate(dot(n,L));
 float occlusion=saturate(.79-in.p.z*1.73);
 float3 base=pow(in.tint,float3(2.2));
 float3 albedo=mix(base,base*float3(.5,.78,.23),smoothstep(.38,.94,n.y)*noise(in.p.xy*5.));
 float minerals=noise(in.p.xy*15)+.45*noise(in.p.xy*85);
 albedo*=mix(float3(.46,.52,.62),float3(1.,.89,.73),smoothstep(.16,.94,minerals));
 float3 color=albedo*(float3(.26,.35,.51)*occlusion+float3(2.6,1.98,1.25)*d)*occlusion;
 if(v.lens.z>0)color=mix(color,in.level==2?float3(.14,.8,.42):in.level==1?float3(.67,.36,.07):float3(.17,.28,.81),.4);
 return half4(half3(pow(color/(1.+color),float3(.4545))),1);
}
