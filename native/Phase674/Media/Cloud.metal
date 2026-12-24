#include <metal_stdlib>
using namespace metal;
constexpr sampler linearZero(coord::normalized,address::clamp_to_zero,filter::linear);
float density(texture3d<half> field,float3 p,constant float4 &lo){
 float3 st=((p-lo.xyz)/lo.w+.5f)/float3(field.get_depth(),field.get_height(),field.get_width());
 return float(field.sample(linearZero,st.zyx).r);
}
float hg(float mu,float g){return (1-g*g)/(4*M_PI_F*pow(1+g*g-2*g*mu,1.5f));}
float random(uint x){x^=x>>16;x*=0x7feb352du;x^=x>>15;x*=0x846ca68bu;return float(x^(x>>16))*2.3283064e-10f;}
kernel void volume(texture3d<half> field [[texture(0)]],device float4 *image [[buffer(0)]],
 constant float4 &lo [[buffer(1)]],constant uint &mode [[buffer(2)]],uint2 pixel [[thread_position_in_grid]]){
 uint i=pixel.y*333+pixel.x;
 float3 eye=float3(648.064,-82.473,-63.856),target=float3(6.021,100.043,-43.679);
 float3 f=normalize(target-eye),u=normalize(float3(.273,.962,-.009)),r=normalize(cross(u,f));
 u=cross(f,r);
 float3 sun=normalize(float3(.5826,.766,.2717));
 float3 background=float3(.03,.07,.23),E=float3(2.6,2.5,2.3);
 float4 total=0;
 for(uint s=0;s<4;s++){
  float2 uv=(float2(pixel)+float2(s&1,s>>1)*.5+.25-float2(166.5,90))/166.5;
  float3 d=normalize(f+tan(.5f*(54.43f*M_PI_F/180.f))*(-uv.x*r-uv.y*u));
  float tr=1;float3 color=0;
  float step=max(.6f,lo.w*.83f);
  float3 lower=lo.xyz-lo.w,upper=lo.xyz+lo.w*float3(field.get_depth(),field.get_height(),field.get_width());
  float3 a=(lower-eye)/d,b=(upper-eye)/d;
  float3 near=min(a,b),far=max(a,b);
  float entry=max(near.x,max(near.y,near.z)),exit=min(far.x,min(far.y,far.z));
  for(float t=entry+step*random(i*4+s);t<exit&&tr>.0005f;t+=step){
   float3 p=eye+t*d;
   float rho=density(field,p,lo);
   if(rho<1e-6)continue;
   float dt=exp(-4.f*rho*step);
   float tau=0;
   if(mode>0){
    float ds=step;
    for(float j=.5f*step;j<440&&tau<12;j+=ds){
     tau+=density(field,p+sun*j,lo)*ds*4;
     ds=min(6.f,ds*1.075f);
    }
   }
   float3 scatter=background+E*exp(-tau)*hg(dot(sun,d),.877f);
   if(mode==2){
     // Finite-order diffusion approximation. Keep separate from the single-scatter run.
     scatter+=E*(.22f*exp(-.19f*tau)+.135f*exp(-.029f*tau))*(.68f+.32f*clamp(p.y/190.f,0.f,1.f));
   }
   color+=tr*(1-dt)*scatter;
   tr*=dt;
  }
  total+=float4(color+tr*background,tr);
 }
 image[i]=total*.25f;
}
