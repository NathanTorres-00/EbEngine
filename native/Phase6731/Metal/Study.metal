// Numerical checks and fixed-light studies of the shared surface definitions.
struct Probe {float4 value,extra;};
inline Surface sampleSurface(uint kind,float rough){
 Surface s;s.rough=rough;s.n=float3(0,1,0);s.base=1.;
 if(kind==1){s.metal=1.;s.f0=1.;}
 if(kind==2){s.wet=1.;s.wetRough=.15;}
 if(kind==3)s.fuzz=1.;
 if(kind==4){s.base=.5;s.through=.5;}
 if(kind==5){s.film=260.;s.f0=.35;s.base=.6;}
 return s;
}
// The lobe used through 6.7.2, retained only so the checks have a known failure.
inline float3 legacyLobe(float3 base,float rough,float3 N,float3 L,float3 V){
 float ndl=saturate(dot(N,L)),ndv=max(.001,dot(N,V));
 float3 h=normalize(L+V);float a2=pow(rough,4.),d=saturate(dot(N,h));
 float D=a2/(M_PI_F*pow(1.+d*d*(a2-1.),2.)+.00001),k=.125*(rough+1)*(rough+1);
 float F=.035+.965*pow(1.-saturate(dot(V,h)),5.);
 return base*ndl/M_PI_F+D*F*.25/(mix(ndl,1.f,k)*mix(ndv,1.f,k))*ndl;
}
inline float radical(uint i){i=reverse_bits(i);return float(i)*2.3283064365e-10;}
// Reflected plus transmitted energy under uniform unit light, and worst reciprocity error.
kernel void furnace(device Probe* out [[buffer(0)]],constant uint& kinds [[buffer(1)]],uint id [[thread_position_in_grid]]){
 uint kind=id/64,r=(id%64)/8,m=id%8;
 float rough=.15+.85*float(r)/7.,mu=min(.9999,.08+.92*float(m)/7.);
 float3 v=float3(sqrt(1.-mu*mu),mu,0);
 bool old=kind+1==kinds;
 Surface s=sampleSurface(old?0:kind,rough);
 float3 sum=0.;float worst=0.;
 const uint N=16384;
 for(uint i=0;i<N;i++){
  float2 u=float2(((i>>2)+.5)*4./N,radical(i>>2)); // strategies share one stratified set
  // Half cosine, half GGX importance, balance heuristic by mixture density.
  float3 l;float a=min(rough*rough,s.wet>0.?s.wetRough*s.wetRough:1.);
  bool lobe=i&1;
  float ph=6.2831853*u.y;
  if(lobe){
   float c=sqrt((1.-u.x)/(1.+(a*a-1.)*u.x)),q=sqrt(max(0.,1.-c*c));
   float3 facet=float3(q*cos(ph),c,q*sin(ph));
   if(dot(facet,v)<=0.)continue; // zero sample, a masked facet has no reflection
   l=reflect(-v,facet);
  }else{float q=sqrt(u.x);l=float3(q*cos(ph),sqrt(1.-u.x),q*sin(ph));if(i&2)l.y=-l.y;}
  float3 h=normalize(l+v);float ndh=saturate(h.y);
  float q2=ndh*ndh*(a*a-1.)+1.;
  float pdf=.25*abs(l.y)/M_PI_F+.5*a*a*ndh/(M_PI_F*q2*q2*4.*max(1e-4,dot(v,h)));
  float3 f=old?legacyLobe(1.,rough,s.n,l,v):surfaceDirect(s,l,v);
  sum+=f/max(1e-6,pdf);
  if(i%64<4&&l.y>.05){
   float3 a0=f/l.y,b0=(old?legacyLobe(1.,rough,s.n,v,l):surfaceDirect(s,v,l))/v.y;
   worst=max(worst,abs(a0.x-b0.x)/max(.02,max(a0.x,b0.x)));
  }
 }
 out[id].value=float4(sum/N,worst);out[id].extra=float4(kind,rough,mu,0);
}

// Matched spheres under one fixed sun and sky. Columns are materials, rows are the
// retired shader followed by the shared model and its channels.
constant float4 studySet[8]={ // material id, radius in metres, height, tint
 float4(1.,.42,1.6,1.),float4(1.,.42,-.12,1.),float4(.25,.42,58.,1.),float4(2.,.28,1.6,.9),
 float4(4.4,.040,1.2,0.),float4(8.,.016,1.2,1.),float4(20.,.085,1.2,0.),float4(6.4,.22,1.2,.9)};
fragment half4 materialSheet(float4 xy [[position]],constant View& base [[buffer(1)]],constant SkyField& air [[buffer(6)]],
 constant float4& size [[buffer(7)]],depth2d<float> shadow [[texture(0)]],array<texture2d<float>,9> tex [[texture(1)]],
 texture3d<half> probes [[texture(10)]],texture2d<float> gi [[texture(11)]]){
 float cell=size.x/8.;
 int2 at=int2(xy.xy/cell);float2 q=(fract(xy.xy/cell)-.5)*float2(2.25,-2.25);
 float d2=dot(q,q);
 if(at.y>5||d2>1.)return half4(.055,.058,.06,1.);
 float4 set=studySet[at.x];
 View v=base;
 v.fwd.xyz=float3(0,0,1);v.right.xyz=float3(1,0,0);v.up.xyz=float3(0,1,0);v.light=float4(normalize(float3(-.58,.62,-.53)),6.);
 float3 n=float3(q,-sqrt(1.-d2)),c=float3(900.,set.z,900.);
 v.eye=float4(c-float3(0,0,60.*set.y),1.);
 constexpr float channel[6]={0,0,1,2,5,4};
 v.params=float4(0,0,channel[at.y],1);
 Raster a;a.clip=xy;a.world=c+n*set.y;a.normal=float4(n,set.w);a.id=set.x;
 if(at.x==4){a.id=4.+.8*(n.y*.5+.5);a.normal.w=n.x;}
 if(at.x==5){a.normal.w=.75+.55*n.y;}
 if(at.x==6){a.id=20.+.4*(n.x*.5+.5);a.normal.w=.9-.5*n.y;}
 if(at.x==7){a.id=6.+.9*(n.y*.5+.5);}
 float4 target=float4(size.xy,0,2.25/cell/59.);
#if EB_FEATURES & 4194304
 half4 col=at.y==0?shadeSurface<true>(a,v,shadow,tex,probes):valleySurface<true>(a,v,shadow,tex,air,gi,target,gi,gi);
#else
 half4 col=at.y==0?shadeSurface<true>(a,v,shadow,tex,probes):valleySurface<true>(a,v,shadow,tex,air,gi,target,gi);
#endif
 float3 x=float3(col.rgb);
 if(at.y<2)x=agx(x*EXPOSURE);else x=pow(saturate(at.y==5?x*.6:x),at.y==2?1./2.2:1.);
 return half4(half3(x),1);
}
