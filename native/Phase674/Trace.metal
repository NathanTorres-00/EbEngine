#include <metal_stdlib>
#include <metal_raytracing>
using namespace metal;
using namespace metal::raytracing;
#include "Conductor.metal"
struct Vertex {float4 p,color;};
struct Pixel {float4 mean,m2,direct,primary;};
struct Config {uint width,first,last,seed,depth,mis,salt;};
uint mixbits(uint x){
 x^=x>>16;x*=0x7feb352du;x^=x>>15;x*=0x846ca68bu;return x^(x>>16);
}
float sample1(uint key,uint dim){
 return (float(mixbits(key^mixbits(dim))>>9)+.5f)/8388608.f;
}
float3 cosineRay(float3 n,float a,float b){
 float3 t=normalize(cross(abs(n.y)<.99?float3(0,1,0):float3(1,0,0),n));
 return sqrt(a)*(cos(2*M_PI_F*b)*t+sin(2*M_PI_F*b)*cross(n,t))+sqrt(1-a)*n;
}
float powerWeight(float a,float b){return a*a/(a*a+b*b);}
kernel void trace(primitive_acceleration_structure tree [[buffer(0)]],device const Vertex *mesh [[buffer(1)]],
 device Pixel *out [[buffer(2)]],constant Config &c [[buffer(3)]],uint2 xy [[thread_position_in_grid]]){
 uint i=xy.x+xy.y*c.width;
 Pixel r=out[i];
 intersector<triangle_data> test;
 for(uint s=c.first;s<c.last;s++){
  uint key=mixbits(i^mixbits(c.seed)^c.salt)^mixbits(s);
  float2 q=((float2(xy)+float2(sample1(key,0),sample1(key,1)))/c.width-.5f)*float2(2,-2);
  float3 o=float3(0,1,-3.2),d=normalize(float3(q*.34f,1));
  float3 throughput=1,L=0,direct=0;
  float prev=0;
  bool inside=false;
  for(uint k=0;k<=c.depth;k++){
   uint dim=8+k*8;
   auto h=test.intersect(ray(o,d,.00002f,100.f),tree);
   if(h.type==intersection_type::none)break;
   if(s==0&&k==0)r.primary=float4(h.distance,h.triangle_barycentric_coord,h.primitive_id+1);
   uint j=h.primitive_id*3;
   float3 p=o+h.distance*d;
   float3 n=normalize(cross(mesh[j+1].p.xyz-mesh[j].p.xyz,mesh[j+2].p.xyz-mesh[j].p.xyz));
   if(dot(n,d)>0)n=-n;
   uint mode=uint(mesh[j].p.w);
   float3 albedo=mesh[j].color.xyz;
   if(inside)throughput*=exp(-float3(.6,.15,.08)*h.distance);
   if(mode==1){
    float lightPdf=h.distance*h.distance/(.3844f*max(abs(d.y),1e-7f));
    float3 contribution=throughput*albedo*(prev>0&&c.mis?powerWeight(prev,lightPdf):1.f);
    L+=contribution;
    if(k<=1)direct+=contribution;
    break;
   }
   if(k==c.depth)break;
   prev=0;
   if(mode==4){
    if(!conductor(n,d,throughput,sample1(key,dim+2),sample1(key,dim+3)))break;
   }else if(mode==2){
    d=reflect(d,n);
   }else if(mode==3){
    float eta=inside?1.5f:1.f/1.5f,ci=-dot(d,n);
    float ct2=1-eta*eta*(1-ci*ci);
    float ct=sqrt(max(0.f,ct2));
    float rs=(eta*ci-ct)/(eta*ci+ct),rp=(ci-eta*ct)/(ci+eta*ct);
    if(ct2<=0||sample1(key,dim+4)<.5f*(rs*rs+rp*rp))d=reflect(d,n);
    else{d=normalize(eta*d+(eta*ci-ct)*n);throughput*=eta*eta;inside=!inside;}
   }else{
    if(c.mis){
     float3 delta=float3(.62f*(sample1(key,dim)-.5f),1.99f,1+.62f*(sample1(key,dim+1)-.5f))-p;
     float dist=length(delta);
     float3 wi=delta/dist;
     float pdf=max(dot(n,wi),0.f)/M_PI_F;
     float lp=dist*dist/(.3844f*max(abs(wi.y),1e-7f));
     if(pdf>0&&dist>.0001f&&test.intersect(ray(p,wi,.00002f,dist-.00005f),tree).type==intersection_type::none){
      float3 add=throughput*albedo*14.f*(pdf/lp)*powerWeight(lp,pdf);
      L+=add;
      if(!k)direct+=add;
     }
    }
    d=cosineRay(n,sample1(key,dim+2),sample1(key,dim+3));
    prev=max(0.f,dot(n,d))/M_PI_F;
    throughput*=albedo;
   }
   o=p;
  }
  float3 diff=L-r.mean.xyz;
  r.mean.xyz+=diff/float(s+1);
  r.m2.xyz+=diff*(L-r.mean.xyz);
  r.direct.xyz+=(direct-r.direct.xyz)/float(s+1);
  r.mean.w=s+1;
  r.m2.w+=any(!isfinite(L))||any(L<0)?1:0;
 }
 out[i]=r;
}
