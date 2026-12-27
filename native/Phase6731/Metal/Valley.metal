// River Valley materials. Each branch fills one shared Surface, which is lit once.
struct SkyField {float4 c[9];}; // cosine-convolved sky and ground, mean radiance
inline float3 skyMean(constant SkyField& s,float3 n){
 float3 e=s.c[0].rgb+s.c[1].rgb*n.y+s.c[2].rgb*n.z+s.c[3].rgb*n.x
  +s.c[4].rgb*n.x*n.y+s.c[5].rgb*n.y*n.z+s.c[6].rgb*(3.*n.z*n.z-1.)
  +s.c[7].rgb*n.x*n.z+s.c[8].rgb*(n.x*n.x-n.y*n.y);
 return max(e,.02);
}
// Project the visible sky, including clouds and a sunlit ground, onto nine terms.
kernel void skyHarmonics(device SkyField& out [[buffer(0)]],constant View& v [[buffer(1)]],uint id [[thread_position_in_grid]]){
 float3 L=v.light.xyz,sum[9];
 for(int i=0;i<9;i++)sum[i]=0.;
 const int N=1536;
 for(int i=0;i<N;i++){
  float y=1.-2.*(i+.5)/N,a=i*2.39996323,r=sqrt(1.-y*y);
  float3 d=float3(r*cos(a),y,r*sin(a));
  float3 c=y>0.?min(sky(d,L),4.):float3(.20,.215,.13);
  float w=12.5663706/N;
  float b[9]={.282095,.488603*d.y,.488603*d.z,.488603*d.x,1.092548*d.x*d.y,1.092548*d.y*d.z,
   .315392*(3.*d.z*d.z-1.),1.092548*d.x*d.z,.546274*(d.x*d.x-d.y*d.y)};
  for(int k=0;k<9;k++)sum[k]+=c*b[k]*w;
 }
 constexpr float g[9]={.282095,.488603*.666667,.488603*.666667,.488603*.666667,1.092548*.25,1.092548*.25,.315392*.25,1.092548*.25,.546274*.25};
 for(int k=0;k<9;k++)out.c[k]=float4(sum[k]*g[k],0);
}
// Nearest scan projection chosen in world space. Several film samples blend the seam.
struct Scan {float3 albedo,n;float ao,rough;};
inline Scan scanAt(array<texture2d<float>,9> tex,int set,float3 p,float3 N,float scale,float strength){
 float3 w=pow(abs(N),float3(6.));w/=w.x+w.y+w.z;
 float pick=hash3(floor(p*230.)).x;
 int axis=pick<w.x?0:pick<w.x+w.y?1:2;
 float2 uv=(axis==0?p.zy:axis==1?p.xz:p.xy)*scale;
 // Two unrelated rotations hide repetition of the one-metre scan.
 float2 uv2=float2(uv.x*.29-uv.y*.23,uv.x*.23+uv.y*.29)+.37;
 float3 arm=tex[set+2].sample(tiled,uv).rgb;
 float3 a=tex[set].sample(tiled,uv).rgb,b=tex[set].sample(tiled,uv2).rgb;
 float3 m=tex[set+1].sample(tiled,uv).rgb*2.-1.,k=tex[set+1].sample(tiled,uv2).rgb*2.-1.;
#if EB_FEATURES & 512
 float2 uvNormal=float2(.29*k.x+.23*k.y,-.23*k.x+.29*k.y)/length(float2(.29,.23));
 float2 t=(m.xy+.7*uvNormal)*strength;
#else
 float2 t=(m.xy+.7*k.xy)*strength;
#endif
 Scan s;
 s.albedo=a*clamp(b/max(.02,dot(b,float3(.333)))*.35+b*2.2+.12,.35,1.9);
#if EB_FEATURES & 512
 float3 grad=axis==0?float3(0,t.y,t.x):axis==1?float3(t.x,0,t.y):float3(t.x,t.y,0);
 s.n=normalize(N+(grad-N*dot(grad,N)));
#else
 s.n=normalize(N+(axis==0?float3(0,t.y,t.x):axis==1?float3(t.x,0,t.y):float3(t.x,t.y,0)));
#endif
 s.ao=arm.r;s.rough=arm.g;
 return s;
}
// Rounded stones packed on a warped grid. x height, y tone, zw slope.
inline float4 cobbles(float2 p,float missing){
 float2 i=floor(p),f=fract(p);
 float best=8.,second=8.;float2 away=0.,cell=0.;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
  float2 g=float2(x,y),h=hash3((i+g).xyx+7.1).xy;
  float2 r=g+.12+.76*h-f;
  float d=dot(r,r)*(.75+.6*h.x);
  if(d<best){second=best;best=d;away=r;cell=i+g;}else second=min(second,d);
 }
 // Each stone is a dome cut by its neighbours, so silt shows between rounded outlines.
 float edge=saturate((sqrt(second)-sqrt(best))*3.4);
 float3 kind=hash3(cell.xyx+1.9);
 float dome=sqrt(saturate(1.-best*(2.7+4.*kind.x*kind.x)));
 dome*=smoothstep(missing-.06,missing+.06,kind.y); // empty cells expose the finer bed
 return float4(min(sqrt(edge),dome),hash(cell+3.7),away*(1.4-.5*dome));
}
inline float4 gravel(float2 coord, thread float &coverage){
    float2 st=coord+.05*float2(noise(coord*5.),noise(coord.yx*5.));
    float4 big=cobbles(st*float2(4.3,4.9),.52);
    float pick=smoothstep(.16,.36,big.x);
    float4 stone=big;
#if EB_FEATURES & 4
    if(pick<1.){
#endif
    float4 mids=cobbles(st*float2(12.,13.3)+8.,.40),small=cobbles(st*float2(37.,41.)+3.,-1.);
    small=mix(small,mids,smoothstep(.12,.34,mids.x));
    // Large stones sit proud of finer gravel in patches.
    stone=mix(small,big,pick);
#if EB_FEATURES & 4
    }
#endif
    coverage=pick;
    return stone;
}
inline float3 pebbleTone(float t,float grain){
 float3 c=t<.45?mix(float3(.12,.125,.12),float3(.27,.265,.245),t/.45):
  t<.75?mix(float3(.25,.205,.15),float3(.36,.32,.255),(t-.45)/.3):
  t<.9?float3(.19,.115,.08):float3(.46,.45,.42);
 return c*(.72+.56*grain);
}
// Joint bilateral upsampling of the traced grid. Thin or defocused edges that match no
// traced depth borrow their neighbourhood average, which avoids a visible lattice.
inline float3 traced(texture2d<float> gi,float2 pixel,float z,float2 size,thread float& found){
 float2 q=pixel/size*float2(gi.get_width(),gi.get_height())-.5;
 int2 a=int2(floor(q)),hi=int2(gi.get_width(),gi.get_height())-1;float2 f=q-float2(a);
 float3 sum=0.,any=0.;float total=0.,loose=0.;
 float gate=1./(.03+.035*z);
 for(int y=0;y<2;y++)for(int x=0;x<2;x++){
  float4 g=gi.read(uint2(clamp(a+int2(x,y),int2(0),hi)));
  if(g.a<=0.)continue;
  float k=(x?f.x:1.-f.x)*(y?f.y:1.-f.y),w=k*saturate(1.5-abs(g.a-z)*gate);
  sum+=g.rgb*w;total+=w;any+=g.rgb*k;loose+=k;
 }
 float lack=saturate(1.-1.6*total);
 if(lack>0.){ // an edge: look two cells out for the same surface, fading in smoothly
  for(int y=-1;y<3;y++)for(int x=-1;x<3;x++){
   float4 g=gi.read(uint2(clamp(a+int2(x,y),int2(0),hi)));
   if(g.a<=0.)continue;
   float2 e=float2(x,y)-f;
   float w=lack*saturate(1.-dot(e,e)*.235)*saturate(1.5-abs(g.a-z)*gate)*.5;
   sum+=g.rgb*w;total+=w;
  }
 }
 sum+=any*.02;total+=loose*.02;
 found=saturate(loose*2.+total);
 return sum/max(total,1e-4);
}
#if EB_FEATURES & 4194304
#define OPTICAL_PARAM ,texture2d<float> fluxMap
#define OPTICAL_BIND ,texture2d<float> fluxMap [[texture(13)]]
#define OPTICAL_PASS ,fluxMap
#else
#define OPTICAL_PARAM
#define OPTICAL_BIND
#define OPTICAL_PASS
#endif
template<bool cutout>
inline half4 valleySurface(Raster a,View v,depth2d<float> shadow,
 array<texture2d<float>,9> tex,constant SkyField& air,texture2d<float> gi,float4 target,texture2d<float> flowMap OPTICAL_PARAM){
 bool mirrored=v.eye.w<0;
 if(cutout&&mirrored&&a.world.y<0)discard_fragment();
 float3 p=a.world,V=v.eye.xyz-p,L=v.light.xyz;
 float dist=length(V),t=a.normal.w,id=a.id;V/=dist;
 float3 N=normalize(a.normal.xyz);
 if(dot(N,V)<0)N=-N;
#if EB_FEATURES & 131072
 if(cutout&&id>22.5){
   float2 uv=a.normal.xy;
   float r2=dot(uv,uv);
   if(r2>=1.f)discard_fragment();
   float front=sqrt(1.f-r2);
#if EB_FEATURES & 524288
   // Water to air. Leave the transmissive core open to actual scene depth.
   // This approximates straight transmission and omits lens distortion.
   if(r2<.55f)discard_fragment();
#endif
   N=normalize(v.right.xyz*uv.x+v.up.xyz*(uv.y/.89f)-v.fwd.xyz*front);
   p-=v.fwd.xyz*(front*a.normal.z);
   V=normalize(v.eye.xyz-p);
 }
#endif
 float3 G=N;
 float z=dot(p-v.eye.xyz,v.fwd.xyz);
 float fw=dist*target.w; // metres per pixel
 Surface s;s.n=N;
 float3 glow=0.;
 float waterHeight=0.;
#if EB_FEATURES & 1024
 if(id<1.5&&p.y<1.4&&all(abs(p.xz)<40.))waterHeight=current(flowMap,p.xz).x;
#endif
 float relativeY=p.y-waterHeight;
 float shelter=.62; // used where no traced light matches this surface
 if(id<.5){
  float broad=noise(p.xz*.18),mid=noise(p.xz*1.3+broad*3.);
  float slope=1.-abs(a.normal.y);
  float cliff=smoothstep(.16,.42,slope+.16*(broad-.5))*smoothstep(3.,11.,p.y);
  cliff=max(cliff,smoothstep(20.,34.,p.y+9.*broad));
  if(cliff<.99){
   Scan soil=scanAt(tex,0,p,N,.48,.55);
   float3 turf=mix(float3(.070,.098,.026),float3(.150,.148,.056),.6*mid+.5*broad-.12);
   turf*=.62+.75*soil.albedo.y*3.;
   float grow=smoothstep(.05,.42,p.y+.16*(mid-.5));
   s.base=mix(soil.albedo*float3(.95,.9,.8),turf,grow*(.72+.2*mid));
   s.n=soil.n;s.rough=mix(soil.rough,.92,grow);s.ao=mix(1.,soil.ao,.8);
   s.fuzz=.35*grow;
#if EB_FEATURES & 262144
   float floorMask=grow*(1.-smoothstep(3.,11.,length(p.xz-float2(-10.,19.))));
   if(floorMask>.001){
     float mat=noise(p.xz*3.+broad*2.);
     float litter=smoothstep(.35,.74,.6*mid+.4*mat)*floorMask;
     s.base=mix(s.base,float3(.108,.062,.026)*(.48+1.5*soil.albedo.y),litter);
     s.ao*=1.-.32*litter;
     s.fuzz+=.27*floorMask*(1.-mat);
   }
#endif
   float bank=1.-smoothstep(.02,.24,relativeY+.12*(mid-.5));
   if(bank>0.){
#if EB_FEATURES & 256
    // Blend scalar height and world-space gradients, never projected UVs. One loop keeps a
    // single copy of the pattern in the shader. Three copies slowed every ground pixel by 9%.
    // Below about 25 degrees the stretch is under 10%, so only the vertical projection runs.
    float3 weight=pow(abs(N),float3(5));
    weight=max(0.,weight-float3(.022,0,.022)*weight.y);
    weight/=max(.00001,weight.x+weight.y+weight.z);
    float pick=0.;float4 stone=0.;float3 tilt=0.;
    for(int axis=0;axis<3;axis++){
      float share=weight[axis];
      if(axis!=1&&share<=.001)continue;
      float cover;float4 g=gravel(axis==0?p.zy:axis==1?p.xz:p.xy,cover);
      pick+=share*cover;stone+=share*g;
      tilt+=share*(axis==0?float3(0,g.w,g.z):axis==1?float3(g.z,0,g.w):float3(g.z,g.w,0));
    }
    tilt-=dot(tilt,N)*N;
#else
    float pick;float4 stone=gravel(p.xz,pick);
    float3 tilt=float3(stone.z,0,stone.w);
#endif

    float vis=1.-smoothstep(.02,.09,fw*mix(1.,.35,pick));
    float3 rock=pebbleTone(stone.y,noise(p.xz*90.))*(.55+1.6*soil.albedo.g+.5*(noise(p.xz*31.)-.5));
    rock=mix(rock,float3(.20,.185,.145)*(.7+.6*noise(p.xz*160.)),.55*smoothstep(.45,.75,noise(p.xz*1.1+9.)));
    float sunk=smoothstep(.05,-.25,p.y);
    rock=mix(mix(float3(.105,.095,.072),rock,vis),rock,smoothstep(.05,.42,stone.x));
    rock*=mix(1.,mix(.30,.50,sunk)+mix(.70,.50,sunk)*stone.x,vis);
    // Thin algae favours calm, submerged stones.
    rock=mix(rock,rock*float3(.62,.70,.33),.55*smoothstep(.1,-.35,p.y)*mid);
    s.base=mix(s.base,rock,bank);
    s.n=normalize(mix(s.n,normalize(N-tilt*mix(1.5,.75,sunk)*vis),bank));
    s.ao*=mix(1.,.45+.55*stone.x,bank*vis);s.fuzz*=1.-bank;
    s.rough=mix(s.rough,.55,bank);
    s.wet=bank*(1.-smoothstep(.02,.16,relativeY));
   }
  }
  if(cliff>0.){
   Scan far=scanAt(tex,3,p,N,.046,.95);
   Scan near=scanAt(tex,3,p+17.,N,.31,.55);
   float warp=billows(p.xz*.045+p.y*.021);
   float bed=p.y*.42+3.8*warp+.03*p.x;
   float layer=noise(float2(bed,1.7))*.62+noise(float2(bed*3.3,p.x*.05))*.38;
   float3 rock=mix(float3(.105,.112,.122),float3(.30,.285,.262),smoothstep(.22,.78,layer));
   rock=mix(rock,float3(.255,.195,.140),.42*smoothstep(.56,.78,warp));
   rock*=(.42+1.9*far.albedo.g)*(.66+1.15*near.albedo.g);
   float3 n=normalize(far.n+.55*(near.n-N));
   n=normalize(n+float3(0,.30*(layer-.5),0));
   // Trees thin out with height. Their distant canopy is a rough dark layer.
   float cover=(1.-smoothstep(15.,30.,p.y+14.*(warp-.5)))*smoothstep(.62,.30,slope);
   float crown=noise(p.xz*1.1)*.6+noise(p.xz*2.7)*.4;
   rock=mix(rock,float3(.030,.046,.026)*(.35+1.4*crown),cover*.92);
   // Snow settles where the fractured surface, rather than the smooth mesh, faces up.
   float settle=n.y*.75+.35*N.y+.32*(warp-.5)+.12*(near.albedo.g-.3);
   float snow=smoothstep(.50,.62,settle+.012*(p.y-46.))*smoothstep(24.,40.,p.y+12.*(warp-.5));
   s.base=mix(s.base,mix(rock,float3(.80,.835,.87),snow),cliff);
   s.n=normalize(mix(s.n,mix(n,N,.55*snow),cliff));
   s.rough=mix(s.rough,mix(.82,.62,snow),cliff);
   s.ao*=mix(1.,(.45+.55*far.ao)*(.6+.4*smoothstep(.15,.6,layer)),cliff*(1.-snow));
   s.fuzz*=1.-cliff;
  }
  shelter=mix(.62,.92,saturate(p.y/22.));
 }else if(id<1.5){
  Scan face=scanAt(tex,3,p,N,.55,.85);
  Scan grain=scanAt(tex,3,p*1.7+3.,N,1.9,.50);
  float veins=billows(p.xy*2.1+p.z*float2(1.3,2.1));
  float3 stone=face.albedo*(.55+1.5*grain.albedo.g);
  stone=mix(stone,dot(stone,float3(.33))*float3(1.02,1.,.96),.45)*(.95+.75*veins)*1.35;
  stone*=.78+.3*t;
  float detail=1.-smoothstep(.002,.012,fw);
  s.n=normalize(face.n+(grain.n-N)*detail);
  s.ao=face.ao*mix(1.,.55+.45*grain.ao,detail);s.rough=mix(.72,.9,face.rough);
  // Pale crustose lichen on exposed faces, moss in damp upward pockets.
  float spots=noise(p.xz*13.+p.y*9.)*.55+noise(p.xy*37.)*.45;
  float crust=smoothstep(.60,.70,spots+.16*(veins-.5))*smoothstep(.25,.7,p.y);
  stone=mix(stone,mix(float3(.34,.335,.275),float3(.33,.255,.125),smoothstep(.66,.70,noise(p.zy*7.))),crust*.42);
  float tuft=noise(p.xz*150.+p.y*70.);
  float moss=smoothstep(.62,.86,.50*s.n.y+.62*veins+.12*tuft-.10*face.albedo.g)*smoothstep(.16,.45,p.y);
  stone=mix(stone,mix(float3(.030,.046,.010),float3(.115,.135,.028),tuft*.7+.3*veins),moss);
  s.fuzz=moss*.8;s.rough=mix(s.rough,.95,moss);
  s.n=normalize(s.n+moss*detail*.55*(hash3(floor(p*330.))-.5));
  s.base=clamp(stone,.012,.62);
  // Splash keeps rock near the falls damp above the mean waterline.
  float splash=exp(-.55*max(0.,length(p.xz-float2(7.,12.6))-2.2));
  float line=.13+.10*noise(p.xz*5.)+.9*splash;
  s.wet=(1.-smoothstep(line*.35,line,relativeY))*(1.-.6*moss);
  s.wetRough=mix(.10,.26,grain.rough);
 }else if(id<2.5){
  Scan bark=scanAt(tex,6,p,N,.62,.9);
  s.base=bark.albedo*(.40+.70*t)*float3(.90,.92,.90);
  s.n=bark.n;s.ao=bark.ao;s.rough=.88;
  float lichen=smoothstep(.60,.76,noise(p.xz*9.+p.y*5.)*.6+noise(p.xy*31.)*.4);
  s.base=mix(s.base,float3(.20,.225,.155),lichen*.45);
 }else if(id<3.5){
  s.base=mix(float3(.070,.092,.022),float3(.13,.135,.048),noise(p.xz*7.))*t;
  s.through=s.base*float3(.9,1.,.35);s.rough=.55;
 }else if(id<4.9){
  float u=(id-4.)*1.25,w=abs(t);
  float detail=1.-smoothstep(.0004,.0018,fw);
  float side=abs(fract((u-.30*w)*9.)-.5);
  float rib=(1.-smoothstep(.02,.085,side))*(1.-.5*w),spine=1.-smoothstep(.012,.05,w);
  float net=noise(p.xz*420.+p.y*260.);
  float vein=max(rib*.55,spine)*detail;
  float age=noise(p.xz*11.+p.y*7.);
  s.base=mix(float3(.050,.098,.022),float3(.105,.148,.036),.55*age+.25*u+.10*net*detail);
  s.base=mix(s.base,float3(.135,.165,.062),vein*.7);
  s.through=float3(.170,.250,.030)*(1.-.62*vein)*(.9+.14*net*detail);
  // Blistered blade between depressed veins and a waxy cuticle.
  s.n=normalize(N+detail*float3(.12*(net-.5),0,.12*(noise(p.zx*390.)-.5))+N.zxy*.16*(side-.25)*detail);
  s.rough=.40+.14*age;s.fuzz=.12;
 }else if(id<5.5){
  float detail=1.-smoothstep(.004,.03,fw);
  float needle=noise(p.xz*85.+p.y*47.),clump=noise(p.xz*6.+p.y*9.);
  s.base=mix(float3(.026,.045,.020),float3(.072,.102,.042),.55*clump+.45*needle)*(.55+.62*t);
  s.through=s.base*float3(.55,.75,.22);
  s.n=normalize(N+(hash3(floor(p*mix(40.,120.,detail)))-.5)*.95*detail);
  s.ao=mix(.8,.45+.55*needle,detail);s.rough=.62;s.f0=.025;
 }else if(id<6.95){
  float u=saturate((id-6.)*1.12);
  float patchy=noise(p.xz*.55),dry=smoothstep(.55,.86,.6*noise(p.xz*2.3)+.4*patchy+.22*t-.1);
  s.base=mix(float3(.066,.098,.022),float3(.135,.165,.045),.35+.5*patchy*t)*(.55+.55*t);
  s.base=mix(s.base,float3(.205,.170,.078),dry*.62);
#if EB_FEATURES & 262144
  float shade=1.-smoothstep(5.,13.,length(p.xz-float2(-10.,19.)));
  float dryTips=shade*smoothstep(.45,.77,patchy)*smoothstep(.20,.95,u);
  s.base=mix(s.base,float3(.245,.158,.056),.68*dryTips);
  s.base*=mix(1.,.47+.53*u,shade);
#endif
  s.through=s.base*float3(1.25,1.25,.42);
  // Blades share light with the sward around them.
  s.n=normalize(mix(N,float3(0,1,0),.38));
  s.ao=mix(.55,1.,u);s.rough=.5;s.f0=.03;
 }else if(id<7.5){
  float detail=1.-smoothstep(.001,.006,fw);
  float age=noise(p.xz*2.1+p.y*1.7),net=noise(p.xz*130.+p.y*90.);
  s.base=mix(float3(.050,.088,.018),float3(.115,.150,.034),.7*age+.2*net*detail)*(.55+.5*t);
  s.through=float3(.150,.200,.026)*(.5+.55*t)*(.75+.5*net*detail);
  s.n=normalize(N+(hash3(floor(p*28.))-.5)*.5);s.rough=.42+.1*age;
 }else if(id<9.){
  float detail=1.-smoothstep(.0003,.0016,fw);
  float cell=noise(p.xy*1500.+p.z*900.),broad=noise(p.xy*130.);
  float vein=pow(abs(sin(260.*p.x+190.*p.z+1.2*broad)),8.)*detail;
  float value=smoothstep(.40,1.42,t+.15*(broad-.5));
  s.base=mix(float3(.055,.030,.215),float3(.270,.175,.520),value);
  s.base*=(1.-.07*vein)*(.90+.18*cell*detail);
  float eye=1.-smoothstep(.05,.36,abs(id-8.4));
  s.base=mix(s.base,float3(.80,.74,.60),eye*.85);
  s.through=mix(float3(.105,.050,.300),float3(.30,.20,.50),value)*(1.-.35*vein);
  s.n=normalize(N+detail*.20*(float3(cell,broad,noise(p.zy*900.))-.5));
  s.rough=.58;s.fuzz=.45;
#if EB_FEATURES & 262144
  // Small-scale pigment, pale banner and pollen concentrated in the throat.
  float ridge=pow(abs(sin(p.x*470.+p.y*165.+p.z*360.+3.*broad)),12.)*detail;
  float pigment=smoothstep(.2,.8,broad)*(.5+.5*cell);
  s.base*=mix(float3(.68,.62,.84),float3(1.23,.97,1.10),pigment);
  s.base=mix(s.base,float3(.85,.61,.21),eye*detail*smoothstep(.59,.82,cell));
  s.through*=1.-.38*ridge;
  s.fuzz=.56;s.rough=.50+.12*ridge;
#endif
 }else if(id<10.5){
  s.base=0.;s.f0=.02;s.rough=.05;
  float3 R=reflect(-V,N);
  // A bead mostly shows the petal under it. Light gathers on the side away from the sun.
  float3 petal=float3(.21,.13,.46)*(.45+.75*saturate(dot(N,V)));
  float gather=pow(saturate(.55-.75*dot(N,L)+.25*dot(N,V)),2.);
  glow=petal*skyMean(air,float3(0,1,0))*(.75+1.7*gather)
   +min(sky(R,L),2.)*(.02+.55*schlick5(dot(N,V)))*smoothstep(-.35,.5,R.y)
   +float3(26.,20.,13.)*pow(saturate(dot(R,L)),900.);
 }else if(id<11.5){
  s.base=mix(float3(.115,.060,.022),float3(.21,.135,.055),noise(p.xz*60.))*t;s.through=s.base*.4;s.rough=.75;
 }else if(cutout){
  s.rough=.5;
  if(id<12.5){
   if(p.y<0.)discard_fragment();
   float a0=noise(float2(p.x*5.,p.y*1.4+v.fwd.w*5.));
   float age=(sqrt(.1936+19.62*max(0.,3.72-p.y))-.44)/9.81;
   float2 sheet=float2(p.x*18.+p.z*2.,(age-v.fwd.w)*21.);
   sheet.x+=1.4*noise(sheet*.49)+.41*noise(sheet*1.5);
   float strands=noise(sheet*float2(4.,.63)+a0);
   float air0=billows(sheet*.74+float2(0.,strands*.31));
   float aerated=saturate(.19*strands+.84*air0+.30*smoothstep(.12,.72,age));
   float froth=noise(sheet*4.2+strands*2.);
   // Fibres stretch with fall time. Feather each ribbon and let the stratified film
   // samples resolve partial coverage, instead of cutting hard strips.
   float fibre=noise(float2(p.x*150.+p.z*31.+2.4*strands,(age-v.fwd.w)*17.+froth*1.5));
   float fine=noise(float2(p.x*390.+p.z*90.,(age-v.fwd.w)*29.));
   float edge=saturate(abs(a.normal.x)/.43);
   float cover=smoothstep(.26,.80,.52*fibre+.22*fine+.34*froth+.22*aerated-(id>12.1?.10:.0));
   cover=saturate(cover+.9*(1.-smoothstep(.16,.52,age))); // water is still a closed sheet at the lip
   cover*=1.-smoothstep(.35,1.,edge)*.85;
#if EB_FEATURES & 2097152
   if(id>12.35){
     float thickness=a.normal.y;
     float mass=smoothstep(.008,.08,thickness);
     float ripple=noise(float2(p.x*7.f+age*1.5f,(age-v.fwd.w)*4.f));
     float cloud=noise(float2(p.x*16.f+2*ripple,(age-v.fwd.w)*7.f));
     cover=mass;
     aerated=saturate(.36+.19*cloud+.14*ripple+.09*age+.07*froth);
     fibre=mix(.5,.66*ripple+.34*fibre,.5);
     froth=mix(.5,froth,.35);
   }
#endif
   float order=fract(52.9829189*fract(dot(floor(a.clip.xy),float2(.06711056,.00583715))));
   float turn=(v.params.x*target.x+1.)*.5;
   if(cover<fract(order+turn))discard_fragment();
   // Bubbly water scatters like a pale volume. Clear tongues keep the pool colour.
   float white=smoothstep(.36,.92,aerated);
   s.base=mix(float3(.10,.165,.165),float3(.80,.835,.85),white)*(.60+.40*t);
   s.through=s.base*.55;s.rough=.30;
   s.n=normalize(N+float3((fibre-.5)*1.9,(froth-.5)*.9,0));
   s.ao=.40+.60*smoothstep(.15,.75,fibre*.55+froth*.45);
   shelter=.85;
  }else if(id<14.5){s.base=float3(.72,.78,.82);s.through=.35;shelter=.9;}
  else if(id<16.5){
   float vane=noise(p.xy*160.);
   s.base=float3(.115,.100,.082)*t*(.75+.5*vane);s.through=s.base*.35;s.fuzz=.3;s.rough=.62;shelter=.95;
  }else if(id<17.5){s.base=float3(.46,.44,.41)*t;s.through=.10;s.fuzz=.35;s.rough=.66;shelter=.95;}
  else if(id<18.5){s.base=float3(.008,.006,.005);s.rough=.08;s.wet=1.;s.wetRough=.05;}
  else if(id<19.5){s.base=float3(.62,.33,.05);s.rough=.3;}
  else if(id<20.5){
   // Rainbow trout. u runs head to tail, t from back to belly.
   float2 skin=float2((id-20.)*2.5,t);
   float2 cell=skin*float2(84.,40.);cell.x+=.5*floor(cell.y);
   float2 local=fract(cell)-.5;
   float detail=1.-smoothstep(.0007,.003,fw);
   float body=smoothstep(.16,.24,skin.x);
   float lap=smoothstep(.30,.52,length(float2(local.x+.18,local.y*1.05)))*detail*body;
   float flank=smoothstep(.52,.98,t),belly=smoothstep(1.02,1.24,t);
   float3 back=mix(float3(.050,.062,.030),float3(.105,.112,.058),noise(skin*float2(26.,13.)));
   float3 side=float3(.33,.335,.295);
   s.base=mix(back,side,flank);s.base=mix(s.base,float3(.70,.68,.62),belly);
   float stripe=exp(-95.*(t-.90)*(t-.90))*(.55+.45*noise(skin*float2(17.,3.)));
   s.base=mix(s.base,float3(.52,.135,.115),.62*stripe);
   float2 grid=skin*float2(46.,19.),id2=floor(grid);
   float3 h=hash3(id2.xyx+5.);
   float2 q=fract(grid)-.5-(h.xy-.5)*.55;
   float spot=(1.-smoothstep(.13,.24,length(q*float2(1.,.8))*(.85+.6*h.z)))*step(.42,h.x)*(1.-smoothstep(.84,1.08,t));
   s.base*=1.-.90*spot;
   float gill=exp(-9000.*pow(abs(skin.x-.215-.05*(t-.8)),2.));
   s.base*=1.-.55*gill*smoothstep(1.32,1.05,t)*smoothstep(.45,.62,t);
   s.base=mix(s.base,float3(.24,.20,.15),(1.-body)*.35);
   float silver=saturate(flank*(1.-.75*spot))*mix(.55,1.,body);
   s.f0=mix(.04,.34,silver*(.7+.3*hash(floor(cell))));
   s.film=mix(215.,315.,saturate(.5*hash(floor(cell)+2.)+.5*skin.x));
   s.n=normalize(N+float3(local.x,local.y*.8,local.y)*.42*lap+(hash3(floor(cell).xyx)-.5)*.10*body*detail);
   s.base*=1.-.38*lap;s.rough=.34;
#if EB_FEATURES & 262144
   // Scale orientation is tied to skin coordinates and follows the body.
   float sideView=1.-saturate(dot(V,N));
   float glint=detail*body*(1.-spot)*flank;
   float band=sin(6.2831853*(local.x*.52+local.y*.18));
   s.film+=glint*(32.*band+42.*sideView);
   s.rough=mix(.34,.19+.08*hash(floor(cell)),glint);
   s.base=mix(s.base,float3(.62,.125,.105),.32*stripe*(1.-spot));
   s.through+=float3(.12,.035,.018)*gill;
#endif
  }else if(id<21.5){
   float ray=abs(sin(t*61.+p.x*190.));
   s.base=float3(.17,.125,.070)*(.55+.5*ray)*t;s.through=float3(.26,.19,.095)*(.45+.55*ray);s.rough=.32;
  }else if(id<22.5){
   s.base=float3(.55,.17,.018)*(.55+.6*t);s.through=float3(.38,.10,.008);s.fuzz=.3;shelter=.95;
  }else{
   float rim=schlick5(dot(N,V));float3 R=reflect(-V,N);
   s.base=0.;s.f0=.02;s.rough=.1;
   glow=mix(float3(.055,.17,.165),float3(.62,.86,.90),saturate(.15+1.9*rim))*(.45+.55*t)
    +float3(2.4,2.2,1.8)*pow(saturate(dot(R,L)),60.);
#if EB_FEATURES & 131072
   float fresnel=dielectric(saturate(dot(N,V)),1.333);
   float upper=smoothstep(-.6,.85,R.y);
   glow=mix(float3(.046,.125,.133),mix(float3(.018,.052,.063),float3(.42,.68,.72),upper),fresnel)*(.55+.45*t)
     +float3(2.2,2.05,1.6)*pow(saturate(dot(R,L)),90.);
#if EB_FEATURES & 524288
   // Suppress the opaque material lobe. Reflected light dominates outside the critical angle.
   s.f0=0.;s.rough=.9;
   float arc=pow(saturate(dot(R,normalize(float3(-.42,.87,.26)))),14.);
   glow=mix(float3(.012,.048,.05),float3(.29,.47,.48),upper*upper)*(.50+.4*t)
       +float3(.62,.78,.71)*arc+float3(2.2,2.05,1.6)*pow(saturate(dot(R,L)),90.);
#endif
#endif
   if(v.eye.y>0.)glow*=.22; // the interface hides most of a bubble seen from above
  }
 }
 // One lighting path for every material.
 float vis=shadowAt(p+G*.006,L,shadow);
 float sunlight=.62+.46*smoothstep(.25,.65,noise(p.xz*.034));
 float3 sun=float3(7.4,5.57,3.44)*sunlight*vis;
#if WEATHER == 1
 sun*=float3(.95,1.17,1.48);
#elif WEATHER == 2
 sun*=float3(1.3,.68,.33);
#elif WEATHER == 3
 sun*=.13;
#elif WEATHER == 5
 sun*=.39;
#endif
 float3 open=skyMean(air,s.n);
 float found=0.;
 float3 light=open*shelter;
 if(!cutout&&!mirrored&&gi.get_width()>1){ // moving geometry is absent from the traced scene
  // The grid is seen through a pinhole. Undo the lens shear, or blurred edges read the wrong cell.
  float2 shear=v.params.xy*(target.z/z-1.);
  float3 near=traced(gi,a.clip.xy+shear*float2(.5,-.5)*target.xy,z,target.xy,found);
  // Restore normal-map direction lost by the coarse tracing grid.
  light=mix(light,near*clamp(open/skyMean(air,G),.4,1.9),found);
 }
 float reach=saturate(dot(light,float3(.333))/max(.05,dot(open,float3(.333))));
 float3 back=skyMean(air,-s.n)*mix(shelter,reach,found);
 float3 R=reflect(-V,s.n);
 float3 around=skyMean(air,R)*mix(shelter,min(1.,reach*1.1),found);
 float3 col=surfaceDirect(s,L,V)*sun+surfaceAmbient(s,V,light,back,around)+glow;
 if(p.y<0.){
  // Light reaching the bed has already crossed water. Focus it where rays converge.
  float2 st=p.xz*4.1+float2(.31,.22)*v.fwd.w;
  float2 warp=float2(noise(st*.9+v.fwd.w*.35),noise(st.yx*.9-v.fwd.w*.31))*2.1;
  float ridge=1.-abs(2.*noise(st+warp)-1.);
  float ridge2=1.-abs(2.*noise(st*1.9-warp*.8+4.)-1.);
  float focus=pow(ridge,9.)*1.9+pow(ridge2,9.)*1.1;
  float deep=saturate(-p.y*3.5);
#if EB_FEATURES & 4194304
  float2 poolUV=(p.xz-float2(3,7))*.125f;
  float2 fade=smoothstep(.06,.18,min(poolUV,1-poolUV));
  float use=fade.x*fade.y*smoothstep(.04,.25,-p.y);
  float4 density=fluxMap.sample(linearClamp,poolUV);
  float layer=clamp(-4*p.y-1,0.f,3.f);
  int plane=min(2,int(layer));
  float focused=mix(density[plane],density[plane+1],layer-plane);
  // Change direct light only. The existing sun already carries shadow visibility.
  col+=use*surfaceDirect(s,L,V)*sun*(focused-1);
  col*=1.+(1-use)*deep*(focus-.38)*(.25+.75*vis);
#else
  col*=1.+deep*(focus-.38)*(.25+.75*vis);
#endif
  col*=transmittance(riverWater,max(0.,-p.y)/max(.35,L.y));
 }
 // Aerial perspective in the valley air.
 float veil=.00095+.0020*exp(-max(0.,p.y)*.18)*(.36+noise(p.xz*.058));
 float3 mist=mix(float3(.40,.52,.68),float3(1.24,.86,.52),pow(saturate(dot(-V,L)),7.));
 col=mix(col,mist,1.-exp(-max(0.,z-4.)*veil));
 if(v.params.z==1)col=s.base;
 if(v.params.z==2)col=s.n*.5+.5;
 if(v.params.z==3)col=vis;
 if(v.params.z==4)col=light;
 if(v.params.z==5)col=float3(s.rough,s.wet,s.ao);
#if EB_FEATURES & 16384
 return half4(half3(col),half(z));
#else
 return half4(half3(min(col,24.)),half(z));
#endif
}
#define VALLEY_INPUTS Raster a [[stage_in]],constant View& v [[buffer(1)]],\
 constant SkyField& air [[buffer(6)]],constant float4& target [[buffer(7)]],\
 depth2d<float> shadow [[texture(0)]],array<texture2d<float>,9> tex [[texture(1)]],texture2d<float> gi [[texture(11)]],texture2d<float> flowMap [[texture(12)]] OPTICAL_BIND
fragment half4 valleyShade(VALLEY_INPUTS){return valleySurface<true>(a,v,shadow,tex,air,gi,target,flowMap OPTICAL_PASS);}
fragment half4 valleyOpaque(VALLEY_INPUTS
#if EB_FEATURES & 32
 ,float3 weights [[barycentric_coord]],device const Vertex* verts [[buffer(0)]],device const float4* smoothN [[buffer(2)]],constant uint& bytes [[buffer(3)]]
#endif
){
#if EB_FEATURES & 32
 Raster tri[3];
 for(uint j=0;j<3;j++)tri[j]=attributes(a.base+j,verts,v,smoothN,bytes);
 a.world=tri[0].world*weights.x+tri[1].world*weights.y+tri[2].world*weights.z;
 a.normal=tri[0].normal*weights.x+tri[1].normal*weights.y+tri[2].normal*weights.z;
 a.id=tri[0].id*weights.x+tri[1].id*weights.y+tri[2].id*weights.z;
#endif
 return valleySurface<false>(a,v,shadow,tex,air,gi,target,flowMap OPTICAL_PASS);}
