// River optics. Flow-advected waves, one refracted path through the shared medium,
// and a planar reflection displaced by the actual distance to the reflected object.
inline float3 slopeNoise(float2 p){ // value, d/dx, d/dy
 float2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.),du=30.*f*f*(f*(f-2.)+1.);
 float a=hash(i),b=hash(i+float2(1,0)),c=hash(i+float2(0,1)),d=hash(i+1.);
 float k=a-b-c+d;
 return float3(a+(b-a)*u.x+(c-a)*u.y+k*u.x*u.y,du*(float2(b-a,c-a)+k*u.yx));
}
// Slope of the capillary and gravity ripples. Octaves smaller than a pixel become roughness.
inline float3 riverSlope(float2 p,float t,float fw,float energy){
 float2 slope=0.;float lost=0.,freq=1.7,amp=.115;
 const float2x2 turn=float2x2(.80,.60,-.60,.80);
 float2 q=p;
 for(int i=0;i<5;i++){
  float keep=1.-smoothstep(.16,.48,fw*freq);
  float e=amp*(i<2?.75+.25*energy:energy);
  if(keep>0.){
   float3 n=slopeNoise(q*freq+float2(.37,.61)*t*sqrt(freq)*1.15);
   slope+=(i&1?float2(n.y*.80+n.z*.60,-n.y*.60+n.z*.80):n.yz)*e*keep;
  }
  lost+=e*e*(1.-keep*keep)*.30;
  q=(i&1)?p:turn*p;
  freq*=2.23;amp*=.80;
 }
 return float3(slope,lost);
}
struct RiverHit {float3 color;float z;};
inline float3 riverShade(float3 p,float3 dir,float3 ray,float z,float4 field,float4 bg,float2 uv,float4 radiance,
 constant View& v,texture2d<float> world,texture2d<float> mirror,depth2d<float> shadow,texture2d<float> flow){
 float3 L=v.light.xyz;float t=v.fwd.w;
 float fw=z*2./(v.up.w*world.get_height());
 float grazing=max(.06,-dir.y);
 float2 vel=field.yz;float speed=length(vel);
 // Two overlapping advection phases move detail downstream without stretching it.
 float a0=fract(t*.45),a1=fract(t*.45+.5),w=abs(2.*a0-1.);
 float2 st0=p.xz-vel*(a0-.5)*2.2,st1=p.xz-vel*(a1-.5)*2.2+3.17;
 float energy=.42+.95*saturate(speed*.8);
 float foot=fw/sqrt(grazing);
 float3 s=mix(riverSlope(st0,t,foot,energy),riverSlope(st1,t,foot,energy),w);
 float2 d=float2(.09,0);
 float2 grad=float2(current(flow,p.xz-d).x-current(flow,p.xz+d).x,current(flow,p.xz-d.yx).x-current(flow,p.xz+d.yx).x)/.18;
 float2 slope=clamp(grad*1.15-s.xy,-.62,.62);
 float3 N=normalize(float3(slope.x,1,slope.y));
 float facing=dot(N,-dir);
 if(facing<.03)N=normalize(N-dir*(.03-facing));
 float rough=sqrt(.0009+s.z);
 float sh=shadowAt(p,L,shadow);
 float cosV=saturate(dot(-dir,N));
 // Unresolved waves soften grazing Fresnel (Bruneton et al.).
 float fres=.02+.98*pow(1.-cosV,5.*exp(-2.69*rough))/(1.+22.7*pow(rough,1.5));
 float3 R=reflect(dir,N);R.y=abs(R.y);
 float4 still=mirror.sample(linearClamp,uv);
 float reach=still.a<=0.?1.:saturate(1.-z/max(still.a,z));
 float3 m=R*float3(1,-1,1);
 float2 st=float2(dot(m,v.right.xyz)*v.right.w,dot(m,v.up.xyz)*v.up.w)/max(.08,dot(m,v.fwd.xyz));
 float2 ruv=mix(uv,.5+float2(.5,-.5)*(st+v.params.xy),reach);
 float4 refl=mirror.sample(linearClamp,ruv);
 float3 reflected=refl.a<=0.?min(sky(R,L),6.):refl.rgb;
 float2 outside=abs(ruv-.5)*2.;
 float edge=smoothstep(.94,1.06,max(outside.x,outside.y));
 if(edge>0.)reflected=mix(reflected,radiance.a<0.?radiance.rgb:min(sky(R,L),3.)*.6,edge);
 // Follow the refracted ray through the depth buffer to the actual stream bed.
 float3 D=refract(dir,N,1./1.333),base=p-v.eye.xyz;
 float travel=3.2;float3 bed=bg.a>0.?bg.rgb:float3(.10,.12,.08);bool hit=false;
 float before=0.;
 for(int i=1;i<=11;i++){
  float len=float(i*i)*.0145;
  float3 pos=base+D*len;float zz=dot(pos,v.fwd.xyz);
  float2 q=float2(dot(pos,v.right.xyz)*v.right.w,dot(pos,v.up.xyz)*v.up.w)/zz;
  float2 at=.5+float2(.5,-.5)*(q+v.params.xy);
  if(any(at<0.)||any(at>1.))break;
  float4 b=world.sample(linearClamp,at);
  if(b.a>z-.012&&b.a<=zz){
   float under=saturate((zz-b.a)/max(1e-3,length(D)*(len-before)));
   travel=mix(len,before,under);bed=b.rgb;hit=true;break;
  }
  before=len;
 }
 if(!hit&&bg.a>z)travel=clamp((bg.a-z)/max(.2,-dir.y)*.8,.0,3.2);
 float3 down=float3(.62,.70,.74)*(.55+.45*sh)+float3(2.2,1.7,1.05)*sh*L.y*.55;
 float3 below=bed*transmittance(riverWater,travel)+inscatter(riverWater,travel,down);
 float3 col=mix(below,reflected,fres);
 float3 h=normalize(L-dir);
 float ndl=saturate(dot(N,L));
 float glint=ggx(max(.010,rough),saturate(dot(N,h)),ndl,max(.05,cosV))*(.02+.98*schlick5(dot(h,L)))*ndl;
 col+=min(glint,9.)*sh*float3(7.4,5.57,3.44);
 // Foam is a diffuse bubble raft that tears along advected cell walls.
 float2 fp=mix(st0,st1,step(.5,w));
 float lace=noise(fp*7.+1.6*noise(fp*3.1+t*.2)),fine=noise(fp*31.+lace*3.);
 float wall=1.-abs(2.*lace-1.);
 float pool=exp(-.35*(p.x-7.)*(p.x-7.)-1.74*(12.55-p.z)*(12.55-p.z));
 float amount=saturate(field.w*.72-.10+pool*1.15);
 float ribs=1.-abs(2.*noise(fp*17.+lace*2.4)-1.);
 float foam=smoothstep(1.06-.90*amount,1.42-.70*amount,.46*wall*wall+.34*ribs+.34*fine+.06);
 foam*=smoothstep(.04,.26,amount);
 float thick=saturate(foam*1.25);
 float3 raft=float3(.78,.81,.82)*(float3(.60,.68,.76)*.72+float3(7.4,5.57,3.44)*sh*(.25+.75*ndl)/M_PI_F*.9)*(.68+.32*fine);
 return mix(col,raft,thick*.92);
}
// View from inside the pool, or looking down through it with the eye submerged.
inline float3 poolShade(float3 dir,float3 ray,float above,float4 bg,constant View& v,texture2d<float> flow,depth2d<float> shadow,uint height){
 float3 L=v.light.xyz;float t=v.fwd.w;
 float hit=bg.a>0.?bg.a*length(ray):14.;
 float top=dir.y>.001?max(0.,-above)/dir.y:1e4;
#if EB_FEATURES & 64
 // Back side of the same moving height field used by the air camera.
 if(dir.y>.001){
  for(int j=0;j<4;j++){
   float2 w=v.eye.xz+dir.xz*min(top,hit);
   float h=current(flow,w).x+.004*sin(w.x*2.+w.y*1.4+t*3.);
   top=mix(top,max(.0001,(h-v.eye.y)/dir.y),.72);
  }
 }
#endif
 float dist=min(hit,top);
 Medium pool=riverWater;pool.scatter*=1.9;pool.absorb*=1.35; // suspended bubbles and silt
 float3 through=bg.a>0.?bg.rgb:float3(.10,.24,.25);
 if(top<hit){
  float2 at=v.eye.xz+dir.xz*top;
#if EB_FEATURES & 128
  float2 velocity=current(flow,at).yz;
  float a=fract(t*.45),b=fract(t*.45+.5);
  float energy=.42+.95*saturate(length(velocity)*.8);
  float foot=2.*top/(v.up.w*height*sqrt(max(.06,dir.y)));
  float2 ripple=mix(riverSlope(at-velocity*(a-.5)*2.2,t,foot,energy),
                    riverSlope(at-velocity*(b-.5)*2.2+3.17,t,foot,energy),abs(2.*a-1.)).xy;
  float2 dx=float2(.09,0);
  float2 gradient=float2(current(flow,at+dx).x-current(flow,at-dx).x,current(flow,at+dx.yx).x-current(flow,at-dx.yx).x)/.18;
  float2 slope=clamp(gradient*1.15+ripple,-.62,.62);
#else
  float3 n=slopeNoise(at*3.1+t*.7),k=slopeNoise(at*8.3-t*1.1);
  float2 slope=n.yz*.16+k.yz*.09;
#endif
  float3 N=normalize(float3(slope.x,-1,slope.y));
#if EB_FEATURES & 128
  if(dot(N,-dir)<.03)N=normalize(N-dir*(.03-dot(N,-dir)));
#endif
  float3 T=refract(dir,N,1.333);
  float F=dielectric(saturate(-dot(N,dir)),1.333);
  float3 inside=pool.scatter/(pool.scatter+pool.absorb)*float3(.55,.62,.66);
  float3 sky0=dot(T,T)>0.?min(sky(normalize(float3(T.x,abs(T.y),T.z)),L),5.):0.;
  through=mix(sky0,inside*1.2,F);
 }
 float depth=max(0.,-v.eye.y-min(0.,dir.y*dist*.5));
 float3 glow=float3(.40,.49,.52)+float3(1.5,1.2,.80)*(.12+1.5*pow(saturate(dot(dir,L)),5.));
#if EB_FEATURES & 2
 // Integrate the incoming beam along the normalized camera ray. Project toward
 // the sun through a mean planar interface and modulate with advected ripples.
 float3 beam=-refract(-L,float3(0,1,0),1./1.333);
 float3 incident=0.;
 for(int j=0;j<5;j++){
   float3 x=v.eye.xyz+dir*(dist*(float(j)+.5)/5.);
   float rise=max(0.,current(flow,x.xz).x-x.y);
   float path=rise/max(.1,beam.y);
   float3 surf=x+beam*path;
   float2 vel=current(flow,surf.xz).yz;
   float2 st=surf.xz*2.4-vel*.28*sin(t*1.6);
   float a=noise(st+float2(t*.24,.0))*.68+noise(st*2.6-t*.31)*.32;
   float3 lc=sunProject(surf+.01*L,L);
   float sun=shadow.sample_compare(shadowTest,lc.xy*float2(.5,-.5)+.5,lc.z-.00008);
   incident+=transmittance(pool,path)*(.48+sun*(.25+2.4*smoothstep(.42,.76,a)));
 }
 glow*=incident*.2;
#else
#if EB_FEATURES & 8
 // Coherent incoming-light bands in the plane perpendicular to the refracted sun.
 // The indirect term remains when terrain blocks the direct beam.
 float3 beam=-refract(-L,float3(0,1,0),1./1.333);
 float3 side=normalize(cross(beam,float3(0,1,0))), side2=cross(beam,side);
 float3 beamLight=0.,weight=0.;
 for(int j=0;j<8;++j){
    float u=(j+.5)*.125;
    float3 x=v.eye.xyz+dir*(dist*u);
    float path=max(0.,current(flow,x.xz).x-x.y)/beam.y;
    float3 surf=x+beam*path;
    float2 vel=current(flow,surf.xz).yz;
    float2 st=float2(dot(x,side),dot(x,side2))-.11*vel*sin(t*1.6);
    float mask=.76*noise(st*float2(.98,.46)+float2(.07*t,-.09*t))+.24*noise(st*2.6-t*.17);
    float3 lc=sunProject(surf+.01*L,L);
    float sun=shadow.sample_compare(shadowTest,lc.xy*float2(.5,-.5)+.5,lc.z-.00008);
    float3 a=transmittance(pool,dist*u);
    weight+=a;
    beamLight+=a*transmittance(pool,path)*sun*smoothstep(.40,.70,mask);
 }
 glow*=.72*transmittance(pool,depth)+beamLight/max(weight,.0001)*float3(1.80,1.42,1.07);
#else
 float2 s=(v.eye.xz+ray.xz*min(dist,4.))*1.1;
 float shaft=noise(s+float2(.28,.1)*t)*.6+noise(s*2.9-t*.4)*.4;
 glow*=(.52+.95*shaft)*transmittance(pool,depth);
#endif
#endif
 float3 col=through*transmittance(pool,dist)+inscatter(pool,dist,glow);
 // Drifting organic specks give the volume scale.
 float2 grain=dir.xy*46./max(.3,dir.z)+float2(t*.19,-t*.07);
 float2 cell=floor(grain);float3 h=hash3(cell.xyx+2.);
 float speck=(1.-smoothstep(.01,.06,length(fract(grain)-.2-.6*h.xy)))*step(.80,h.z);
 return col+speck*float3(.10,.13,.12)*glow;
}
