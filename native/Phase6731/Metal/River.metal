#include <metal_stdlib>
#ifndef EB_FEATURES
#define EB_FEATURES 0
#define EB_AO 4
#define EB_VOLUME 5
#define EB_SPRAY 6
#endif
#ifndef STAGE
#define STAGE 3
#define WEATHER 0
#endif
#ifndef EXPOSURE
#define EXPOSURE 2.1
#endif
using namespace metal;
struct Vertex {float4 p,n;};
struct View {float4 eye, fwd, right, up, light, params;};
struct Raster {
 float4 clip [[position]];
 float3 world;
 float4 normal;
 float id;
#if EB_FEATURES & 32
 uint base [[flat]];
#endif
};
constexpr sampler tiled(address::repeat,filter::linear,mip_filter::linear);
constexpr sampler linearClamp(address::clamp_to_edge,filter::linear);
constexpr sampler shadowTest(address::clamp_to_edge,filter::linear,compare_func::less_equal);
float3 hash3(float3 p){p=fract(p*float3(.1031,.103,.0973));p+=dot(p,p.yzx+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float hash(float2 p){return hash3(p.xyx).x;}
float noise(float2 p){
 float2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
 return mix(mix(hash(i),hash(i+float2(1,0)),u.x),mix(hash(i+float2(0,1)),hash(i+1.),u.x),u.y);
}
float3 sunProject(float3 p,float3 L){
 float3 x=normalize(cross(float3(0,1,0),L)),y=cross(L,x);
 // The wider River Light shot needs shadow coverage along its full path.
 if(L.x<0){
   p.z-=27.;
   return float3(dot(p,x)/52.,dot(p,y)/52.,.50-dot(p,L)/156.);
 }
 return float3(dot(p,x)/13.,dot(p,y)/13.,.50-dot(p,L)/96.);
}
vertex float4 caster(uint id [[vertex_id]],device const Vertex* verts [[buffer(0)]],constant View& v [[buffer(1)]]){
 return float4(sunProject(verts[id].p.xyz,v.light.xyz),1);
}
inline Raster attributes(uint id,device const Vertex* verts,constant View& v,device const float4* smoothN,uint bytes){
 Vertex a=verts[id];
#if EB_FEATURES & 131072
 if(a.p.w==23.f){
   a.p.xyz+=a.n.z*(a.n.x*v.right.xyz+.89f*a.n.y*v.up.xyz);
 }
#endif
#if STAGE >= 7
 if(a.p.w>=3.&&a.p.w<10.5){
   float phase=dot(a.p.xz,float2(.68,.47))+v.fwd.w*(WEATHER==3?4.6:1.9);
   float wind=sin(phase)+.38*sin(2.8*phase+a.p.y*3.);
   float rise=saturate((a.p.w-6.)*1.12);
   float flex=a.p.w==5.? .026 : a.p.w==7.? .019 : a.p.w>5.9&&a.p.w<6.95? .034*rise*rise : .009;
   a.p.xz+=float2(1.,.45)*flex*wind*(WEATHER==3?2.3:1.);
 }
#endif
 float3 p=a.p.xyz-v.eye.xyz;
 float z=dot(p,v.fwd.xyz);
 Raster o;
 o.clip=float4(float2(dot(p,v.right.xyz)*v.right.w,dot(p,v.up.xyz)*v.up.w)+z*v.params.xy,z-.035,z);
 o.world=a.p.xyz;o.normal=a.n;o.id=a.p.w;
 if(v.light.w>=2 && v.light.w!=5 && a.p.w<2.5 && id<bytes/16 && smoothN[id].w>0)o.normal.xyz=smoothN[id].xyz;
#if EB_FEATURES & 32
 o.base=id-id%3;
#endif
 return o;
}
vertex Raster scene(uint index [[vertex_id]],device const Vertex* verts [[buffer(0)]],constant View& v [[buffer(1)]],device const float4* smoothN [[buffer(2)]],constant uint& bytes [[buffer(3)]],device const uint* list [[buffer(4)]],constant uint2& settings [[buffer(5)]]){
 uint id=settings.x==0?index:list[index/CLUSTER_VERTICES]+index%CLUSTER_VERTICES;
 if(id>=settings.y)id=0;
 return attributes(id,verts,v,smoothN,bytes);
}
float shadowAt(float3 p,float3 L,depth2d<float> shadow){
 float3 q=sunProject(p,L);float2 uv=q.xy*float2(.5,-.5)+.5;
 if(any(abs(q.xy)>.995))return .67;
 float sum=0;
 for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)
   sum+=shadow.sample_compare(shadowTest,uv+float2(x,y)*.00034,q.z-.00012);
 return sum/9.;
}
float3 fog(float3 col,float3 ray,float z,float3 L){
 float mu=saturate(dot(ray,L));
 float3 haze=mix(float3(.46,.63,.73),float3(1.65,1.19,.62),pow(mu,6.));
 return mix(col,haze,1.-exp(-max(z-1.,0.)*(.011+.008*pow(mu,8.))));
}
float billows(float2 p){
 float n=0.,a=.54;
 for(int k=0;k<6;k++){
    n+=noise(p)*a;
    p=float2(p.x*1.64-p.y*1.32,p.x*1.32+p.y*1.64)+7.7;a*=.51;
 }
 return n;
}
float3 sky(float3 d,float3 L){
#if STAGE >= 6
 float mu=saturate(dot(d,L)),alt=max(.04,d.y);
 float2 p=d.xz/(alt+.075)*.84;
 float cloud=billows(p);
 float cover=smoothstep(WEATHER==3?.26:.44,.69,cloud)*smoothstep(.01,.145,d.y);
 float3 air=mix(float3(.89,1.01,1.16),float3(.056,.225,.51),smoothstep(.01,.53,alt));
 float shade=saturate(.5+3.7*(cloud-billows(p+.15*L.xz)));
 float3 light=mix(float3(.36,.45,.59),float3(2.,1.84,1.58),shade);
 if(WEATHER==3)light*=.29;
 float3 glow=float3(1.,.57,.26)*(pow(mu,11.)*.74+pow(mu,170.)*1.7+smoothstep(.99988,.99996,mu)*12.);
 if(WEATHER==1)glow*=.3;
 if(WEATHER==5)air+=smoothstep(.998,1.,hash(floor(p*320.)))*3.;
 return mix(air+glow,light+.22*glow,cover);
#endif
 float u=saturate(dot(d,L));
 return mix(float3(.98,1.33,1.56),float3(.14,.44,.84),saturate(d.y*2.))+float3(1,.7,.37)*(pow(u,18.)*3.+pow(u,480.)*24.);
}
// Only dynamic waterfall sheets and mirrored geometry can discard.
// Compile an opaque variant to permit hidden surface removal for the static scene.
template<bool cutout>
inline half4 shadeSurface(Raster a, View v, depth2d<float> shadow,
 array<texture2d<float>,9> tex, texture3d<half> probes) {
 if(cutout&&v.eye.w<0&&a.world.y<0)discard_fragment();
 float3 p=a.world,N=normalize(a.normal.xyz),V=normalize(v.eye.xyz-p),L=v.light.xyz;
 if(dot(N,V)<0)N=-N;
 float t=a.normal.w,id=a.id,rough=.72,ao=1.,trans=0.;
 float3 base;
 if(id<2.5){
  int idx=clamp(int(id+.5),0,2)*3;
  float3 axis=abs(N);
  float2 uv=axis.y>max(axis.x,axis.z)?p.xz:axis.x>axis.z?p.zy:p.xy;
  uv*=id<.5?.48:id<1.5?.95:.36;
  float3 map=tex[idx].sample(tiled,uv).rgb;
  float3 bump=tex[idx+1].sample(tiled,uv).rgb*2.-1.;
  float3 arm=tex[idx+2].sample(tiled,uv).rgb;
  float3 tangent=axis.x>max(axis.y,axis.z)?float3(0,0,1):float3(1,0,0);
  tangent=normalize(tangent-dot(tangent,N)*N);
  N=normalize(N+.64*(tangent*bump.x+cross(N,tangent)*bump.y));
  ao=arm.r;rough=clamp(arm.g,.28,.96);
  float wet=1.-smoothstep(.01,.28,p.y+.08*(noise(p.xz*6.)-.5));
  if(id<.5 && id>.1 && p.y>.01)map=mix(map,map*float3(.49,1.24,.33),smoothstep(.01,.35,p.y));
  base=map*t*(1.-wet*.55);rough=mix(rough,.15,wet);
  if(id>.5&&id<1.5){
   float moss=smoothstep(.62,.88,noise(p.xz*4.)*.45+N.y*.5+.2*noise(p.xy*28.))*smoothstep(.1,.37,p.y);
   base=mix(base,base*float3(.57,1.13,.17),moss);
  }
 }else{
  base=(id<3.5?float3(.185,.30,.026):id<4.9?float3(.094,.255,.021):float3(.024,.082,.041))*t;
  trans=id<4.9?.76:.26;
 }
 if(id>3.9&&id<4.9){
  float u=(id-4.)*1.25,w=abs(t);
  float vein=abs(fract((u-.112*w)*10.)-.5);
  float stripes=1.-smoothstep(.02,.105,vein);
  float spine=1.-smoothstep(.012,.043,w);
  base=mix(float3(.016,.064,.005),float3(.25,.38,.035),.22+.42*u+.16*noise(p.xy*78.)+.11*stripes+.42*spine);
  rough=.39;trans=.97;
 }
 if(id>5.5){
   float mottling=noise(p.xz*47.+p.y*26.)*.28+noise(p.xy*9.)*.43;
   base=(id<6.5?float3(.125,.19,.016):float3(.14,.255,.018))*(.45+mottling)*t;
   trans=.84;rough=.5;
 }
 bool optical=v.light.w>=2&&v.light.w!=5;
 if(optical&&id>.5&&id<1.5){
  float3 weights=pow(abs(N),float3(4));weights/=dot(weights,float3(1));
  float3 stone=tex[3].sample(tiled,p.zy*.92).rgb*weights.x+tex[3].sample(tiled,p.xz*.92).rgb*weights.y+tex[3].sample(tiled,p.xy*.92).rgb*weights.z;
  float wet=1.-smoothstep(.02,.32,p.y+.09*noise(p.xz*8));
  float veins=billows(p.xy*5.+p.z*float2(3.,5.));
  float mineral=smoothstep(.43,.49,veins)*(1.-smoothstep(.49,.56,veins));
  float lichen=smoothstep(.44,.69,veins*.7+noise(p.xz*31.)*.3)*saturate(N.y+.17)*(1.-wet);
  base=mix(base,stone*t*(1.-wet*.63),.78)*(.72+.51*veins+.16*mineral);
  base=mix(base,float3(.092,.113,.033)*(.51+noise(p.xz*120.)),lichen*.72);
  float2 fissure=p.zy*2.3+p.x*float2(.71,.39);
  float3 detail=tex[4].sample(tiled,fissure).rgb*2.-1.;
  float pockets=tex[5].sample(tiled,fissure).r;
  N=normalize(N+float3(detail.y,detail.x,detail.z-1.)*.32);
  float seam=abs(sin(17.*p.y+3.6*p.x+2.*p.z+veins*2.9));
  float crack=exp(-seam*11.)*(1.-.54*wet);
  base*=mix(.57,1.16,pockets)*(1.-.58*crack);
  ao*=.61+.39*pockets;
  rough=mix(.62+.22*crack,.08+.14*veins,wet);
 }
 
#if STAGE >= 4
 if(id<.5){
   float variation=noise(p.xz*.18)+.42*noise(p.xz*2.);
   float slope=abs(a.normal.y);
   float snow=smoothstep(39.,61.,p.y+13.*variation+12.*slope);
   float cliff=smoothstep(5.,22.,p.y+7.*(1.-slope));
   float2 rockUV=p.xz*.33+p.y*float2(.13,.51);
   float erosion=billows(rockUV*.53);
   float bands=noise(float2(p.x*.31,p.y*1.8+p.z*.32+erosion*3.));
   float channel=billows(float2(p.x*.29+p.z*.11,p.y*.052)+erosion*1.8);
   float drift=channel*.63+erosion*.37;
   float ravine=smoothstep(.31,.68,drift);
   float pockets=saturate(.5+.31*N.y+.34*(erosion-.5));
   float3 crag=mix(float3(.062,.072,.079),float3(.34,.295,.235),.54*erosion+.46*bands);
   float cap=smoothstep(43.,61.,p.y+10.*variation+24.*(drift-.5))*smoothstep(.32,.73,pockets-.13*ravine);
   crag*=.53+.94*ravine;
   N=normalize(N+cliff*float3(.37*(erosion-.5),.28*(bands-.5),.42*(channel-.5)));
   base=mix(base,mix(crag,float3(.74,.81,.9),cap),cliff);
   ao*=mix(1.,.68+.32*bands,cliff);
   if(p.y<5.)base=mix(base,base*float3(.47,.83,.46),smoothstep(.14,.8,p.y)*saturate(variation));
 }
 if(id>7.5){
   float n=noise(p.xy*132.);
   base=mix(float3(.062,.021,.21),float3(.52,.29,.84),smoothstep(.42,1.45,t+.17*n));
   float pulp=noise(p.xy*570.+p.z*153.);
   base*=float3(.84,.72,1.)*(.82+.33*pulp);
   base+=float3(.38,.26,.16)*smoothstep(.84,.98,n)*smoothstep(.3,.81,N.y);
   float petal=1.-smoothstep(.05,.36,abs(id-8.4));
   float radialVein=sin(1170.*p.y+136.*p.x+11.*noise(p.xy*184.));
   base*=.87+.13*radialVein;
   base=mix(base,float3(.98,.79,.39),petal);
   trans=.74;rough=.42;
 }
 if(id>10.5)base=float3(.31,.087,.011)*t;
 if(WEATHER==7 && id>5.5 && id<7.5)base=mix(base,float3(.59,.098,.009)*t,.42+.53*noise(p.xz*.62));
 if(WEATHER==6 && p.y>.06)base=mix(base,float3(.84,.93,1.),smoothstep(.36,.82,N.y+.32*noise(p.xz*6.)));
 if(WEATHER==4){rough*=.56;base*=.76;}
#endif

#if STAGE >= 9
 if(cutout&&id>11.5){
   trans=0.;rough=.52;
   if(id<12.5){
     if(p.y<.0)discard_fragment();
     float a=noise(float2(p.x*5.,p.y*1.4+v.fwd.w*5.));
     float streak=noise(float2(p.x*49.+a*3.,p.y*4.+v.fwd.w*16.))*.4+.6*a;
     float age=(sqrt(.1936+19.62*max(0.,3.72-p.y))-.44)/9.81;
     float2 sheet=float2(p.x*18.+p.z*2.,(age-v.fwd.w)*21.);
     sheet.x+=1.4*noise(sheet*.49)+.41*noise(sheet*1.5);
     float strands=noise(sheet*float2(4.,.63)+a);
     float bubbles=billows(sheet*.74+float2(0.,strands*.31));
     float aerated=saturate(.1*streak+.19*strands+.79*bubbles+.23*smoothstep(.28,.87,age));
     base=mix(float3(.025,.109,.091),float3(.72,.81,.83),smoothstep(.27,.98,aerated))*t;
     float froth=noise(sheet*4.2+strands*2.);
     if(id>12.1 && froth+.5*strands<.64)discard_fragment();
     if(id<12.1 && froth+.39*aerated<.30)discard_fragment();
     base=mix(base,float3(.9,.94,.93),smoothstep(.38,.89,age)*smoothstep(.26,.82,froth));
     rough=.35;trans=.52;
   }else if(id<14.5)base=float3(.68,.84,.95)*t;
   else if(id<16.5)base=float3(.105,.097,.083)*t;
   else if(id<17.5)base=float3(.54,.52,.49)*t;
   else if(id<18.5)base=float3(.009,.006,.005);
   else if(id<19.5)base=float3(.9,.39,.042);
   else if(id<20.5){
#if STAGE >= 12
     float2 skin=float2((id-20.)*2.5,t);
     float2 cell=skin*float2(37.,16.);
     cell.x+=.5*floor(cell.y);
     float2 local=fract(cell)-.5;
     float scales=smoothstep(.33,.49,length(local*float2(.8,1.3)));
     float line=exp(-2900.*(t-.85)*(t-.85));
     float2 pattern=skin*float2(39.,14.);
     float2 dotUV=fract(pattern)-.5-(hash3(floor(pattern).xyx).xy-.5)*.47;
     float speck=(1.-smoothstep(.105,.20,length(dotUV)))*step(.57,hash(floor(pattern)))*(1.-smoothstep(.78,1.22,t));
     base=mix(float3(.037,.11,.061),float3(.86,.87,.72),smoothstep(.45,1.21,t));
     base=mix(base,float3(.72,.18,.11),.58*exp(-88.*(t-.89)*(t-.89)));
     base*=(1.-.21*scales)*(1.-.94*speck)*(.72+.35*noise(skin*float2(13.,7.)));
     base+=float3(.16,.09,.048)*line;
     base=mix(base,float3(.11,.047,.038),.74*exp(-16500.*pow(abs(t-1.0-.5*skin.x),2.))*(1.-smoothstep(.065,.18,skin.x)));
     N=normalize(N+float3(local.x,0.,local.y)*scales*.17);
     base*=1.-.66*exp(-29000.*pow(abs(skin.x-.22-.046*(t-.8)),2.));
     rough=.24;
#else
     float scales=hash(floor(p.xy*113.));
     float speck=smoothstep(.71,.89,noise(p.zy*96.+p.x*31.));
     base=mix(float3(.105,.215,.158),float3(.78,.65,.49),smoothstep(.42,1.23,t))*(.74+.38*scales)*(1.-.78*speck);
     base=mix(base,float3(.52,.17,.12),.58*(1.-smoothstep(.02,.19,abs(t-.89))));rough=.23;
#endif
   }else if(id<21.5)base=float3(.28,.195,.092)*t;
   else base=float3(.95,.29,.012);
 }
#endif
 if(id>15.5 && id<17.5){
   float vane=smoothstep(.1,.91,t);
   base*=mix(float3(.86,.92,1.06),float3(1.07,1.02,.97),vane);
   rough=.56;
 }
 if(id>19.5 && id<20.5){
   float grazing=1.-saturate(dot(N,V));
   base*=mix(float3(.84,1.,.94),float3(1.12,.68,.89),grazing*grazing);
   rough=.15;
 }
 float ndl=saturate(dot(N,L));
 float vis=shadowAt(p+N*.004,L,shadow);
 float3 halfDir=normalize(L+V);
 float a2=pow(rough,4.),d=saturate(dot(N,halfDir));
 float D=a2/(M_PI_F*pow(1.+d*d*(a2-1.),2.)+.00001);
 float ndv=max(.001,dot(N,V)),k=.125*(rough+1)*(rough+1);
 float F=.035+.965*pow(1.-saturate(dot(V,halfDir)),5.);
 float spec=D*F*.25/(mix(ndl,1.f,k)*mix(ndv,1.f,k));
 float3 direct=(base*(ndl+trans*max(0.,-dot(N,L))*float3(1.28,1.,.37))/M_PI_F+spec*ndl)*vis*float3(7.4,5.57,3.44);
 float3 amb=base*mix(float3(.10,.103,.075),float3(.39,.54,.69),.5+.5*N.y)*ao;
 if(optical&&id>2.5&&id<4.9){
  // Thin-sheet diffusion approximation. Average backlight over a small footprint.
  float3 T=normalize(cross(N,abs(N.y)<.9?float3(0,1,0):float3(1,0,0)));
  float wrap=0;
  for(int k=0;k<6;k++){
   float a=k*1.0472;
   float3 offset=(T*cos(a)+cross(N,T)*sin(a))*.018;
   float3 uvw=sunProject(p+offset+.009*L,L);
   wrap+=shadow.sample_compare(shadowTest,uvw.xy*float2(.5,-.5)+.5,uvw.z-.00012);
  }
  float scattering=.14+.86*pow(saturate(dot(-V,L)),3.);
  float vein=1.-smoothstep(.01,.072,abs(t));
  float3 transmission=base*float3(1.54,1.12,.26)*(1.-.39*vein);
  direct+=transmission*(wrap/6.)*scattering*(.8+2.4*saturate(dot(-N,L)));
  amb+=transmission*.16;
 }
 if(v.light.w>0&&v.light.w!=5){
  float3 coord=(p+N*.145+float3(6,1.2,5.1))/float3(12,3.6,13.2);
  float4 cache=float4(probes.sample(linearClamp,coord));
  float valid=saturate(15.*(.5-max(max(abs(coord.x-.5),abs(coord.y-.5)),abs(coord.z-.5))));
  float3 hemi=mix(float3(.055,.05,.041),float3(.40,.61,.92),.5+.5*N.y);
  float3 indirect=cache.rgb*1.48+hemi*(.055+.94*cache.a);
  amb=mix(amb,base*ao*indirect,valid);
 }
 if(v.light.w==5)amb=0;
 
#if STAGE >= 6
 float sunPatch=.56+.52*smoothstep(.25,.65,noise(p.xz*.034));
 direct*=sunPatch;
 if(WEATHER==2)direct*=float3(1.3,.68,.33);
 if(WEATHER==3)direct*=.13;
 if(WEATHER==1)direct*=float3(.95,1.17,1.48);
 if(WEATHER==5)direct*=.39;
#endif
 float3 col=amb+direct;
 if(id>17.5 && id<18.5) col+=float3(1.3,1.4,1.5)*pow(saturate(dot(N,halfDir)),64.);
 if(id>2.5&&id<9.5){
   float skyWrap=pow(1.-saturate(dot(N,V)),3.);
   col+=float3(.045,.072,.064)*skyWrap*(.24+.76*vis);
   col*=mix(float3(.85,.97,.91),float3(1.19,1.02,.78),saturate(N.y*.5+.5));
 }
#if STAGE >= 6
 if(id>=3. && id<9.5){
   float rim=pow(1.-abs(dot(N,V)),2.);
   col+=base*(.13+.19*rim)*(.55+.45*noise(p.xz*4.));
   if(id>=7.5)col+=base*(.28+.24*rim)*(.68+.32*noise(p.xy*480.));
 }
#endif
 if(optical&&id>.5&&id<1.5)col+=min(sky(reflect(-V,N),L),2.)*(.028+.24*pow(1.-ndv,5.))*(1.-smoothstep(.0,.25,p.y))*.55;

 if(id>11.5&&id<14.5)col=col*.26+base*(id<12.5?1.02:id<13.5?1.18:.53);
 if(id>15.5)col+=base*.22;
#if STAGE >= 12
 if(id>22.5){
    float rim=pow(1.-ndv,2.);
    col=mix(float3(.019,.17,.174),float3(.79,1.09,1.16),rim*t)+pow(saturate(dot(reflect(-V,N),L)),12.)*.95;
 }
 if(id>19.5&&id<20.5)col+=float3(.36,.58,.61)*pow(1.-ndv,3.);
#endif
 if(id>9.5&&id<10.5){
    float3 refl=reflect(-V,N);
    col=sky(refl,L)*(.07+.7*pow(1.-ndv,3.))+float3(.24,.16,.32)*saturate(-N.y)+float3(6.)*pow(saturate(dot(refl,L)),80.);
 }
 if(p.y<0.){
  float2 st=p.xz*9.+v.fwd.w*.5;
  float caustic=smoothstep(.73,.99,1.-abs(sin(st.x+sin(st.y*1.4))+cos(st.y*1.21+sin(st.x))));
  col*=1.+caustic*1.7*vis;
 }
 float z=dot(p-v.eye.xyz,v.fwd.xyz);
 #if STAGE >= 6
 float veil=.00125+(WEATHER==3?.006:.0)+.0034*exp(-max(0.,p.y)*.18)*(.36+noise(p.xz*.058));
 float3 mist=mix(float3(.38,.51,.68),float3(1.24,.81,.44),pow(saturate(dot(-V,L)),7.));
 col=mix(col,mist,1.-exp(-max(0.,z-4.)*veil));
#else
 if(v.light.w<3||v.light.w==5||v.eye.w<0)col=fog(col,-V,z,L);
#endif
 if(v.params.z==1)col=base;
 if(v.params.z==2)col=N*.5+.5;
 if(v.params.z==3)col=vis;
 if(v.params.z==4)col=z*.08;
 if(v.params.z==5)col=direct;
 return half4(half3(col),half(z));
}
fragment half4 shade(Raster a [[stage_in]],constant View& v [[buffer(1)]],
 depth2d<float> shadow [[texture(0)]],array<texture2d<float>,9> tex [[texture(1)]],texture3d<half> probes [[texture(10)]]){
 return shadeSurface<true>(a,v,shadow,tex,probes);
}
#if EB_FEATURES & 32
fragment half4 opaque(Raster source [[stage_in]],float3 weights [[barycentric_coord]],
 device const Vertex* verts [[buffer(0)]],device const float4* smoothN [[buffer(2)]],constant uint& bytes [[buffer(3)]],
#else
fragment half4 opaque(Raster a [[stage_in]],
#endif
 constant View& v [[buffer(1)]],
 depth2d<float> shadow [[texture(0)]],array<texture2d<float>,9> tex [[texture(1)]],texture3d<half> probes [[texture(10)]]){
#if EB_FEATURES & 32
 Raster a;
 a.clip=source.clip;
 Raster tri[3];
 for(uint j=0;j<3;j++)tri[j]=attributes(source.base+j,verts,v,smoothN,bytes);
 a.world=tri[0].world*weights.x+tri[1].world*weights.y+tri[2].world*weights.z;
 a.normal=tri[0].normal*weights.x+tri[1].normal*weights.y+tri[2].normal*weights.z;
 a.id=tri[0].id*weights.x+tri[1].id*weights.y+tri[2].id*weights.z;
#endif
 return shadeSurface<false>(a,v,shadow,tex,probes);
}
vertex float4 screen(uint id [[vertex_id]]){
 return float4(id==1?3.:-1.,id==2?3.:-1.,0,1);
}
float ripples(float2 p,float t){
 p.x+=.08*sin(3.*p.y+t);
 return .47*noise(p*float2(3.,12.)+float2(0,t*1.3))+.27*noise(p*float2(12.,22.)+t*float2(-.6,2.))+.17*noise(p*float2(32.,48.)+t*float2(1.,3.))+.09*noise(p*float2(55.,89.)+t*float2(1.4,4.));
}
float4 current(texture2d<float> flow,float2 p){
 float2 st=(p+8.)/float2(24.,32.);
 float2 fade=smoothstep(0.,.085,min(st,1.-st));
 return flow.sample(linearClamp,st)*fade.x*fade.y;
}
float rings(float2 p,float t){
 float2 q=p*4.,i=floor(q);
 float2 center=.25+.5*float2(hash(i),hash(i+6.));
 float age=fract(t*2.4+hash(i*3.2));
 float d=length(fract(q)-center);
 return sin(58.*(d-.43*age))*exp(-31.*abs(d-.43*age))*(1.-age)*(1.-smoothstep(.18,.48,d));
}
float dielectric(float ci,float eta);
#include "Water.metal"
#if EB_FEATURES & 1048576
fragment half4 bubbleMask(Raster a [[stage_in]],constant View& v [[buffer(1)]]){
 float2 q=a.normal.xy;
 if(dot(q,q)>=1.f||a.id<22.5f)discard_fragment();
 return half4(half2(q),half(a.normal.z),half(dot(a.world-v.eye.xyz,v.fwd.xyz)));
}
// Water-air-water ray through a unit sphere in the viewer's tangent frame.
// Trace to the first available screen-space depth. Missing rays use the pool environment.
inline float4 bubbleRay(float4 m,float4 bg,float3 ray,float2 uv,constant View& v,texture2d<float> world){
 float3 D=normalize(ray);
 float3 X=normalize(cross(v.up.xyz,D)),Y=cross(D,X);
 float3 n=normalize(m.x*X+m.y*Y-sqrt(max(0.f,1-dot(m.xy,m.xy)))*D);
 float3 entry=ray*m.w-D*m.z*saturate(-dot(D,n));
 if(bg.w>0&&bg.w<dot(entry,v.fwd.xyz))return bg;
 float F=dielectric(saturate(-dot(n,D)),1.333f);
 float3 R=reflect(D,n);
 float3 refl=mix(float3(.021,.066,.075),float3(.31,.51,.55),smoothstep(-.45,.94,R.y))
    +float3(3.2,3.,2.6)*pow(saturate(dot(R,v.light.xyz)),180.f);
 float3 T=refract(D,n,1.333f);
 float3 through=bg.a>0?bg.rgb:float3(.1,.24,.25);
 if(F<1.f){
   float chord=-2*dot(T,n);
   float3 exitN=normalize(n+T*chord);
   float3 outDir=refract(T,-exitN,1.f/1.333f);
   float3 origin=entry+m.z*chord*T;
   float footprint=clamp(.0025f/max(m.z,.002f),.08f,.65f);
   float dist=bg.a>m.w?min(3.f,bg.a-m.w):.85f;
   for(int j=0;j<2;j++){
     float3 p=origin+outDir*dist;
     float z=dot(p,v.fwd.xyz);
     if(z<.04f)break;
     float2 st=.5f+float2(.5,-.5)*(float2(dot(p,v.right.xyz)*v.right.w,dot(p,v.up.xyz)*v.up.w)/z+v.params.xy);
     if(any(st<0)||any(st>1))break;
     float4 h=world.sample(linearClamp,st);
     if(h.w<=m.w)break;
     // Bound the angular footprint near the critical ring. A bubble projects
     // only a few image pixels, so a single remote texel shimmers in motion.
     float2 span=float2(.56f,.83f)*footprint*.035f;
     float3 filtered=h.rgb*.4;
     for(int k=0;k<4;k++){
       float4 tap=world.sample(linearClamp,st+span);
       filtered+=.15f*(tap.a>m.w?tap.rgb:h.rgb);
       span=float2(-span.y,span.x);
     }
     float confidence=1.f-smoothstep(.30f,.55f,dot(m.xy,m.xy));
     float edge=min(min(st.x,st.y),min(1.f-st.x,1.f-st.y));
     through=mix(bg.a>0?bg.rgb:float3(.10,.24,.25),filtered,
                 (.42f+.35f*confidence)*smoothstep(.0f,.08f,edge));
     dist=clamp((h.w-dot(origin,v.fwd.xyz))/max(.1f,dot(outDir,v.fwd.xyz)),.005f,4.f);
   }
   F=2*F/(1+F);
 }
 float3 lens=mix(through,refl,F);
 float projected=m.z*v.up.w*float(world.get_height())/(2.f*m.w);
 float3 original=bg.w>0?bg.rgb:float3(.10,.24,.25);
 float contrast=.32f+.50f*smoothstep(2.f,15.f,projected);
 return float4(mix(original,lens,contrast),dot(entry,v.fwd.xyz));
}
#endif
fragment half4 resolve(float4 xy [[position]],constant View& v [[buffer(1)]],
 texture2d<float> world [[texture(0)]],texture2d<float> mirror [[texture(1)]],depth2d<float> shadow [[texture(2)]],texture2d<float> flow [[texture(3)]],constant uint& route [[buffer(2)]],texture2d<float> valley [[texture(4)]],constant uint& paths [[buffer(3)]]
#if EB_FEATURES & 1048576
 ,constant uint& lensEnabled [[buffer(5)]]
#endif
 ){
 float2 uv=xy.xy/float2(world.get_width(),world.get_height());
 float2 q=uv*float2(2,-2)+float2(-1,1)-v.params.xy;
 float3 ray=v.fwd.xyz+v.right.xyz*q.x/v.right.w+v.up.xyz*q.y/v.up.w;
 float3 L=v.light.xyz,dir=normalize(ray);
 float4 bg=world.read(uint2(xy.xy));
#if EB_FEATURES & 1048576
 if(lensEnabled){
  float4 m=mirror.read(uint2(xy.xy));
  if(m.z>0)bg=bubbleRay(m,bg,ray,uv,v,world);
 }
#endif
 float3 col=bg.a==0?sky(dir,L):bg.rgb;
 float4 radiance=0.;
 if(paths!=0){
#if STAGE >= 12
   // Surfaces already received traced light. Keep only the river's reflected radiance.
#if !(EB_FEATURES & 1)
   radiance=valley.sample(linearClamp,uv);
#endif
#else
   radiance=valley.sample(linearClamp,uv);
   if(radiance.a>0. && bg.a>0.){
     float match=1.-smoothstep(.025,.16,abs(radiance.a-bg.a)/max(bg.a,.33));
     float3 response=clamp(radiance.rgb/float3(.44,.54,.66),.18,1.95);
     col*=mix(float3(1.),response,.36*match);
   }
#endif
 }
 if(v.params.z==0&&bg.a>0&&bg.a<48.){
  // Stratified contact and short-range color bounce in the opaque camera buffer.
  float ao=0.;
  float3 bounce=0.;
  int taps=STAGE>=12&&TIER==1?EB_AO:TIER==1?8:TIER==2?14:22; // every film sample rotates the pattern
#if EB_FEATURES & 16
  // Identical classification for every fragment in a 4x4 tile. Never go below B.
  uint2 origin=uint2(xy.xy)&~uint2(3);
  uint2 end=min(origin+3,uint2(world.get_width()-1,world.get_height()-1));
  float4 a=world.read(origin), b=world.read(end), c=world.read(uint2(origin.x,end.y)), d=world.read(uint2(end.x,origin.y));
  float4 span=max(max(a,b),max(c,d))-min(min(a,b),min(c,d));
  bool edge=span.a>max(.012,.012*a.a);
  bool detail=dot(span.rgb,float3(.2126,.7152,.0722))>.1;
  taps=edge ? EB_AO : detail ? min(8,EB_AO) : 4;
#endif
  float angle=6.283185*fract(v.params.x*893.+v.params.y*1731.);
  for(int k=0;k<taps;k++){
   float radius=(k+.5)/float(taps);
   float2 off=float2(.5625*sin(k*2.4+angle),cos(k*2.4+angle))*radius*.135/max(.83,bg.a);
   float4 neighbor=world.sample(linearClamp,uv+off);
   float delta=bg.a-neighbor.a;
   float weight=smoothstep(.006,.04,delta)*(1.-smoothstep(.09,.39,delta))*step(.001,neighbor.a);
   ao+=weight;
   bounce+=min(neighbor.rgb,1.8)*weight;
  }
  col=mix(col,col*(1.-.81*ao/taps)+.19*sqrt(max(col,0.))*bounce/taps,1.-smoothstep(14.,48.,bg.a));
 }
 float z=-v.eye.y/min(-.0001,ray.y);
 float rain=STAGE>=10&&route==2?1.-smoothstep(.2,1.72,v.fwd.w):0.;
#if STAGE >= 8
 float above=v.eye.y-current(flow,v.eye.xz).x;
 if(above<0.)z=-1.;
 else if(ray.y<-.001){
  z=above/-ray.y;
  for(int j=0;j<4;j++){
   float2 w=v.eye.xz+ray.xz*z;
   float h=current(flow,w).x+.004*sin(w.x*2.+w.y*1.4+v.fwd.w*3.);
   z=mix(z,(v.eye.y-h)/(-ray.y),.72);
  }
 }else z=-1.;
#endif
 bool wetPixel=z>0.&&z<(bg.a==0?100.:bg.a)&&z<(STAGE>=4?175.:44.)&&v.params.z==0;
#if STAGE >= 12
 if(wetPixel){
#if EB_FEATURES & 1
  if(paths!=0)radiance=valley.sample(linearClamp,uv);
#endif
  float3 p=v.eye.xyz+z*ray;
  col=riverShade(p,dir,ray,z,current(flow,p.xz),bg,uv,radiance,v,world,mirror,shadow,flow);
  wetPixel=false;
 }
#endif
 if(wetPixel){
  float3 p=v.eye.xyz+z*ray;
  float t=v.fwd.w;
  float h=ripples(p.xz,t);
  float2 slope=float2(h-ripples(p.xz+float2(.012,0),t),h-ripples(p.xz+float2(0,.012),t));
 
#if STAGE >= 8
  float4 field=current(flow,p.xz);
  float2 vel=field.yz;
  float2 delta=float2(.09,0);
  float2 gradient=float2(current(flow,p.xz-delta).x-current(flow,p.xz+delta).x,current(flow,p.xz-delta.yx).x-current(flow,p.xz+delta.yx).x);
  float2 st=p.xz-vel*.34*sin(1.7*t);
  float wave=ripples(st,t);
  slope=float2(wave-ripples(st+float2(.012,0),t),wave-ripples(st+float2(0,.012),t))*(.49+.47*length(vel))+gradient*7.4;
  if(rain>0.){
    float a=rings(p.xz,t);
    slope+=rain*.35*float2(a-rings(p.xz+.006*delta.xy,t),a-rings(p.xz+.006*delta.yx,t));
  }
  slope=clamp(slope,-.49,.49);
#endif
  float3 N=normalize(float3(slope.x*.51,1,slope.y*.52));
  float3 R=reflect(dir,N);
  float4 refl=mirror.sample(linearClamp,uv+slope*.31);
  float3 reflected=refl.a==0?sky(R,L):refl.rgb;
  float4 bed=world.sample(linearClamp,uv+slope*.105);
  if(bed.a<z)bed=bg;
  float depth=clamp(bed.a-z,0.,3.);
  float3 atten=exp(-depth*float3(1.46,.68,.46));
  float sh=shadowAt(p,L,shadow);
  float3 water=mix(float3(.014,.138,.125)*(.4+.6*sh),bed.rgb,atten);
  float fres=.025+.975*pow(1.-saturate(dot(-dir,N)),5.);
  col=mix(water,reflected,fres)+float3(14,10,5)*pow(saturate(dot(R,L)),680.)*sh;
  if(v.light.w>=2&&v.light.w!=5){
    float3 D=refract(dir,N,1./1.333);
    float3 coord=p-v.eye.xyz;
    float travel=1.4;
    float3 through=bed.rgb;
    // Trace the refracted ray against the camera depth buffer.
    for(int i=1;i<=14;i++){
      float len=float(i*i)*.0075;
      float3 pos=coord+D*len;
      float tview=dot(pos,v.fwd.xyz);
      float2 st=float2(dot(pos,v.right.xyz)*v.right.w,dot(pos,v.up.xyz)*v.up.w)/tview;
      float2 sampleUV=.5+float2(.5,-.5)*(st+v.params.xy);
      if(any(sampleUV<0)||any(sampleUV>1))break;
      float4 sampleBed=world.sample(linearClamp,sampleUV);
      if(sampleBed.a>z-.012&&sampleBed.a<=tview){
        through=sampleBed.rgb;travel=len;break;
      }
    }
    float3 ext=exp(-float3(2.85,1.06,.76)*travel);
    water=mix(float3(.014,.106,.098)*(.46+.54*sh),through,ext);
    float3 mirrorRay=R*float3(1,-1,1);
    float2 proj=float2(dot(mirrorRay,v.right.xyz)*v.right.w,dot(mirrorRay,v.up.xyz)*v.up.w);
    float2 rv=.5+float2(.5,-.5)*(proj/max(.08,dot(mirrorRay,v.fwd.xyz))+v.params.xy);
    float4 actual=mirror.sample(linearClamp,rv);
    reflected=actual.a==0?sky(R,L):actual.rgb;
    float ci=saturate(dot(-dir,N)),ct=sqrt(1.-(1.-ci*ci)/1.777);
    float rs=(ci-1.333*ct)/(ci+1.333*ct),rp=(1.333*ci-ct)/(1.333*ci+ct);
    if(radiance.a<0.){
       float match=1.-smoothstep(.04,.23,abs(radiance.a+z)/max(.2,z));
       reflected=mix(reflected,radiance.rgb,.34*match);
    }
    col=mix(water,reflected,.5*(rs*rs+rp*rp))+float3(16,11,6)*pow(saturate(dot(R,L)),900.)*sh;
  }
#if STAGE >= 8
  float lace=noise(st*13.+noise(st*3.+t)*1.75)*.72+.28*noise(st*48.);
  float breakup=noise(st*104.+noise(st*13.)*2.);
  float foam=smoothstep(.64,1.14,field.w*.73+lace*.59+breakup*.13)*(.46+.54*lace);
  float glint=pow(saturate(dot(reflect(dir,N),L)),340.);
  col+=float3(1.1,.91,.6)*glint*sh;
  float pool=exp(-.35*(p.x-7.)*(p.x-7.)-1.74*(12.55-p.z)*(12.55-p.z));
  foam=saturate(foam+pool*smoothstep(.21,.74,breakup*.44+lace*.76));
  col=mix(col,float3(.68,.83,.86)*(.54+.68*sh),foam*.93);
#endif
 }
#if STAGE >= 8
#if STAGE >= 12
 if(above<.035&&v.params.z==0)col=mix(poolShade(dir,ray,above,bg,v,flow,shadow,world.get_height()),col,smoothstep(-.035,.035,above));
#else
 if(above<.035 && v.params.z==0){
   float hit=bg.a>0?bg.a:32.;
   float dist=ray.y>.001?min(hit,max(0.,-above)/ray.y):hit;
   float3 waterCol=float3(.009,.112,.112);
   float3 through=bg.a>0?bg.rgb:sky(dir,L);
   if(dist<hit){
    float2 where=v.eye.xz+ray.xz*dist;
    float tilt=ripples(where,v.fwd.w);
    float cosI=dir.y+.05*tilt;
    float win=smoothstep(.62,.69,cosI);
    through=mix(waterCol*(.76+tilt),through*.76+float3(.1,.24,.23),win);
   }
   float3 tr=exp(-float3(.79,.28,.23)*dist);
   float2 bedUV=v.eye.xz+ray.xz*dist;
   float shafts=noise(bedUV*.92+v.fwd.w*.28)*noise(bedUV*2.7+v.fwd.w*.64);
   through*=.79+.83*shafts;
   float3 wet=through*tr+waterCol*(1.-tr);
   float2 local=dir.xy*3.+v.fwd.w*.07;
   wet+=float3(.085,.115,.12)*smoothstep(11.,12.7,v.eye.z+dir.z*min(hit,4.))*noise(local*6.);

   wet+=float3(.095,.18,.13)*pow(saturate(dot(dir,L)),4.)*noise(dir.xz*21.+v.fwd.w*.23);
   col=mix(wet,col,smoothstep(-.035,.035,above));
 }
#endif
 if(rain>0.){
   float d=bg.a==0?32.:bg.a;
   col=mix(col,float3(.32,.41,.48),rain*(.12+.59*smoothstep(2.,22.,d)));
   col*=mix(float3(1.),float3(.56,.74,.89),rain);
 }
#endif
 if(v.params.z==0){
  float dist=min(min(bg.a==0?32.:bg.a,z>0.?z:32.),18.);
  float vSun=0.;
  if(v.light.w<3||v.light.w==5)for(int j=0;j<22;j++){
   float3 point=v.eye.xyz+ray*(dist*(j+hash(xy.xy))/22.);
   float3 lightUV=sunProject(point,L);
   float2 coord=lightUV.xy*float2(.5,-.5)+.5;
   vSun+=shadow.sample_compare(shadowTest,coord,lightUV.z);
  }
  if(v.light.w>=3&&v.light.w!=5){
    float phase=.77,powTerm=1.+phase*phase-2.*phase*dot(dir,L);
    float hg=(1.-phase*phase)/pow(max(.02,powTerm),1.5);
    float3 trans=1.,scatter=0.;
    int steps=STAGE>=12&&TIER==1?EB_VOLUME:TIER==1?12:TIER==2?21:34;
    float dt=dist/float(steps);
    for(int k=0;k<steps;k++){
      float3 sampleP=v.eye.xyz+ray*(dt*(k+hash(xy.xy+v.params.xy*620.)));
      float3 lc=sunProject(sampleP,L);
      float visible=shadow.sample_compare(shadowTest,lc.xy*float2(.5,-.5)+.5,lc.z-.00008);
      float density=smoothstep(.0,4.,dt*(k+.5))*(.018+.062*exp(-max(0.,sampleP.y)*1.8)*(.37+noise(sampleP.xz*.52)));
      if(STAGE>=12)density*=.15;else if(STAGE>=6)density*=WEATHER==3?.58:.24;
      float3 Tr=exp(-density*dt*float3(.95,1.,1.12));
      scatter+=trans*(1.-Tr)*(float3(.12,.175,.238)+float3(1.12,.78,.36)*visible*(.38+.65*hg));
      trans*=Tr;
    }
    col=col*trans+scatter;
  }else col+=float3(1.,.65,.28)*vSun*(dist*.0019)*pow(saturate(dot(dir,L)),4.);
 }
#if EB_FEATURES & 1
 // Cloud coefficient is exactly zero for low valley cameras and near canopy geometry.
 if((route==10&&v.eye.y>23.) || (route==11&&bg.a>7.)){
#else
 if(route==10 || route==11){
#endif
   float2 sampleP=(v.eye.xz+dir.xz*14.)*.093+dir.y*2.3+float2(v.fwd.w*.15,0);
   float density=billows(sampleP);
   density=.72*density+.28*billows(sampleP*2.75+dir.xz*3.-v.fwd.w*.21);
   float shade=billows(sampleP+L.xz*.38);
   float depth=route==10?smoothstep(23.,42.,v.eye.y):.14*saturate(bg.a/18.);
#if STAGE >= 12
   // Broken valley cloud. Sunlit crests stay bright and gaps stay clear.
   float body=smoothstep(.40,.86,density);
   float lit=saturate(.5+2.6*(density-shade));
   float forward=pow(saturate(dot(dir,L)),5.);
   float3 vapor=mix(float3(.50,.58,.70),float3(1.45,1.30,1.12),lit)+forward*float3(1.1,.72,.38);
   depth=route==10?smoothstep(23.,42.,v.eye.y):.30*saturate((bg.a-7.)/30.);
   col=mix(col,vapor,depth*body);
#else
   col=mix(col,float3(1.22,1.26,1.32)*(1.25-.94*shade),depth*smoothstep(.14,.76,density));
#endif
 }
 if(route==15 || route==14){
   // Integrate the three-dimensional spray envelope, bounded by opaque geometry and river.
   float hit=bg.a>0.?bg.a:38.;
   if(z>0.)hit=min(z,hit);
   float entry=max(.01,(10.4-v.eye.z)/max(.13,ray.z));
   float exit=min(hit,(14.35-v.eye.z)/max(.13,ray.z));
   if(exit>entry && above>0.){
     const int puffs=STAGE>=12?EB_SPRAY:10;
     float dt=(exit-entry)/puffs;
     float tau=0.,t=v.fwd.w;
     for(int j=0;j<puffs;j++){
       float3 w=v.eye.xyz+ray*(entry+dt*(j+hash(xy.xy+v.params.xy*2400.)));
       float h=w.y-.18;
       float2 eddy=w.xy*2.5+float2(w.z*1.8,-w.z*.83)-float2(.66,1.12)*t;
       float puff=noise(eddy)+.53*noise(eddy*3.2+t*.79)+.28*noise(eddy*9.);
       float edge=1.-smoothstep(1.64,2.48,abs(w.x-7.)+.5*(puff-.68));
       float bow=12.55+.26*sin(4.*w.x)+.17*h;
       float mist=exp(-3.1*h*h-1.84*(w.z-bow)*(w.z-bow));
       float trail=exp(-4.9*pow(abs(w.z-12.32-.31*w.y),2.))*(1.-smoothstep(2.3,3.61,w.y));
       tau+=dt*edge*(.85*mist+.78*trail)*max(.0,puff-.31);
     }
     col=mix(col,float3(.61,.72,.78),smoothstep(0.,.22,above)*(1.-exp(-tau)));
   }
 }
#if !(EB_FEATURES & 4096)
 if(route==17) col*=float3(1.26,.92,.65);
 if(route>=10) col*=1.-.12*dot(uv-.5,uv-.5);
#endif
#if EB_FEATURES & 2048
 return half4(half3(col*v.params.w),half(v.params.w));
#else
 return half4(half3(min(col,16.)),1)*half(v.params.w);
#endif
}
// AgX display transform (Sobotka), polynomial fit by Wrensch. Bright light desaturates
// toward white instead of clipping one channel at a time.
float3 agx(float3 x){
 const float3x3 into=float3x3(.842479,.0423282,.0423757,.0784336,.878468,.0784336,.0792238,.0791661,.879143);
 const float3x3 back=float3x3(1.196879,-.0528969,-.0529716,-.0980209,1.151903,-.0980435,-.0990297,-.0989612,1.151074);
 x=clamp((log2(max(into*x,1e-10))+12.47393)/16.5,0.,1.);
 float3 y=x*x,q=y*y;
 x=15.5*q*y-40.14*q*x+31.96*q-6.868*y*x+.4298*y+.1191*x-.00232;
 // Restrained contrast and chroma, close to a neutral print.
 float l=dot(x,float3(.2126,.7152,.0722));
 x=pow(max(x,0.),float3(1.40));
 l=pow(max(l,0.),1.40);
 x=l+1.26*(x-l);
 return saturate(back*x);
}
fragment half4 finish(
#if EB_FEATURES & 65536
 constant uint& route [[buffer(2)]],device atomic_uint *invalid [[buffer(3)]],
#endif
 float4 xy [[position]],texture2d<float> input [[texture(0)]],constant View& v [[buffer(1)]]){
 float3 x=input.read(uint2(xy.xy)).rgb;
#if EB_FEATURES & 65536
 if(!all(isfinite(x)))atomic_fetch_add_explicit(invalid,1,memory_order_relaxed);
 // The warm sunset look is a display decision. Preserve neutral scene values.
 if(route==17)x*=float3(1.26,.92,.65);
#endif
 if(v.params.z==0){
  float2 uv=xy.xy/float2(input.get_width(),input.get_height())-.5;
#if !(EB_FEATURES & 8192)
  if(WEATHER==5)x*=float3(.055,.13,.31);
  if(WEATHER==3)x*=float3(.64,.79,.94);
  if(WEATHER==2)x*=float3(1.21,.91,.67);
#endif
#if STAGE >= 12
#if EB_FEATURES & 8192
  x*=EXPOSURE;
#else
  x*=EXPOSURE*(1.-.42*dot(uv,uv));
#endif
  // The polynomial returns display values with a 2.2 power already applied.
  return half4(half3(agx(x)),1);
#endif
  x*=1.03*(1.-.53*dot(uv,uv));
  float luma=dot(x,float3(.2126,.7152,.0722));
  x=mix(float3(luma),x,.92);
  x*=mix(float3(.88,.973,1.07),float3(1.06,1.,.94),smoothstep(.04,.94,luma));
  x=saturate(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14));
 }
 return half4(half3(pow(saturate(x),float3(1./2.2))),1);
}
