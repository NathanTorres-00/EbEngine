// EB Engine CloudResearch, realism candidate: LUT-based physical sky and aerial
// perspective after Hillaire, EGSR 2020. Mirrors src/atmosphere_model.h
// function by function (validated on the CPU in Evidence/realism-atmosphere-001).
// Standalone: not wired into the production shaders. Compile check:
//   xcrun -sdk macosx metal -std=macos-metal2.4 -c atmosphere.metal -o atmosphere.air
// Integration sketch (see README.md): dispatch the four kernels once per frame
// (transmittance and multi-scattering only when the sun or atmosphere change),
// replace River.metal sky()'s clear-air term with atmoSky() and the fog()/veil
// mixes with atmoAerial(), keeping the engine's cloud layer on top.
#include <metal_stdlib>
using namespace metal;

struct AtmoParams {
  float4 rayleigh;    // xyz scattering per metre, w scale height
  float4 mie;         // x scattering, y absorption, z scale height, w Cornette-Shanks g
  float4 ozone;       // xyz absorption per metre, w centre altitude
  float4 planet;      // x ground radius, y top radius, z ozone half width, w scene-to-world distance scale
  float4 ground;      // xyz albedo, w camera altitude above the ground in metres
  float4 sun;         // xyz direction towards the sun (world, y up), w illuminance scale
  float4 aerial;      // x far distance of the froxel volume (world metres), yzw unused
};

constant float kPi = 3.14159265f;

struct AtmoMedium { float3 scatterR; float scatterM; float3 extinction; };
inline AtmoMedium atmoMedium(constant AtmoParams& P, float h) {
  h = max(h, 0.f);
  float dr = exp(-h / P.rayleigh.w), dm = exp(-h / P.mie.z);
  float doz = max(0.f, 1.f - abs(h - P.ozone.w) / P.planet.z);
  AtmoMedium m;
  m.scatterR = P.rayleigh.xyz * dr;
  m.scatterM = P.mie.x * dm;
  m.extinction = m.scatterR + (P.mie.x + P.mie.y) * dm + P.ozone.xyz * doz;
  return m;
}
inline float rayleighPhase(float c) { return 3.f / (16.f * kPi) * (1.f + c * c); }
inline float miePhase(float c, float g) {
  float k = 3.f / (8.f * kPi) * (1.f - g * g) / (2.f + g * g);
  return k * (1.f + c * c) / pow(1.f + g * g - 2.f * g * c, 1.5f);
}
inline float distToTop(constant AtmoParams& P, float r, float mu) {
  float d = r * r * (mu * mu - 1.f) + P.planet.y * P.planet.y;
  return max(0.f, -r * mu + sqrt(max(0.f, d)));
}
inline bool hitsGround(constant AtmoParams& P, float r, float mu, thread float& t) {
  float d = r * r * (mu * mu - 1.f) + P.planet.x * P.planet.x;
  if (mu >= 0.f || d < 0.f) return false;
  t = max(0.f, -r * mu - sqrt(d));
  return true;
}
inline float2 transmittanceUV(constant AtmoParams& P, float r, float mu) {
  float Rg = P.planet.x, Rt = P.planet.y;
  float H = sqrt(Rt * Rt - Rg * Rg), rho = sqrt(max(0.f, r * r - Rg * Rg));
  float d = distToTop(P, r, mu), dmin = Rt - r, dmax = rho + H;
  return float2((d - dmin) / max(dmax - dmin, 1e-3f), rho / H);
}
inline float2 transmittanceRMu(constant AtmoParams& P, float2 uv) {
  float Rg = P.planet.x, Rt = P.planet.y;
  float H = sqrt(Rt * Rt - Rg * Rg), rho = H * uv.y;
  float r = sqrt(rho * rho + Rg * Rg);
  float dmin = Rt - r, dmax = rho + H, d = dmin + uv.x * (dmax - dmin);
  float mu = d == 0.f ? 1.f : clamp((H * H - rho * rho - d * d) / (2.f * r * d), -1.f, 1.f);
  return float2(r, mu);
}
constexpr sampler atmoLinear(address::clamp_to_edge, filter::linear);

inline float3 sunTransmittance(constant AtmoParams& P, texture2d<float> T, float r, float muS) {
  float sinH = P.planet.x / r, cosH = -sqrt(max(0.f, 1.f - sinH * sinH));
  float vis = saturate((muS - cosH) / 0.00935f + .5f);
  return T.sample(atmoLinear, transmittanceUV(P, r, muS)).rgb * vis;
}

// 256 x 64, 40 steps.
kernel void atmoTransmittance(texture2d<float, access::write> out [[texture(0)]], constant AtmoParams& P [[buffer(0)]],
                              uint2 id [[thread_position_in_grid]]) {
  if (id.x >= out.get_width() || id.y >= out.get_height()) return;
  float2 rm = transmittanceRMu(P, (float2(id) + .5f) / float2(out.get_width(), out.get_height()));
  float len = distToTop(P, rm.x, rm.y), dt = len / 40.f;
  float3 tau = 0.f;
  for (int i = 0; i < 40; i++) {
    float t = (i + .5f) * dt, ri = sqrt(rm.x * rm.x + t * t + 2.f * rm.x * rm.y * t);
    tau += atmoMedium(P, ri - P.planet.x).extinction * dt;
  }
  out.write(float4(exp(-tau), 1.f), id);
}

// 32 x 32, 64 directions x 20 steps: Psi_ms = L_2nd / (1 - f_ms).
kernel void atmoMultiScatter(texture2d<float, access::write> out [[texture(0)]], texture2d<float> T [[texture(1)]],
                             constant AtmoParams& P [[buffer(0)]], uint2 id [[thread_position_in_grid]]) {
  if (id.x >= out.get_width() || id.y >= out.get_height()) return;
  float2 uv = (float2(id) + .5f) / float2(out.get_width(), out.get_height());
  float muS = uv.x * 2.f - 1.f, r = P.planet.x + uv.y * (P.planet.y - P.planet.x);
  float3 sunDir = float3(sqrt(max(0.f, 1.f - muS * muS)), muS, 0.f);
  float3 L2 = 0.f, fms = 0.f;
  const int dirs = 64, steps = 20;
  for (int i = 0; i < dirs; i++) {
    float z = 1.f - 2.f * (i + .5f) / dirs, a = i * 2.39996323f, s = sqrt(1.f - z * z);
    float3 w = float3(s * cos(a), z, s * sin(a));
    float mu = w.y, tg = 0.f;
    bool ground = hitsGround(P, r, mu, tg);
    float tmax = ground ? tg : distToTop(P, r, mu), dt = tmax / steps;
    float3 Tc = 1.f, lum = 0.f, lf = 0.f;
    for (int k = 0; k < steps; k++) {
      float t = (k + .5f) * dt, ri = sqrt(r * r + t * t + 2.f * r * mu * t);
      float3 pos = float3(0.f, r, 0.f) + w * t;
      float muSi = dot(pos, sunDir) / ri;
      AtmoMedium m = atmoMedium(P, ri - P.planet.x);
      float3 scat = m.scatterR + m.scatterM;
      float3 stepT = exp(-m.extinction * dt);
      float3 integ = (1.f - stepT) / max(m.extinction, float3(1e-20f));
      lum += Tc * scat * sunTransmittance(P, T, ri, muSi) * (1.f / (4.f * kPi)) * integ;
      lf += Tc * scat * integ;
      Tc *= stepT;
    }
    if (ground) {
      float3 gp = float3(0.f, r, 0.f) + w * tg;
      float muG = dot(normalize(gp), sunDir);
      lum += Tc * sunTransmittance(P, T, P.planet.x, muG) * P.ground.xyz * (max(muG, 0.f) / kPi);
    }
    L2 += lum / dirs;  // (4 pi / dirs) * (1 / 4 pi)
    fms += lf / dirs;
  }
  out.write(float4(L2 / (1.f - fms), 1.f), id);
}
inline float3 multiScattering(constant AtmoParams& P, texture2d<float> M, float r, float muS) {
  return M.sample(atmoLinear, float2(muS * .5f + .5f, (r - P.planet.x) / (P.planet.y - P.planet.x))).rgb;
}

struct AtmoIntegral { float3 L, T; };
inline AtmoIntegral atmoIntegrate(constant AtmoParams& P, texture2d<float> T, texture2d<float> M, float r, float3 w,
                                  float3 sunDir, float tmaxIn, int steps, bool addGround, int maxSteps = 0) {
  float mu = w.y, tg = 0.f;
  bool ground = hitsGround(P, r, mu, tg);
  float tend = ground ? tg : distToTop(P, r, mu);
  bool truncated = tmaxIn < tend;
  tend = min(tend, tmaxIn);
  if (maxSteps > steps) steps = min(maxSteps, int(ceil(steps * max(1.f, tend / 100e3f))));
  float c = dot(w, sunDir), pr = rayleighPhase(c), pm = miePhase(c, P.mie.w);
  float3 Tc = 1.f, L = 0.f;
  float tPrev = 0.f;
  for (int k = 0; k < steps; k++) {
    float f = (k + 1.f) / steps, t1 = tend * f * f, t = .5f * (tPrev + t1), dt = t1 - tPrev;
    tPrev = t1;
    float ri = sqrt(r * r + t * t + 2.f * r * mu * t);
    float3 pos = float3(0.f, r, 0.f) + w * t;
    float muSi = dot(pos, sunDir) / ri;
    AtmoMedium m = atmoMedium(P, ri - P.planet.x);
    float3 S = sunTransmittance(P, T, ri, muSi) * (m.scatterR * pr + m.scatterM * pm)
             + multiScattering(P, M, ri, muSi) * (m.scatterR + m.scatterM);
    float3 stepT = exp(-m.extinction * dt);
    L += Tc * S * (1.f - stepT) / max(m.extinction, float3(1e-20f));
    Tc *= stepT;
  }
  if (ground && !truncated && addGround) {
    float3 gp = float3(0.f, r, 0.f) + w * tg;
    float muG = dot(normalize(gp), sunDir);
    L += Tc * sunTransmittance(P, T, P.planet.x, muG) * P.ground.xyz * (max(muG, 0.f) / kPi);
  }
  AtmoIntegral o;
  o.L = L * P.sun.w;
  o.T = Tc;
  return o;
}
inline float horizonDip(constant AtmoParams& P, float r) {
  return acos(clamp(P.planet.x / r, 0.f, 1.f));  // geometric horizon below the local horizontal
}
// Sun in the x-y plane at azimuth 0 (the LUT is built in the sun's frame).
inline float3 dirFrom(float elev, float azim) { return float3(cos(elev) * cos(azim), sin(elev), cos(elev) * sin(azim)); }

// 192 x 108 sky-view LUT at the camera altitude, 30 steps.
kernel void atmoSkyView(texture2d<float, access::write> out [[texture(0)]], texture2d<float> T [[texture(1)]],
                        texture2d<float> M [[texture(2)]], constant AtmoParams& P [[buffer(0)]],
                        uint2 id [[thread_position_in_grid]]) {
  if (id.x >= out.get_width() || id.y >= out.get_height()) return;
  float2 uv = (float2(id) + .5f) / float2(out.get_width(), out.get_height());
  float r = P.planet.x + max(P.ground.w, 1.f), dip = horizonDip(P, r), elev;
  if (uv.y < .5f) { float s = 1.f - 2.f * uv.y; elev = s * s * (kPi / 2.f + dip) - dip; }
  else { float s = 2.f * uv.y - 1.f; elev = -s * s * (kPi / 2.f - dip) - dip; }
  float sunElev = asin(clamp(P.sun.y, -1.f, 1.f));
  float3 sunDir = float3(cos(sunElev), sin(sunElev), 0.f);
  AtmoIntegral I = atmoIntegrate(P, T, M, r, dirFrom(elev, uv.x * kPi), sunDir, 1e9f, 30, true, 120);
  out.write(float4(I.L, 1.f), id);
}
// Sky radiance for a world direction d (y up), from the sky-view LUT.
inline float3 atmoSky(constant AtmoParams& P, texture2d<float> S, float3 d) {
  float r = P.planet.x + max(P.ground.w, 1.f), dip = horizonDip(P, r);
  float elev = asin(clamp(d.y, -1.f, 1.f)), e = elev + dip;
  float v = e >= 0.f ? .5f * (1.f - sqrt(e / (kPi / 2.f + dip))) : .5f + .5f * sqrt(min(-e / (kPi / 2.f - dip), 1.f));
  float2 hs = normalize(P.sun.xz + float2(1e-6f, 0.f)), hd = normalize(d.xz + float2(1e-6f, 0.f));
  float azim = acos(clamp(dot(hs, hd), -1.f, 1.f));
  float half = .5f / S.get_height();  // never blend across the horizon
  v = e >= 0.f ? min(v, .5f - half) : max(v, .5f + half);
  return S.sample(atmoLinear, float2(azim / kPi, v)).rgb;
}

// Aerial perspective froxels for the current camera (32 x 32 x 32): rgb in-scattered
// radiance, a mean transmittance, slices quadratic in distance up to P.aerial.x
// world metres. The camera basis comes from the engine's View.
struct AtmoCamera { float4 fwd, right, up; };
kernel void atmoAerial(texture3d<float, access::write> out [[texture(0)]], texture2d<float> T [[texture(1)]],
                       texture2d<float> M [[texture(2)]], constant AtmoParams& P [[buffer(0)]],
                       constant AtmoCamera& cam [[buffer(1)]], uint3 id [[thread_position_in_grid]]) {
  if (id.x >= out.get_width() || id.y >= out.get_height() || id.z >= out.get_depth()) return;
  float2 q = (float2(id.xy) + .5f) / float2(out.get_width(), out.get_height()) * 2.f - 1.f;
  float3 ray = cam.fwd.xyz + cam.right.xyz * (q.x / cam.right.w) + cam.up.xyz * (-q.y / cam.up.w);
  float3 w = normalize(ray);
  float slice = (id.z + 1.f) / out.get_depth(), dist = P.aerial.x * slice * slice;
  float r = P.planet.x + max(P.ground.w, 1.f);
  // Rotate into the frame where the sun has azimuth 0.
  float2 hs = normalize(P.sun.xz + float2(1e-6f, 0.f));
  float3 wl = float3(w.x * hs.x + w.z * hs.y, w.y, -w.x * hs.y + w.z * hs.x);
  float sunElev = asin(clamp(P.sun.y, -1.f, 1.f));
  AtmoIntegral I = atmoIntegrate(P, T, M, r, wl, float3(cos(sunElev), sin(sunElev), 0.f), dist, 12, false);
  out.write(float4(I.L, dot(I.T, float3(1.f / 3.f))), id);
}
// Applies aerial perspective to a surface colour at scene view depth z (scene metres).
inline float3 atmoAerialApply(constant AtmoParams& P, texture3d<float> A, float2 uv, float z, float3 col) {
  float world = z * P.planet.w;
  float w = sqrt(saturate(world / P.aerial.x));
  float4 a = A.sample(atmoLinear, float3(uv, w));
  return col * a.a + a.rgb;
}
