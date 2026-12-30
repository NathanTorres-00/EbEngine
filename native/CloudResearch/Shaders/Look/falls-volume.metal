// EB Engine CloudResearch, realism candidate (round two): volume pass for the
// aerated falls and spray. Mirrors Simulation/waterfall/src/falls_volume.cpp
// (engine form: EB_VOL_SOURCE=grid, diffusion model), validated on the CPU in
// Evidence/realism-falls-volume-001. Standalone and NOT compiled here
// (requires-apple-silicon). Compile check:
//   xcrun -sdk macosx metal -std=macos-metal2.4 -c falls-volume.metal -o falls-volume.air
//
// Per frame (the sheet moves):
//   1. fallsDensity     fine grid (4 cm): density (scattering / SIGMA0) from the
//                       flow, written by the host or a kernel that ports
//                       sheet_model.h (not included: it needs the Cascade/Life
//                       flow on the GPU; see the README for the integration plan);
//   2. fallsDirTau      coarse grid (8 cm): optical depth to the volume boundary
//                       along 26 directions (cube faces, edges, corners);
//   3. fallsSunTau      fine grid: optical depth towards the sun;
//   4. fallsSource      fine grid: RGB in-scatter source for the direction to the
//                       eye, packed with the density into one RGBA16F texture;
//   5. fallsMarch       inline, in the resolve: fixed-step march (h/2) that
//                       returns in-scattered radiance and transmittance.
// Host tables (once per sky change): mean radiance of the surroundings over the
// 26 solid-angle cells (dirL), their solid angles (dirOmega) and up to 16
// sample directions per cell for the phase integral (dirSub, dirSubCount).
#include <metal_stdlib>
using namespace metal;

constant float kPiV = 3.14159265f;

struct FallsVolume {
  float4 lo;        // xyz box min (world m), w fine voxel size h
  float4 hi;        // xyz box max, w SIGMA0 (scattering per unit density, 400)
  uint4 fineN;      // xyz fine grid size
  uint4 coarseN;    // xyz coarse grid size (spacing 2h)
  float4 sigmaA;    // xyz absorption per unit density, w transport asymmetry g (.85)
  float4 sun;       // xyz direction towards the sun, w unused
  float4 sunE;      // xyz sun irradiance (kSun), w unused
  float4 eye;       // xyz camera position
  float4 cliff;     // x cliff z, y cliff top: analytic sun occluder of the fixture
};

inline float hgPhaseV(float c, float g) {
  float d = 1.f + g * g - 2.f * g * c;
  return (1.f - g * g) / (4.f * kPiV * d * sqrt(d));
}
inline bool inBox(constant FallsVolume& V, float3 p) {
  return all(p >= V.lo.xyz) && all(p <= V.hi.xyz);
}
inline float sunVisibleV(constant FallsVolume& V, float3 p) {
  float3 L = V.sun.xyz;
  if (L.z <= 0.f || p.z >= V.cliff.x) return 1.f;
  float y = p.y + (V.cliff.x - p.z) / L.z * L.y;
  return (y > 0.f && y < V.cliff.y) ? 0.f : 1.f;
}
// Texture coordinates of a world point on a grid with node spacing s (nodes at lo + i s).
inline float3 gridUVW(constant FallsVolume& V, float3 p, float s, uint3 n) {
  return ((p - V.lo.xyz) / s + .5f) / float3(n);
}

constant float3 kDirs[26] = {
  float3(-1,-1,-1),float3(-1,-1,0),float3(-1,-1,1),float3(-1,0,-1),float3(-1,0,0),float3(-1,0,1),
  float3(-1,1,-1),float3(-1,1,0),float3(-1,1,1),float3(0,-1,-1),float3(0,-1,0),float3(0,-1,1),
  float3(0,0,-1),float3(0,0,1),float3(0,1,-1),float3(0,1,0),float3(0,1,1),float3(1,-1,-1),
  float3(1,-1,0),float3(1,-1,1),float3(1,0,-1),float3(1,0,0),float3(1,0,1),float3(1,1,-1),
  float3(1,1,0),float3(1,1,1)};

// 2. One thread per coarse cell; tau written to a buffer [cell * 26 + q].
kernel void fallsDirTau(texture3d<float> density [[texture(0)]], device float* tau [[buffer(0)]],
                        constant FallsVolume& V [[buffer(1)]], uint3 id [[thread_position_in_grid]]) {
  if (any(id >= V.coarseN.xyz)) return;
  constexpr sampler lin(filter::linear, address::clamp_to_zero);
  float h = V.lo.w, sigT = V.hi.w + (V.sigmaA.x + V.sigmaA.y + V.sigmaA.z) / 3.f;
  float3 p = V.lo.xyz + float3(id) * (2.f * h);
  uint cell = (id.z * V.coarseN.y + id.y) * V.coarseN.x + id.x;
  for (int q = 0; q < 26; q++) {
    float3 d = normalize(kDirs[q]);
    float acc = 0.f;
    for (float t = .5f * h; t < 8.f; t += h) {
      float3 r = p + d * t;
      if (!inBox(V, r)) break;
      acc += density.sample(lin, gridUVW(V, r, h, V.fineN.xyz)).x * sigT * h;
    }
    tau[cell * 26 + q] = acc;
  }
}

// 3. One thread per fine cell.
kernel void fallsSunTau(texture3d<float> density [[texture(0)]], texture3d<float, access::write> sunTau [[texture(1)]],
                        constant FallsVolume& V [[buffer(1)]], uint3 id [[thread_position_in_grid]]) {
  if (any(id >= V.fineN.xyz)) return;
  constexpr sampler lin(filter::linear, address::clamp_to_zero);
  float h = V.lo.w, sigT = V.hi.w + (V.sigmaA.x + V.sigmaA.y + V.sigmaA.z) / 3.f;
  float3 p = V.lo.xyz + float3(id) * h;
  float acc = 0.f;
  for (float t = .5f * h; t < 8.f; t += h) {
    float3 r = p + V.sun.xyz * t;
    if (!inBox(V, r)) break;
    acc += density.sample(lin, gridUVW(V, r, h, V.fineN.xyz)).x * sigT * h;
  }
  sunTau.write(float4(acc), id);
}

// Trilinear read of the coarse tau buffer at world point p for direction q.
inline float coarseTau(device const float* tau, constant FallsVolume& V, float3 p, int q) {
  float3 f = clamp((p - V.lo.xyz) / (2.f * V.lo.w), float3(0), float3(V.coarseN.xyz) - 1.001f);
  uint3 i = uint3(f);
  float3 u = f - float3(i);
  uint nx = V.coarseN.x, nxy = V.coarseN.x * V.coarseN.y;
  uint b = (i.z * V.coarseN.y + i.y) * nx + i.x;
  float c00 = mix(tau[b * 26 + q], tau[(b + 1) * 26 + q], u.x);
  float c10 = mix(tau[(b + nx) * 26 + q], tau[(b + nx + 1) * 26 + q], u.x);
  float c01 = mix(tau[(b + nxy) * 26 + q], tau[(b + nxy + 1) * 26 + q], u.x);
  float c11 = mix(tau[(b + nxy + nx) * 26 + q], tau[(b + nxy + nx + 1) * 26 + q], u.x);
  return mix(mix(c00, c10, u.y), mix(c01, c11, u.y), u.z);
}

// 4. Source for the direction to the eye: unscattered light with the phase integrated over each
//    solid-angle cell, plus the multiply scattered field from normalised diffusion weights
//    D = 1 / (2/3 + (1 - g) tau) (two-stream interior of a conservative slab), carried along each
//    cell's direction with weight (1 - exp(-tau)).
kernel void fallsSource(texture3d<float> density [[texture(0)]], texture3d<float> sunTau [[texture(1)]],
                        texture3d<half, access::write> volume [[texture(2)]], device const float* tau [[buffer(0)]],
                        constant FallsVolume& V [[buffer(1)]], constant float4* dirL [[buffer(2)]],
                        constant float* dirOmega [[buffer(3)]], constant float4* dirSub [[buffer(4)]],
                        constant uint* dirSubCount [[buffer(5)]], uint3 id [[thread_position_in_grid]]) {
  if (any(id >= V.fineN.xyz)) return;
  float h = V.lo.w, g = V.sigmaA.w;
  float3 p = V.lo.xyz + float3(id) * h;
  float3 d = normalize(p - V.eye.xyz);
  float3 single = 0, num = 0;
  float den = 0, scat = 0, wqs[26], W = 0;
  for (int q = 0; q < 26; q++) {  // phase integrated over each cell, normalised to sum 1
    float sw = 0;
    uint n = dirSubCount[q];
    for (uint k = 0; k < n; k++) sw += hgPhaseV(dot(dirSub[q * 16 + k].xyz, d), g);
    wqs[q] = sw / float(max(1u, n)) * dirOmega[q];
    W += wqs[q];
  }
  for (int q = 0; q < 26; q++) {
    float tq = coarseTau(tau, V, p, q), e = exp(-tq), Dk = 1.f / (2.f / 3.f + (1.f - g) * tq);
    float wq = wqs[q] / W;
    single += dirL[q].rgb * (wq * e);
    num += dirL[q].rgb * (dirOmega[q] * Dk);
    den += dirOmega[q] * Dk;
    scat += wq * (1.f - e);
  }
  float ts = sunTau.read(id).x, vis = sunVisibleV(V, p);
  float3 Ldiff = (num + V.sunE.rgb * (vis / (2.f / 3.f + (1.f - g) * ts))) / den;
  float3 S = single + V.sunE.rgb * (hgPhaseV(dot(d, V.sun.xyz), g) * vis * exp(-ts)) + Ldiff * scat;
  volume.write(half4(half3(S), half(density.read(id).x)), id);
}

// 5. March in the resolve: returns in-scattered radiance (rgb) and transmittance of the backdrop
//    (a, luminance-weighted; the colour transmittance is returned in tRGB).
inline float4 fallsMarch(texture3d<half> volume, constant FallsVolume& V, float3 o, float3 d, float tEnd,
                         thread float3& tRGB) {
  constexpr sampler lin(filter::linear, address::clamp_to_zero);
  float h = V.lo.w, step = .5f * h;
  float3 inv = 1.f / d, ta = (V.lo.xyz - o) * inv, tb = (V.hi.xyz - o) * inv;
  float t0 = max(0.f, max(max(min(ta.x, tb.x), min(ta.y, tb.y)), min(ta.z, tb.z)));
  float t1 = min(tEnd, min(min(max(ta.x, tb.x), max(ta.y, tb.y)), max(ta.z, tb.z)));
  float3 L = 0, T = 1;
  for (float t = t0 + .5f * step; t < t1; t += step) {
    float3 p = o + d * t;
    float4 s = float4(volume.sample(lin, gridUVW(V, p, h, V.fineN.xyz)));
    if (s.a <= 0.f) continue;
    float3 st = (V.hi.w + V.sigmaA.xyz) * s.a;
    float3 Ts = exp(-st * step);
    L += T * (s.rgb * V.hi.w * s.a) * (1.f - Ts) / max(st, 1e-6f);
    T *= Ts;
    if (max(T.x, max(T.y, T.z)) < 1e-3f) break;
  }
  tRGB = T;
  return float4(L, dot(T, float3(.2126f, .7152f, .0722f)));
}
