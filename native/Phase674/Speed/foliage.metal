// Shade scanned terrain during rasterization so texture derivatives still
// come from the original triangles. Store the remaining interpolants on tile.
struct FoliageTile {
  half4 color [[color(0)]];
  float4 positionID [[color(1)]];
  float4 normalTint [[color(2)]];
};
fragment FoliageTile classify(VALLEY_INPUTS) {
  FoliageTile t={};
  if (a.id<2.5f) {
    t.color=valleySurface<false,1>(a,v,shadow,tex,air,gi,target,flowMap OPTICAL_PASS);
  } else {
    t.positionID=float4(a.world,a.id);
    t.normalTint=a.normal;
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
  return valleySurface<false,2>(a,v,shadow,tex,air,gi,target,flowMap OPTICAL_PASS);
}
