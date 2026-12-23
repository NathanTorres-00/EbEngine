// Independent energy check. Appended to the film's own Material.metal, compiled unchanged.
// Independent random directions (PCG), three-lobe balance heuristic, and a standard error per channel.
struct Case {float4 base,f0,through,a,b;}; // a: rough metal wet wetRough, b: fuzz film mu mode
struct Result {float4 mean,error,ambient,swap;};
inline uint pcg(thread uint& s){uint o=s;s=o*747796405u+2891336453u;uint w=((o>>((o>>28)+4))^o)*277803737u;return (w>>22)^w;}
inline float unit(thread uint& s){return float(pcg(s)>>8)*5.9604645e-8;}
inline float density(float a,float3 l,float3 v){
 float3 h=normalize(l+v);if(l.y<=0.||h.y<=0.)return 0.;
 float d=h.y*h.y*(a*a-1.)+1.;
 return a*a*h.y/(M_PI_F*d*d*4.*max(1e-6,dot(v,h)));
}
kernel void energy(device Result* out [[buffer(0)]],constant Case* in [[buffer(1)]],constant uint& pass [[buffer(2)]],
 uint id [[thread_position_in_grid]]){
 Case c=in[id];
 Surface s;s.n=float3(0,1,0);s.base=c.base.rgb;s.f0=c.f0.rgb;s.through=c.through.rgb;
 s.rough=c.a.x;s.metal=c.a.y;s.wet=c.a.z;s.wetRough=c.a.w;s.fuzz=c.b.x;s.film=c.b.y;
 float mu=c.b.z;int mode=int(c.b.w);
 float3 v=float3(sqrt(1.-mu*mu),mu,0);
 float a0=max(.002,s.rough*s.rough),a1=max(.002,s.wetRough*s.wetRough);
 uint seed=id*2654435761u^(pass*3266489917u+374761393u);pcg(seed);
 float3 sum=0.,square=0.,swap=0.;const uint N=8192;
 for(uint i=0;i<N;i++){
  float pick=unit(seed),x=unit(seed),phi=6.2831853*unit(seed);float3 l;
  if(pick<.5){float q=sqrt(x);l=float3(q*cos(phi),sqrt(max(0.,1.-x)),q*sin(phi));if(pick<.2)l.y=-l.y;}
  else{float a=pick<.75?a0:a1,ct=sqrt((1.-x)/(1.+(a*a-1.)*x)),st=sqrt(max(0.,1.-ct*ct));
   l=reflect(-v,float3(st*cos(phi),ct,st*sin(phi)));
   if(l.y<=0.)continue;} // density() is zero there, so keeping it would double count transmission
  float pdf=(l.y>0.?.3:.2)*abs(l.y)/M_PI_F+.25*(density(a0,l,v)+density(a1,l,v));
  float3 f=0.;
  if(mode==3)f=float3(.25*abs(l.y)/M_PI_F); // Lambert sheet: one quarter each way
  else if(mode==1)f=l.y>0.?float3(.5*l.y/M_PI_F):0.; // a known answer: Lambert, albedo one half
  else if(mode==2)f=l.y>0.?1.05*surfaceDirect(s,l,v):0.; // a known defect: five percent added
  else f=surfaceDirect(s,l,v);
  float3 w=f/max(pdf,1e-9);sum+=w;square+=w*w;
  if(mode==0&&i<256&&l.y>.03){float3 p=f/l.y,q=surfaceDirect(s,v,l)/v.y;swap=max(swap,abs(p-q)/max(.02,max(p,q)));}
 }
 float3 mean=sum/N;
 out[id].mean=float4(mean,0);out[id].error=float4(square/N-mean*mean,0)/N; // variance of the mean
 out[id].swap=float4(swap,0);
 out[id].ambient=float4(surfaceAmbient(s,v,1.,1.,1.),0);
}
