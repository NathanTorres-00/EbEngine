// Shade scanned terrain during rasterization so texture derivatives still
// come from the original triangles. Store the remaining interpolants on tile.
struct FoliageTile {
  half4 color [[color(0)]];
  float4 positionID [[color(1)]];
  float4 normalTint [[color(2)]];
};
fragment FoliageTile classify(VALLEY_INPUTS) {
  FoliageTile t={};
#if TILE_TEST & 4
  // Control. Same attachments and passes, but nothing is deferred.
  t.color=valleySurface<false>(a,v,shadow,tex,air,gi,target,flowMap OPTICAL_PASS);
  return t;
#endif
  if (a.id<2.5f) {
    t.color=valleySurface<false,1>(a,v,shadow,tex,air,gi,target,flowMap OPTICAL_PASS);
  } else {
    t.positionID=float4(a.world,a.id);
    t.normalTint=a.normal;
#if TILE_TEST & 3
    // Take discontinuous decisions from the raster inputs. Mirrors valleySurface.
    float3 V=v.eye.xyz-a.world;
    float dist=length(V);
#endif
#if TILE_TEST & 1
    V/=dist;
    if(dot(normalize(a.normal.xyz),V)<0)t.normalTint.xyz=-a.normal.xyz;
#endif
#if TILE_TEST & 2
    // Color is unused until the foliage draw replaces it, so no tile space is added.
    if(a.id>=4.9f&&a.id<5.5f){
      float detail=1.-smoothstep(.004,.03,dist*target.w);
      t.color.rgb=half3(hash3(floor(a.world*mix(40.,120.,detail))));
    }else if(a.id>=6.95f&&a.id<7.5f)t.color.rgb=half3(hash3(floor(a.world*28.)));
#endif
  }
  return t;
}
// One lane per visible pixel. No fragment texture derivatives on this path.
// Fragment ordering and all interpolants stay at native precision.
fragment half4 foliage(float4 coord [[position]], FoliageTile t,
 constant View& v [[buffer(1)]],constant SkyField& air [[buffer(6)]],
 constant float4& target [[buffer(7)]],depth2d<float> shadow [[texture(0)]],
 array<texture2d<float>,9> tex [[texture(1)]],texture2d<float> gi [[texture(11)]],
 texture2d<float> flowMap [[texture(12)]] OPTICAL_BIND) {
  if(t.positionID.w<2.5f) return t.color;
  Raster a;
  a.clip=coord;
  a.world=t.positionID.xyz;
  a.normal=t.normalTint;
  a.id=t.positionID.w;
#if TILE_TEST & 2
  return valleySurface<false,2>(a,v,shadow,tex,air,gi,target,flowMap OPTICAL_PASS,t.color.rgb);
#else
  return valleySurface<false,2>(a,v,shadow,tex,air,gi,target,flowMap OPTICAL_PASS);
#endif
}
