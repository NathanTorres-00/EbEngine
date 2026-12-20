// Dielectric Cook-Torrance with GGX, correlated Smith masking, Schlick Fresnel.
fn dielectric(albedo:vec3f,n:vec3f,V:vec3f,rough:f32,key:f32,ambient:vec3f)->vec3f{
 let L=normalize(vec3f(-.86,1.,-2.1));
 let H=normalize(L+V);
 let nv=max(.02,dot(n,V));let nl=max(0.,dot(n,L));
 let nh=max(0.,dot(n,H));let vh=clamp(dot(V,H),0.,1.);
 let a2=pow(clamp(rough,.17,1.),4.);
 let d=nh*nh*(a2-1.)+1.;
 let D=a2/(3.14159*d*d);
 let G=.5/max(.0001,nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2));
 let F=.04+.96*pow(1.-vh,5.);
 let direct=((1.-F)*albedo+vec3f(min(3.,3.14159*D*G*F)))*nl;
 let skyReflection=(.04+.56*pow(1.-nv,5.))*(1.-clamp(rough,.17,1.))*max(n.y,0.);
 return direct*vec3f(2.52,2.13,1.56)*key+(albedo+skyReflection)*ambient;
}
