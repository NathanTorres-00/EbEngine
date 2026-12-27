// Forward sunlight from a 10 m square into four horizontal receivers.
// The 8 m crop drops rays outside the pool. No periodic wrap or feedback.
inline float poolHeight(texture2d<float> flow,float2 p,float t){
 return current(flow,p).x+.004*sin(2*p.x+1.4*p.y+3*t);
}
kernel void poolPhotons(device atomic_uint* flux [[buffer(0)]],constant View& v [[buffer(1)]],
 constant uint& width [[buffer(2)]],texture2d<float> flow [[texture(0)]],uint2 id [[thread_position_in_grid]]){
 float2 p=float2(2,6)+(float2(id)+.5f)*(10.f/float(width));
 float h=poolHeight(flow,p,v.fwd.w);
 float2 e=float2(.024,0);
 float dx=poolHeight(flow,p+e,v.fwd.w)-poolHeight(flow,p-e,v.fwd.w);
 float dz=poolHeight(flow,p+e.yx,v.fwd.w)-poolHeight(flow,p-e.yx,v.fwd.w);
 float3 n=normalize(float3(-dx,.048,-dz));
 float3 l=v.light.xyz;
 float ci=dot(n,l);
 if(ci<=0.f)return;
 float3 d=refract(-l,n,1.f/1.333f);
 if(d.y>=-.01f)return;
 float weight=ci/max(.01f,l.y*n.y)*(1.f-dielectric(ci,1.f/1.333f));
 for(int k=0;k<4;k++){
   float t=(h+.25f+.25f*k)/(-d.y);
   if(t<=0)continue;
   float2 q=(p+t*d.xz-float2(3,7))*32.f-.5f;
   int2 a=int2(floor(q));
   float2 f=fract(q);
   for(int y=0;y<2;y++)for(int x=0;x<2;x++){
     int2 dest=a+int2(x,y);
     if(any(dest<0)||any(dest>=256))continue;
     uint energy=uint(round(4096*weight*(x?f.x:1-f.x)*(y?f.y:1-f.y)));
     atomic_fetch_add_explicit(flux+(dest.y*256+dest.x)*4+k,energy,memory_order_relaxed);
   }
 }
}
kernel void poolFilter(device const uint4* flux [[buffer(0)]],constant uint& width [[buffer(2)]],
 texture2d<float,access::write> output [[texture(1)]],uint2 id [[thread_position_in_grid]]){
 float4 sum=0;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
   int2 p=clamp(int2(id)+int2(x,y),int2(0),int2(255));
   sum+=float4(flux[p.x+p.y*256])*float((x?1:2)*(y?1:2));
 }
 float scale=float(width)/320.f;
 output.write(sum/(65536.f*scale*scale),id);
}
