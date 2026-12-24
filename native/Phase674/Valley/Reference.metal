// Independent film-camera study. Film proxy materials are deliberately identified by ID.
float3 watershed(float3 o,float3 d,float3 L,float time,thread uint &seed,
 primitive_acceleration_structure accel,device const Vertex *mesh,
 array<texture2d<float>,3> maps,texture2d<float> grid){
 float3 beta=1,sum=0;
 bool pool=o.y<current(grid,o.xz).x;
 for(int bounce=0;bounce<6;bounce++){
  Contact hit=shoot(o,d,accel,mesh);
  float surface=150.;
  if((pool?d.y:-d.y)>.001){
   surface=(current(grid,o.xz).x-o.y)/d.y;
   for(int j=0;j<4;j++){
    float2 q=o.xz+d.xz*surface;
    float height=current(grid,q).x+.004*sin(2*q.x+1.4*q.y+time*3);
    surface=mix(surface,(height-o.y)/d.y,.72f);
   }
   if(surface<.0001||surface>44)surface=150.;
  }
  float dist=min(surface,hit.d);
  if(pool){
    float3 tr=transmittance(riverWater,dist);
    sum+=beta*inscatter(riverWater,dist,float3(.24,.42,.52));
    beta*=tr;
  }else if(!bounce){
    float tr=exp(-.012*min(28.f,dist));
    sum+=beta*(1-tr)*float3(.36,.51,.65);
    beta*=tr;
  }
  if(dist>120){sum+=beta*skyLight(d,L);break;}
  o+=dist*d;
  if(surface<hit.d){
   float2 u=o.xz,dx=float2(.09,0);
   float2 slope=float2(current(grid,u-dx).x-current(grid,u+dx).x,current(grid,u-dx.yx).x-current(grid,u+dx.yx).x)/.18;
   float3 n=normalize(float3(slope.x,1,slope.y));
   if(dot(n,d)>0)n=-n;
   float eta=pool?1.333:1./1.333;
   if(rnd(seed)<dielectric(saturate(-dot(n,d)),eta))d=reflect(d,n);
   else{d=refract(d,n,eta);beta*=eta*eta;pool=!pool;}
   o+=d*.002;continue;
  }
  uint id=hit.triangle-1;
  float u=mesh[id*3].n.w,m=hit.id;
  float3 n=hit.n,base=hit.albedo;
  float3 back=0;
  if(m<2.5){
   float3 w=abs(n);
   int k=clamp(int(m+.5),0,2);
   float2 st=w.y>max(w.x,w.z)?o.xz:w.x>w.z?o.zy:o.xy;
   base=maps[k].sample(tiled,st*(k==0?.48:k==1?.95:.36),level(bounce?3.:1.)).rgb;
   if(pool)base*=.58;
  }else if(m<7.5){
   base=m<5.5?float3(.072,.14,.033):float3(.105,.153,.04);
   back=base*float3(.93,1.18,.52);
  }else if(m<9.){
   float vein=pow(abs(sin(260.*o.x+190.*o.z+1.2*noise(o.xy*130.))),8.);
   float v=smoothstep(.40,1.42,u);
   base=mix(float3(.055,.030,.215),float3(.270,.175,.520),v)*(1-.07*vein);
   back=mix(float3(.105,.05,.30),float3(.30,.20,.5),v)*(1-.35*vein);
  }else if(m<10.5){
   d=reflect(d,n);o+=d*.001;continue;
  }else if(m<14.5){
   base=float3(.58,.70,.75)*(.55+.4*noise(o.xy*16.));back=base*.3;
  }else if(m>=19.5&&m<20.5){
   base=mix(float3(.06,.081,.04),float3(.60,.57,.48),smoothstep(.46,1.12,u));
   base=mix(base,float3(.44,.10,.075),.52*exp(-88.*(u-.9)*(u-.9)));
   base*=.58+.42*step(.24,hash(floor(o.xy*130.)));
  }else if(m>=20.5&&m<21.5){base=float3(.18,.14,.11);back=base;}
  else if(m>=17.5&&m<18.5)base=.008;
  float3 sun=normalize(L+.006*hemisphere(L,seed));
  float nl=dot(n,sun);
  if(sunlit(o+.002*sun,sun,accel)){
   float3 attenuation=pool?transmittance(riverWater,max(.0,-o.y)/max(.18,sun.y)):float3(1);
   sum+=beta*(nl>0?base:back)*abs(nl)*float3(7.4,5.57,3.44)*attenuation/M_PI_F;
  }
  float pr=any(back>0)?.35:0.;
  if(rnd(seed)<pr){beta*=back/pr;n=-n;}else beta*=base/(1-pr);
  d=hemisphere(n,seed);o+=.002*n;
  if(bounce>=2){
   float probability=clamp(max(beta.x,max(beta.y,beta.z)),.05,.95);
   if(rnd(seed)>=probability)break;
   beta/=probability;
  }
 }
 return sum;
}
