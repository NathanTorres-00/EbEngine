// Shared surface and volume definitions. Radiance is linear Rec.709.
// Every opaque, thin and wetted surface goes through these functions, including the
// controlled studies in Lab/Materials.swift. Lobes are reciprocal and energy bounded.
struct Surface {
 float3 base = .18;       // diffuse albedo
 float3 n = float3(0,1,0);
 float rough = .7;        // perceptual roughness, alpha = rough^2
 float3 f0 = .04;         // specular reflectance at normal incidence
 float metal = 0.;        // removes the diffuse lobe
 float wet = 0.;          // water film coverage, index 1.333
 float wetRough = .12;
 float fuzz = 0.;         // moss, petal and leaf micro hairs
 float3 through = 0.;     // diffuse transmission albedo of a thin sheet
 float film = 0.;         // thin film optical thickness in nm
 float ao = 1.;
};
struct Medium {float3 absorb, scatter;}; // per metre
// Clear alpine water with a small load of glacial silt.
constant Medium riverWater={float3(.21,.062,.066),float3(.009,.018,.019)};
inline float3 transmittance(Medium m,float d){return exp(-(m.absorb+m.scatter)*d);}
// Single scattering albedo times incident light, integrated along an open path.
inline float3 inscatter(Medium m,float d,float3 light){
 float3 ext=m.absorb+m.scatter;
 return m.scatter/ext*light*(1.-exp(-ext*d));
}
inline float schlick5(float c){float x=saturate(1.-c),y=x*x;return y*y*x;}
// Split-sum environment fit (Karis 2014). x scales f0, y is the bias.
inline float2 envFit(float rough,float ndv){
 float4 r=rough*float4(-1,-.0275,-.572,.022)+float4(1,.0425,1.04,-.04);
 float a=min(r.x*r.x,exp2(-9.28*ndv))*r.x+r.y;
 return saturate(float2(-1.04,1.04)*a+r.zw);
}
inline float ggx(float a,float ndh,float ndl,float ndv){
 float a2=a*a,d=ndh*ndh*(a2-1.)+1.;
 // Height-correlated Smith visibility.
 float vis=.5/max(1e-5,ndl*sqrt(ndv*ndv*(1.-a2)+a2)+ndv*sqrt(ndl*ndl*(1.-a2)+a2));
 return a2/(M_PI_F*d*d+1e-9)*vis;
}
// Two-beam interference inside a guanine platelet. Phase varies per channel.
inline float3 filmTint(float nm,float c){
 float path=12.566*nm*sqrt(1.-(1.-c*c)/3.35);
 return 1.+.7*cos(path/float3(640.,545.,455.));
}
inline float3 specColor(thread const Surface& s,float c){
 return s.film>0.?saturate(s.f0*filmTint(s.film,c)):s.f0;
}
// A water film raises internal reflection, so more light is absorbed (Lekner and Dorf).
inline float3 soak(float3 albedo,float wet){
 return mix(albedo,albedo*.52/(1.-.48*albedo),wet);
}
// Diffuse coupling 1-E(mu). The environment fit underestimates specular energy at grazing
// angles, so the last term holds the sum of both lobes to one. It is applied to both directions.
inline float couple(float rough,float mu,float f0){
 float2 e=envFit(rough,mu);float g=saturate(1.-mu);g*=g;
 return (1.-(f0*e.x+e.y))*(1.-.155*g*g);
}
// Light can be scattered back or passed through, never more than arrives.
inline float share(float3 back,float3 through){
 float3 t=back+through;
 return 1./max(1.,max(t.x,max(t.y,t.z)));
}
inline float coupleMean(float rough,float f0){
 return 1.-(f0*.91+.017-.050*rough);
}
// Returns f(l,v)*cos(l) for unit irradiance on a plane facing the light.
inline float3 surfaceDirect(thread const Surface& s,float3 l,float3 v){
 float raw=dot(s.n,l),ndl=saturate(raw),ndv=max(.02,abs(dot(s.n,v)));
 float grey=dot(s.f0,float3(.333));
 float seen=couple(s.rough,ndv,grey)/coupleMean(s.rough,grey)*(s.film>0.?.885:1.);
 float3 body=soak(s.base,s.wet)*(1.-s.metal);
 seen*=share(body,s.through);
 float3 out=0.;
 if(ndl<=0.)return raw<0.&&s.through.y>0.?s.through*(-raw*seen*couple(s.rough,-raw,grey)/M_PI_F):out;
 float3 h=normalize(l+v);
 float ndh=saturate(dot(s.n,h)),vdh=saturate(dot(v,h));
 float3 f0=specColor(s,vdh);
 float3 F=f0+(1.-f0)*schlick5(vdh);
 float3 spec=F*ggx(s.rough*s.rough,ndh,ndl,ndv);
 float3 kd=body/M_PI_F;
 kd*=couple(s.rough,ndl,grey)*seen;
 float3 f=kd+spec;
 if(s.fuzz>0.){
  // Inverted Gaussian lobe with the soft visibility of Neubelt and Pettineo.
  float sinh2=max(0.,1.-ndh*ndh);
  float hair=.30*pow(sinh2,1.25)/(4.*(ndl+ndv-ndl*ndv));
  f=f*(1.-.25*s.fuzz)+s.fuzz*hair*mix(float3(.6),s.base,.7);
 }
 if(s.wet>0.){
  float fc=.02+.98*schlick5(vdh);
  float under=(1.-(.02+.98*schlick5(ndl)))*(1.-(.02+.98*schlick5(ndv)));
  f=f*mix(1.,under,s.wet)+s.wet*fc*ggx(max(.0016,s.wetRough*s.wetRough),ndh,ndl,ndv);
 }
 return f*ndl;
}
// Response to surrounding light. E is mean incident radiance around n, back is
// the same quantity behind a thin sheet, mirror is radiance along the reflection.
inline float3 surfaceAmbient(thread const Surface& s,float3 v,float3 E,float3 back,float3 mirror){
 float ndv=max(.02,abs(dot(s.n,v)));
 float grey=dot(s.f0,float3(.333));
 float2 e=envFit(s.rough,ndv);
 float3 f0=specColor(s,ndv);
 float3 spec=f0*e.x+e.y;
 float3 body=soak(s.base,s.wet)*(1.-s.metal);
 float part=couple(s.rough,ndv,grey)*share(body,s.through);
 // Rough reflection sees the same occluders as diffuse light.
 float so=saturate(pow(ndv+s.ao,exp2(-16.*s.rough-1.))-1.+s.ao);
 float3 col=(body*E+s.through*back)*part*s.ao+spec*mirror*so;
 if(s.fuzz>0.)col=mix(col,E*s.ao,s.fuzz*.16*schlick5(ndv));
 if(s.wet>0.){
  float fc=.02+.98*schlick5(ndv);
  fc*=1.-.5*s.wetRough;
  col=mix(col,col*(1.-fc)+fc*mirror*so,s.wet);
 }
 return col;
}
