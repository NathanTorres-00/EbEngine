// Ordered, closed dielectrics. Transmission commits a boundary only after refraction.
// A camera inside media starts with the outermost layer first.
struct MediumStack {
  uint depth;
  uint ids[4];
  float4 layers[4]; // RGB extinction in inverse metres, refractive index
  // Retain incident information for exactly parallel slabs. Recovering a
  // near-zero cosine from 1-sin² after two float refractions can produce false TIR.
  float3 incident[4],transmitted[4],face[4];
  float entryF[4];
  bool push(uint id,float4 layer) {
    if (depth>=4 || layer.w<=0 || any(layer.xyz<0)) return false;
    face[depth]=0;
    ids[depth]=id;
    layers[depth++]=layer;
    return true;
  }
  float3 transmittance(float metres) const {
    return exp(-metres*layers[depth-1].xyz);
  }
  // -1 malformed, 0 reflection, 1 transmission. normal faces the incident ray.
  int scatter(uint id,float4 layer,bool enter,float3 normal,float choice,
              thread float3& ray,thread float& weight,thread float& F) {
    if (!depth || (enter && (depth==4 || layer.w<=0 || any(layer.xyz<0))) ||
        (!enter && (depth<=1 || ids[depth-1]!=id)) || dot(normal,ray)>0) return -1;
    float eta=layers[depth-1].w/(enter ? layer.w : layers[depth-2].w);
    bool reciprocal=!enter && all(face[depth-1]==normal) && all(transmitted[depth-1]==ray);
    float ci=saturate(-dot(normal,ray));
    F=eta==1 ? 0 : dielectric(ci,eta);
    if (reciprocal) F=entryF[depth-1];
    if (F>=1 || choice<F) { ray=reflect(ray,normal); return 0; }
    float3 next=eta==1 ? ray : refract(ray,normal,eta);
    if (reciprocal) next=incident[depth-1];
    if (dot(next,next)<.5f) return -1;
    if (!reciprocal) next=normalize(next);
    if (enter) {
      if(!push(id,layer))return -1;
      face[depth-1]=normal;
      entryF[depth-1]=F;
      incident[depth-1]=ray;
      transmitted[depth-1]=next;
    }
    else depth--;
    weight*=eta*eta;
    ray=next;
    return 1;
  }
};
