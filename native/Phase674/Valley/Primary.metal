// Unjittered film-center rays. Preserve triangle coordinates and interpolated material data.
kernel void primaryProbe(primitive_acceleration_structure tree [[buffer(0)]],
 device const Vertex* mesh [[buffer(1)]],constant View& v [[buffer(2)]],
 device float4* result [[buffer(3)]],uint2 p [[thread_position_in_grid]],uint2 extent [[threads_per_grid]]){
 float2 q=((float2(p)+.5)/float2(extent))*float2(2,-2)+float2(-1,1);
 float3 d=normalize(v.fwd.xyz+v.right.xyz*(q.x/v.right.w)+v.up.xyz*(q.y/v.up.w));
 intersector<triangle_data> query;
 auto hit=query.intersect(ray(v.eye.xyz,d,.001,120.f),tree);
 uint idx=(p.x+p.y*extent.x)*2;
 result[idx]=0;result[idx+1]=0;
 if(hit.type==intersection_type::none)return;
 uint j=hit.primitive_id*3;
 float2 b=hit.triangle_barycentric_coord;
 float3 w=float3(1-b.x-b.y,b);
 float4 n=mesh[j].n*w.x+mesh[j+1].n*w.y+mesh[j+2].n*w.z;
 result[idx]=float4(hit.primitive_id+1,hit.distance,b);
 result[idx+1]=float4(mesh[j].p.w*w.x+mesh[j+1].p.w*w.y+mesh[j+2].p.w*w.z,n.w,n.x,n.y);
}
