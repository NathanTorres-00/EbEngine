// World-space irradiance and camera paths use the same immutable triangle buffer.
#include <metal_raytracing>
using namespace metal::raytracing;
struct Contact { float d; float3 n; float3 albedo; float id; uint triangle; };
float rnd(thread uint &state) {
 state=state*747796405u+2891336453u;
 uint q=((state>>((state>>28u)+4u))^state)*277803737u;
 return float((q>>22u)^q)*2.3283064e-10f;
}
float3 hemisphere(float3 n,thread uint &seed){
 float a=6.2831853*rnd(seed),k=rnd(seed);
 float3 x=normalize(cross(abs(n.y)<0.99?float3(0,1,0):float3(1,0,0),n));
 return sqrt(k)*(cos(a)*x+sin(a)*cross(n,x))+sqrt(1-k)*n;
}
Contact shoot(float3 o,float3 d,primitive_acceleration_structure accel,device const Vertex *mesh){
 intersector<triangle_data> query;
 auto res=query.intersect(ray(o,d,.001f,120.f),accel);
 Contact h={130.,float3(0),float3(0),-1.,0};
 if(res.type==intersection_type::none) return h;
 h.triangle=res.primitive_id+1;
 uint i=res.primitive_id*3;
 float2 bc=res.triangle_barycentric_coord;
 float3 w=float3(1.-bc.x-bc.y,bc);
 float4 n=mesh[i].n*w.x+mesh[i+1].n*w.y+mesh[i+2].n*w.z;
 h.d=res.distance; h.n=normalize(n.xyz);if(dot(h.n,d)>0.)h.n=-h.n;
 float m=mesh[i].p.w; h.id=m;
 h.albedo=m<.5?float3(.13,.125,.06):m<1.5?float3(.19,.185,.165)*n.w:m<2.5?float3(.135,.10,.07):m<4.9?float3(.10,.14,.03):m<5.5?float3(.045,.066,.028):float3(.085,.105,.03);
 return h;
}
bool sunlit(float3 p,float3 L,primitive_acceleration_structure accel){
 intersector<triangle_data> query; query.accept_any_intersection(true);
 return query.intersect(ray(p,L,.002f,75.f),accel).type==intersection_type::none;
}
float3 skyLight(float3 d,float3 L){
#if STAGE >= 12
 // The visible sky lights the valley, so shaded colour agrees with the background.
 return d.y>0.?min(sky(d,L),4.):float3(.20,.215,.13);
#endif
 return mix(float3(.68,.78,.9),float3(.21,.42,.78),saturate(d.y))+
 float3(1.25,.86,.42)*pow(saturate(dot(d,L)),14.);
}
// Each group bakes one cell. Keep directional visibility and reflected light separate.
kernel void irradiance(primitive_acceleration_structure accel [[buffer(0)]],
 device const Vertex *mesh [[buffer(1)]],constant View &v [[buffer(2)]],
 texture3d<half,access::write> probes [[texture(0)]],
 uint3 cell [[threadgroup_position_in_grid]], uint lane [[thread_index_in_threadgroup]]){
 threadgroup float4 partial[64];
 float3 p=(float3(cell)+.5)*.30-float3(6.,1.2,5.1);
 float3 L=v.light.xyz;
 float4 result=0;
 uint seed=lane+cell.x*64+cell.y*2560+cell.z*30720;
 for(int j=0;j<2;j++){
  float y=(float(lane*2+j)+.5)/64.-1.;
  float az=float(lane*2+j)*2.39996323;
  float3 d=float3(sqrt(1.-y*y)*cos(az),y,sqrt(1.-y*y)*sin(az));
  float3 o=p,through=1.;
  for(int bounce=0;bounce<3;bounce++){
   Contact hit=shoot(o,d,accel,mesh);
   if(hit.id<0){
    if(bounce==0)result.w+=max(0.f,y)*4;
    else result.rgb+=through*skyLight(d,L);
    break;
   }
   if(bounce==2)break;
   o+=d*hit.d+hit.n*.003;
   through*=hit.albedo;
   float nl=saturate(dot(hit.n,L));
   if(nl>0&&sunlit(o,L,accel))result.rgb+=through*nl*float3(7.4,5.57,3.44)/M_PI_F;
   d=hemisphere(hit.n,seed);
  }
 }
 partial[lane]=result;
 for(uint k=32;k>0;k/=2){
  threadgroup_barrier(mem_flags::mem_threadgroup);
  if(lane<k)partial[lane]+=partial[lane+k];
 }
 if(lane==0)probes.write(half4(partial[0]/128.),cell);
}

// Unpolarized dielectric Fresnel. Handle total internal reflection before refract.
float dielectric(float ci,float eta){
 float ct2=1.-eta*eta*(1.-ci*ci);
 if(ct2<=0)return 1.;
 float ct=sqrt(ct2);
 float rs=(eta*ci-ct)/(eta*ci+ct),rp=(ci-eta*ct)/(ci+eta*ct);
 return .5*(rs*rs+rp*rp);
}
float ball(float3 o,float3 d,float3 center,float radius){
 float3 q=o-center;
 float b=dot(q,d),delta=b*b-dot(q,q)+radius*radius;
 if(delta<0)return 150.;
 float x=sqrt(delta);
 return -b-x>.001?-b-x:-b+x>.001?-b+x:150.;
}
float3 tracePath(float3 o,float3 d,float3 L,float time,thread uint& seed,
 primitive_acceleration_structure accel,device const Vertex *mesh,
 array<texture2d<float>,3> maps,bool glass,bool directOnly){
 float3 energy=1.,sum=0.;
 bool wet=false,inside=false;
 const float3 center=float3(.13,.48,-.97);
 float index=1.51;
 if(glass){
  int band=min(2,int(rnd(seed)*3));
  energy=0;energy[band]=3.;index+=.013*(band-1);
 }
 for(int depth=0;depth<7;depth++){
  Contact hit=shoot(o,d,accel,mesh);
  float glassT=glass?ball(o,d,center,.415):150.;
  float surface=-o.y/d.y;
  if(surface<.0001||surface>44)surface=150.;
  float len=min(hit.d,min(glassT,surface));
  if(inside)energy*=exp(-float3(.68,.13,.22)*len);
  if(wet)energy*=exp(-float3(2.85,1.06,.76)*len);
  if(depth==0){
   float3 horizon=fog(float3(0),d,min(28.,len),L);
   sum+=energy*horizon;energy*=exp(-.012*min(28.,len));
  }
  if(len>120.){
   sum+=energy*skyLight(d,L);break;
  }
  o+=len*d;
  if(len==surface||len==glassT){
   bool water=len==surface;
   float3 n;
   if(water){
    float h=ripples(o.xz,time);
    n=normalize(float3(.51*(h-ripples(o.xz+float2(.012,0),time)),1,.52*(h-ripples(o.xz+float2(0,.012),time))));
   }else n=normalize(o-center);
   if(dot(d,n)>0)n=-n;
   float eta=water?(wet?1.333:1./1.333):(inside?index:1./index);
   if(rnd(seed)<dielectric(saturate(-dot(n,d)),eta)) d=reflect(d,n);
   else {
    d=refract(d,n,eta);
    if(water)wet=!wet;else inside=!inside;
   }
   o+=.0015*d;continue;
  }
  float3 n=hit.n,base=hit.albedo;
  if(hit.id<2.5){
   int i=clamp(int(hit.id+.5),0,2);
   float3 a=abs(n);
   float2 st=a.y>max(a.x,a.z)?o.xz:a.x>a.z?o.zy:o.xy;
   st*=i==0?.48:i==1?.95:.36;
   base=maps[i].sample(tiled,st,level(depth==0?1.:3.)).rgb;
   base*=i==1?hit.albedo.x/.26:1.;
   base*=mix(.45,1.f,smoothstep(.01,.28,o.y));
  }
  float3 sun=normalize(L+.005*hemisphere(L,seed));
  float nl=dot(n,sun);
  bool leaf=hit.id>2.5&&hit.id<4.9;
  float3 diffuse=base*(leaf?.68:1.);
  if((nl>0||leaf)&&sunlit(o+.003*sun,sun,accel)){
   float3 kd=nl>0?diffuse:base*float3(.54,.38,.12);
   float3 damp=wet?exp(-abs(o.y)*float3(2.85,1.06,.76)/sun.y):float3(1);
   sum+=energy*kd*abs(nl)*float3(7.4,5.57,3.44)*damp/M_PI_F;
  }
  if(directOnly)break;
  if(leaf && rnd(seed)<.32){
   n=-n; energy*=base*float3(.54,.38,.12)/.32;
  }else energy*=base;
  d=hemisphere(n,seed);o+=.002*n;
  if(depth>=2){
   float p=clamp(max(energy.x,max(energy.y,energy.z)),.06,.95);
   if(rnd(seed)>=p)break;
   energy/=p;
  }
 }
 return sum;
}
#if STUDY_WATERSHED
#include "Reference.metal"
#endif
kernel void cameraPaths(
#if STUDY_WATERSHED
 texture2d<float> grid [[texture(4)]],
#endif
 primitive_acceleration_structure accel [[buffer(0)]],
 device const Vertex *mesh [[buffer(1)]],constant View &v [[buffer(2)]],
 constant uint4& settings [[buffer(3)]],
 texture2d<float,access::read_write> accum [[texture(0)]],
 array<texture2d<float>,3> maps [[texture(1)]],uint2 tid [[thread_position_in_grid]]){
 tid.y+=settings.w;
 uint w=accum.get_width(),h=accum.get_height();
 if(tid.x>=w||tid.y>=h)return;
 float3 sum=settings.x==0?float3(0):accum.read(tid).rgb*float(settings.x);
 for(uint k=0;k<settings.y;k++){
  uint seed=(tid.x+tid.y*w)*2654435761u+(settings.x+k)*2246822519u;
#if STUDY_WATERSHED
  seed^=STUDY_SEED;
#endif
  float2 px=float2(tid)+float2(rnd(seed),rnd(seed));
  float2 q=(px/float2(w,h))*float2(2,-2)+float2(-1,1);
  float3 d=normalize(v.fwd.xyz+q.x/v.right.w*v.right.xyz+q.y/v.up.w*v.up.xyz);
#if STUDY_WATERSHED
  float theta=6.2831853*rnd(seed),radius=v.params.x*sqrt(rnd(seed));
  float3 lens=radius*(cos(theta)*v.right.xyz+sin(theta)*v.up.xyz);
  d=normalize(d*(v.params.y/dot(v.fwd.xyz,d))-lens);
  float3 col=watershed(v.eye.xyz+lens,d,v.light.xyz,v.fwd.w,seed,accel,mesh,maps,grid);
#elif STUDY_IDS
  Contact probe=shoot(v.eye.xyz,d,accel,mesh);
  float3 col=float3(abs(probe.id-1.27)<.001,probe.id/24.f,probe.d/100.f);
#else
  float3 col=tracePath(v.eye.xyz,d,v.light.xyz,v.fwd.w,seed,accel,mesh,maps,settings.z==1,settings.z==2);
#endif
#if STUDY_WATERSHED
  // Preserve non-finite radiance for rejection by the float checkpoint reader.
  sum+=col;
#else
  sum+=select(float3(0),col,isfinite(col));
#endif
 }
 accum.write(float4(sum/float(settings.x+settings.y),1.),tid);
}

// Sparse, camera-dependent indirect illumination. The static acceleration
// structure supplies the primary normal. The final surface is depth tested
// against the animated visibility buffer in resolve.
// Normal and static primitive ID, then depth, accepted history age,
 // reprojection distance in grid cells and rejection (0 retained, 1 rejected, 2 reset).
struct Guide {float4 surface,state;};
kernel void valleyPaths(
#if EB_FEATURES & 32768
 device const Guide *previous [[buffer(5)]],constant View& before [[buffer(6)]],constant uint& consecutive [[buffer(7)]],
#endif
 device Guide *currentGuide [[buffer(4)]],primitive_acceleration_structure accel [[buffer(0)]],
 device const Vertex *mesh [[buffer(1)]],constant View& v [[buffer(2)]],constant uint& pass [[buffer(3)]],
 texture2d<half,access::write> dst [[texture(0)]],
 array<texture2d<float>,3> maps [[texture(1)]], uint2 ij [[thread_position_in_grid]]){
 uint w=dst.get_width(),h=dst.get_height();
 if(ij.x>=w||ij.y>=h)return;
 float2 uv=(float2(ij)+.5)/float2(w,h);
 float2 q=uv*float2(2,-2)+float2(-1,1);
 float3 d=normalize(v.fwd.xyz+v.right.xyz*q.x/v.right.w+v.up.xyz*q.y/v.up.w);
 float3 eye=v.eye.xyz;
 Contact hit=shoot(eye,d,accel,mesh);
 float3 p=eye+d*hit.d;
 uint idx=ij.x+w*ij.y;
 currentGuide[idx].surface=float4(0);
 currentGuide[idx].state=float4(0);
 bool river=eye.y>.04 && d.y<-.001 && -eye.y/d.y<min(hit.d,24.f);
 if(river)p=eye-d*eye.y/d.y;
 if(!river && (hit.id<0. || hit.d>46. || p.y<0.)){
   dst.write(half4(0.),ij);return;
 }
 uint seed=(ij.x+w*ij.y+13u)*2654435761u+pass*2246822519u;
 float3 n=river?float3(0,1,0):hit.n;
 currentGuide[idx].surface=float4(n,river?-1.f:float(hit.triangle));
 // A sward shares its light. One blade must not decide the value of a whole cell.
 if(!river&&hit.id>2.5)n=normalize(mix(n,float3(0,1,0),.55));
 float3 color=0.;
 int rays=river?2:4;
#if EB_FEATURES & 32768
 // Spend additional, independent directions where a freshly visible feature
 // cannot safely recover a sample from the previous frame.
 if(consecutive){
   float3 delta=p-before.eye.xyz;
   float zz=dot(delta,before.fwd.xyz);
   float2 proj=float2(dot(delta,before.right.xyz)*before.right.w,dot(delta,before.up.xyz)*before.up.w)/max(.001f,zz);
   int2 cell=int2(floor((.5+float2(.5,-.5)*proj)*float2(w,h)));
   bool reuse=false;
   if(zz>0 && all(cell>=0) && all(cell<int2(w,h))){
      Guide prev=previous[cell.y*w+cell.x];
      float error=abs(abs(prev.state.x)-zz);
      float facing=dot(currentGuide[idx].surface.xyz,prev.surface.xyz);
      reuse=(river?prev.state.x<0:prev.state.x>0)&&facing>.90&&error<.02+.022*zz;
   }
   if(!reuse)rays*=3;
 }
#endif
 for(int k=0;k<rays;k++){
    float3 outDir=hemisphere(n,seed);
    if(river)outDir=normalize(reflect(d,n)+outDir*.052);
    float3 light=tracePath(p+n*.008,outDir,v.light.xyz,v.fwd.w,seed,accel,mesh,maps,false,false);
    color+=select(float3(0),clamp(light,0.,4.),isfinite(light));
 }
 float z=dot(p-eye,v.fwd.xyz);
 dst.write(half4(float4(color/float(rays),river?-z:z)),ij);
}
// Reproject last frame's light grid. The view is known exactly, so only depth can disagree.
kernel void gatherValley(device const Guide *oldGuide [[buffer(3)]],device Guide *guides [[buffer(4)]],constant uint& guarded [[buffer(5)]],texture2d<half,access::read> fresh [[texture(0)]],
 texture2d<half,access::read> past [[texture(1)]],texture2d<half,access::write> dst [[texture(2)]],
 constant View& v [[buffer(0)]],constant View& was [[buffer(1)]],constant float& share [[buffer(2)]],
 uint2 ij [[thread_position_in_grid]]){
 int2 size=int2(fresh.get_width(),fresh.get_height());
 if(any(int2(ij)>=size))return;
 float4 now=float4(fresh.read(ij));
 float blend=share<0.?.10:share; // negative means steady state
 uint ix=ij.x+size.x*ij.y;
 float4 surface=guides[ix].surface;
 guides[ix].state=float4(now.a,now.a==0?0:1,0,share>=0?2:1);
 if(now.a==0.||blend>=1.){dst.write(half4(now),ij);return;}
 float z=abs(now.a);
 float2 q=(float2(ij)+.5)/float2(size)*float2(2,-2)+float2(-1,1);
 float3 p=v.eye.xyz+z*(v.fwd.xyz+v.right.xyz*q.x/v.right.w+v.up.xyz*q.y/v.up.w)-was.eye.xyz;
 float zz=dot(p,was.fwd.xyz);
 if(zz<=0.){dst.write(half4(now),ij);return;}
 float2 st=float2(dot(p,was.right.xyz)*was.right.w,dot(p,was.up.xyz)*was.up.w)/zz;
 float2 at=(.5+float2(.5,-.5)*st)*float2(size)-.5;
 int2 a=int2(floor(at));float2 f=at-float2(a);
 float3 sum=0.;float total=0.,age=0.;
 float travel=length(at-float2(ij));
 guides[ix].state.z=travel;
 for(int y=0;y<2;y++)for(int x=0;x<2;x++){
  int2 k=a+int2(x,y);
  if(any(k<0)||any(k>=size))continue;
  float4 h=float4(past.read(uint2(k)));
  if(h.a*now.a<=0.)continue;
  float w=(x?f.x:1.-f.x)*(y?f.y:1.-f.y)*saturate(1.6-abs(abs(h.a)-zz)/(.12*zz+.02));
  Guide old=oldGuide[k.x+k.y*size.x];
  if(guarded && share<0.){
   bool same=old.surface.w==surface.w;
   float facing=dot(old.surface.xyz,surface.xyz);
   float error=abs(abs(h.a)-zz);
   // Permit an adjacent triangle only when it is coplanar at this footprint.
   if(!same && (facing<.965 || error>.018+.018*zz))continue;
   if(facing<.72 || error>.024+.045*zz)continue;
   w*=smoothstep(.72,.96,facing);
  }
  age+=w*old.state.y;
  sum+=h.rgb*w;total+=w;
 }
 if(total>.05){
  float lengthHistory=min(24.f,1+age/total);
  guides[ix].state.y=lengthHistory;
  guides[ix].state.w=0;
  if(guarded && share<0.)blend=max(blend,1./lengthHistory);
 }
 if(now.a<0.)blend=max(blend,.25); // reflected light depends on the view
 float3 col=total>.05?mix(sum/total,now.rgb,max(blend,1.-saturate(total*3.))):now.rgb;
 dst.write(half4(half3(col),half(now.a)),ij);
}
kernel void filterValley(texture2d<half,access::read> src [[texture(0)]],
 texture2d<half,access::write> dst [[texture(1)]],uint2 ij [[thread_position_in_grid]]){
 int2 size=int2(src.get_width(),src.get_height());
 if(any(int2(ij)>=size))return;
 float z=src.read(ij).a;
 float3 sum=0.;float weight=0.;
 for(int y=-4;y<=4;y++)for(int x=-4;x<=4;x++){
    float4 v=float4(src.read(uint2(clamp(int2(ij)+int2(x,y),int2(0),size-1))));
    float w=exp(-.13*(x*x+y*y)-abs(z-v.a)/(.035+.06*abs(z)));
    sum+=w*v.rgb;weight+=w;
 }
 dst.write(half4(float4(sum/weight,z)),ij);
}
