// Each work item covers a fixed group of triangles in the immutable source mesh.
// Keep original vertex IDs so one set of textures, normals and ray data suffices.
constant uint chunkSize=CLUSTER_VERTICES;
struct Bounds {float4 sphere;};
kernel void boundMesh(device const Vertex* vertices [[buffer(0)]],
 device Bounds* boxes [[buffer(1)]],constant uint& count [[buffer(2)]],
 uint i [[thread_position_in_grid]]){
 float3 lo=vertices[i*chunkSize].p.xyz,hi=lo;
 for(uint j=i*chunkSize+1;j<min((i+1)*chunkSize,count);j++){
  float3 p=vertices[j].p.xyz;lo=min(lo,p);hi=max(hi,p);
 }
 boxes[i].sphere=float4((lo+hi)*.5,length(hi-lo)*.5+.002);
}
vertex float4 cover(uint id [[vertex_id]],device const Vertex* verts [[buffer(0)]],constant View& v [[buffer(1)]]){
 float3 p=verts[id].p.xyz-v.eye.xyz;
 float z=dot(p,v.fwd.xyz);
 return float4(dot(p,v.right.xyz)*v.right.w,dot(p,v.up.xyz)*v.up.w,z-.035,z);
}
kernel void selectClusters(device Bounds const *boxes [[buffer(0)]],constant View& v [[buffer(1)]],
 device atomic_uint *draw [[buffer(2)]],device uint *list [[buffer(3)]],
 depth2d<float,access::read> coverDepth [[texture(0)]],uint i [[thread_position_in_grid]]){
 list[i]=0;
 float4 b=boxes[i].sphere;
 float3 p=b.xyz-v.eye.xyz;
 float z=dot(v.fwd.xyz,p),r=b.w+.05;
 float2 q=float2(dot(v.right.xyz,p),dot(v.up.xyz,p))*float2(v.right.w,v.up.w);
 // Include aperture, pixel jitter, and the extent of the sphere in each plane.
 float2 reach=r*float2(v.right.w,v.up.w);
 if(z+r<.035 || any(abs(q)-reach>z+r+.03*max(z,0.f)) || (v.eye.w<0&&b.y+r<0)){
   atomic_fetch_add_explicit(draw+4,1,memory_order_relaxed);return;
 }
 if(v.eye.w>0 && v.params.w>0 && z>r+.12){
   float2 center=q/z;
   float2 radius=(reach+r*abs(center))/(z-r)+.024;
   float2 dims=float2(coverDepth.get_width(),coverDepth.get_height());
   center=center*float2(.5,-.5)+.5;
   int2 a=int2(floor((center-radius*.5)*dims));
   int2 end=int2(ceil((center+radius*.5)*dims));
   if(all(a>=0)&&all(end<int2(dims))&&all(end-a<=24)){
    bool hidden=true;
    float nearest=1.-.035/(z-r-.08);
    for(int y=a.y;y<=end.y&&hidden;y++)for(int x=a.x;x<=end.x;x++){
      if(coverDepth.read(uint2(x,y))>=nearest){hidden=false;break;}
    }
    if(hidden){atomic_fetch_add_explicit(draw+5,1,memory_order_relaxed);return;}
   }
 }
 list[i]=1;
}

// Source order matters when nearly coplanar surfaces tie on depth. One block
// handles 256 clusters, then the small block-count array yields global offsets.
kernel void localOffsets(device uint* mask [[buffer(0)]],device uint* blocks [[buffer(1)]],
 constant uint& n [[buffer(2)]],uint block [[thread_position_in_grid]]){
 uint count=0;
 for(uint i=block*256;i<min(n,block*256+256);i++){
    if(mask[i]!=0)mask[i]=++count;
 }
 blocks[block]=count;
}
kernel void gather(device const uint* mask [[buffer(0)]],device const uint* blocks [[buffer(1)]],
 device uint* list [[buffer(2)]],device uint* draw [[buffer(3)]],constant uint& n [[buffer(4)]],
 uint block [[thread_position_in_grid]]){
 uint base=0;
 for(uint k=0;k<block;k++)base+=blocks[k];
 for(uint i=block*256;i<min(n,block*256+256);i++){
   if(mask[i]!=0)list[base+mask[i]-1]=i*chunkSize;
 }
 if((block+1)*256>=n)draw[0]=(base+blocks[block])*chunkSize;
}
