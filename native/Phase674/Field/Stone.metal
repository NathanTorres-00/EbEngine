// Shared UV scan. p.w and color.w store the authored UVs, color.xyz the shading normal.
constexpr sampler repeatUV(address::repeat,filter::linear);
float value2(float2 p){
 int2 a=int2(floor(p));
 float2 f=fract(p);f=f*f*(3-2*f);
 uint x=uint(a.x)+uint(a.y)*6151u;
 return mix(mix(sample1(x,47),sample1(x+1,47),f.x),mix(sample1(x+6151,47),sample1(x+6152,47),f.x),f.y);
}
float3 dome(float3 d){
 float h=smoothstep(-.14f,.45f,d.y);
 float3 light=mix(float3(.044,.049,.042),float3(.51,.64,.81),h);
 return light*(.6+.4*smoothstep(-.15f,.3f,d.y+.17*value2(d.xz*11)));
}
float3 disk(float3 axis,float2 u,float radius){
 float3 t=normalize(cross(float3(0,1,0),axis));
 float a=2*M_PI_F*u.x;
 return normalize(axis+radius*sqrt(u.y)*(t*cos(a)+cross(axis,t)*sin(a)));
}
kernel void trace(primitive_acceleration_structure tree [[buffer(0)]],device const Vertex *mesh [[buffer(1)]],
 device Pixel *out [[buffer(2)]],constant Config &c [[buffer(3)]],uint2 xy [[thread_position_in_grid]],
 texture2d<float> alb [[texture(0)]],texture2d<float> norm [[texture(1)]]){
 uint i=xy.x+xy.y*c.width;
 Pixel r=out[i];
 intersector<triangle_data> query;
 for(uint s=c.first;s<c.last;s++){
  uint key=mixbits(i^mixbits(c.seed)^c.salt)^mixbits(s);
  float2 q=((float2(xy)+float2(sample1(key,0),sample1(key,1)))/c.width-.5f)*float2(2,-2);
  float angle=ANGLE+SHUTTER*(sample1(key,4)-.5);
  float3 eye=float3(sin(angle)*2.42,.85,-cos(angle)*2.42);
  float3 fw=normalize(float3(0,-.08,0)-eye);
  float3 rt=normalize(cross(float3(0,1,0),fw)),up=cross(fw,rt);
  float3 o=eye,d=normalize(fw+(.357f*ZOOM)*(q.x*rt+q.y*up));
  float3 L=0,direct=0,beta=1;
  float3 sun=normalize(float3(-.74,.47,.46));
  for(uint k=0;k<c.depth;k++){
   auto h=query.intersect(ray(o,d,.00005f,100.f),tree);
   float t=d.y<-.0001f?(-.56f-o.y)/d.y:100.f;
   if(t<.00005f)t=100;
   bool rock=h.type!=intersection_type::none&&h.distance<t;
   if(!rock&&t>=100){
    L+=beta*dome(d);
    break;
   }
   uint j=h.primitive_id*3;
   float3 p=o+d*(rock?h.distance:t),n=float3(0,1,0),g=n;
   float3 base=float3(.065,.073,.055)*(.65+.7*value2(p.xz*32));
   float wet=0,alpha=.45;
   if(rock){
    float2 bc=h.triangle_barycentric_coord;
    float3 w=float3(1-bc.x-bc.y,bc);
    Vertex a=mesh[j],b=mesh[j+1],e=mesh[j+2];
    float3 e1=b.p.xyz-a.p.xyz,e2=e.p.xyz-a.p.xyz;
    g=normalize(cross(e1,e2));if(dot(g,d)>0)g=-g;
    n=normalize(a.color.xyz*w.x+b.color.xyz*w.y+e.color.xyz*w.z);
    if(dot(g,n)<0)n=-n;
    float2 A=float2(a.p.w,a.color.w),B=float2(b.p.w,b.color.w),C=float2(e.p.w,e.color.w);
    float2 st=A*w.x+B*w.y+C*w.z;
    float2 u=B-A,v=C-A;
    float signUV=u.x*v.y-u.y*v.x<0?-1.f:1.f;
    float3 tangent=(e1*v.y-e2*u.y)*signUV;
    tangent-=n*dot(tangent,n);
    float3 bitangent=0;
    if(dot(tangent,tangent)>.00000000001f){
     tangent=normalize(tangent);
     bitangent=cross(n,tangent);
     if(dot(bitangent,(e2*u.x-e1*v.x)*signUV)<0)bitangent=-bitangent;
     float3 nm=norm.sample(repeatUV,float2(st.x,1-st.y)).xyz*2-1;
     n=normalize(n+.69f*(tangent*nm.x+bitangent*nm.y));
    }
    if(dot(n,-d)<.02)n=g;
    base=alb.sample(repeatUV,float2(st.x,1-st.y)).rgb;
    float pockets=.54*value2(st*13)+.28*value2(st*42)+.18*value2(st*150);
    float moisture=MOISTURE;
    wet=smoothstep(.15,.8,moisture*1.6-pockets*.86-.28*p.y);
    float2 cell=floor(st*114),uv=fract(st*114)-.5;
    float2 center=float2(value2(cell+.17),value2(cell+6.4))-.5;
    float2 local=(uv-.42*center)*float2(1,.76);
    float bead=wet*step(.71f,value2(cell*.74))*(1-smoothstep(.065,.15,length(local)));
    n=normalize(n+bead*(tangent*local.x+bitangent*local.y)*3.2);
    base*=mix(1.f,.42f,wet);
    alpha=mix(.38f+.15f*pockets,.046f+.052f*pockets,wet);
    if(k==0&&s==0)r.primary=float4(h.distance,wet,alpha,h.primitive_id+1);
   }
   uint dim=8+8*k;
   float3 l=disk(sun,float2(sample1(key,dim),sample1(key,dim+1)),.072f);
   float nv=max(.001f,dot(n,-d)),nl=max(.0f,dot(n,l));
   float f0=mix(.04f,.0204f,wet);
   float3 origin=p+g*.00012;
   if(nl>0&&dot(g,l)>0&&query.intersect(ray(origin,l,.00004f,100.f),tree).type==intersection_type::none){
    float3 H=normalize(l-d);
    float nh=saturate(dot(n,H));
    float den=nh*nh*(alpha*alpha-1)+1;
    float D=alpha*alpha/(M_PI_F*den*den);
    float F=f0+(1-f0)*pow(1-saturate(dot(H,l)),5.f);
    float spec=F*D*ggxG1(nv,alpha)*ggxG1(nl,alpha)/(4*nv);
    float3 add=beta*float3(5.8,4.93,3.69)*((1-F)*base*(nl/M_PI_F)+spec);
    L+=add;if(k==0)direct=add;
   }
   float fres=f0+(1-f0)*pow(1-saturate(nv),5.f);
   float chance=clamp(fres+.15f*wet,.08f,.85f);
   if(sample1(key,dim+4)<chance){
    float3 x=normalize(cross(abs(n.y)<.99?float3(0,1,0):float3(1,0,0),n)),y=cross(n,x);
    float3 v=float3(-dot(x,d),-dot(y,d),nv);
    float3 H=ggxVisible(v,alpha,sample1(key,dim+2),sample1(key,dim+3));
    float3 wi=reflect(-v,H);
    if(wi.z<=0)break;
    beta*=(f0+(1-f0)*pow(1-saturate(dot(v,H)),5.f))*ggxG1(wi.z,alpha)/chance;
    d=normalize(x*wi.x+y*wi.y+n*wi.z);
   }else{
    d=cosineRay(n,sample1(key,dim+2),sample1(key,dim+3));
    beta*=base*(1-fres)/(1-chance);
   }
   if(dot(g,d)<=0)break;
   o=origin;
  }
  float3 diff=L-r.mean.xyz;
  r.mean.xyz+=diff/float(s+1);r.m2.xyz+=diff*(L-r.mean.xyz);
  r.direct.xyz+=(direct-r.direct.xyz)/float(s+1);
  r.mean.w=s+1;r.m2.w+=any(!isfinite(L))||any(L<0)?1:0;
 }
 out[i]=r;
}
