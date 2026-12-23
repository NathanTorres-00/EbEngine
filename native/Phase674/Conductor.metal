// Isotropic visible-normal GGX, single scattering. No next-event estimate at
// this vertex, so emitter hits get the full BSDF-sampled weight.
float ggxG1(float z,float alpha){
 return 2*z/(z+sqrt(alpha*alpha+(1-alpha*alpha)*z*z));
}
float3 ggxVisible(float3 v,float alpha,float u,float t){
 float3 vh=normalize(float3(alpha*v.xy,v.z));
 float3 b1=vh.z<.999999f?normalize(float3(-vh.y,vh.x,0)):float3(1,0,0);
 float3 b2=cross(vh,b1);
 float r=sqrt(u),phi=2*M_PI_F*t;
 float x=r*cos(phi),y=mix(sqrt(max(0.f,1-x*x)),r*sin(phi),.5f*(1+vh.z));
 float3 h=x*b1+y*b2+sqrt(max(0.f,1-x*x-y*y))*vh;
 return normalize(float3(alpha*h.xy,max(0.f,h.z)));
}
bool conductor(float3 n,thread float3 &d,thread float3 &throughput,float u,float v){
 float3 x=normalize(cross(abs(n.y)<.99?float3(0,1,0):float3(1,0,0),n));
 float3 y=cross(n,x);
 float3 wo=float3(-dot(d,x),-dot(d,y),-dot(d,n));
 if(wo.z<=0)return false;
 const float alpha=.18f;
 float3 h=ggxVisible(wo,alpha,u,v);
 float3 wi=reflect(-wo,h);
 if(wi.z<=0)return false;
 float3 F0=float3(.95,.64,.44);
 float3 fresnel=F0+(1-F0)*pow(1-saturate(dot(wo,h)),5.f);
 // f cos(theta_i) / p(wi) = F G1(wi) under separable Smith masking.
 throughput*=fresnel*ggxG1(wi.z,alpha);
 d=normalize(wi.x*x+wi.y*y+wi.z*n);
 return true;
}
