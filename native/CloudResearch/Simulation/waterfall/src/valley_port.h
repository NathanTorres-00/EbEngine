// CPU port of the River Valley shading pieces the waterfall uses (double
// precision; hashes therefore differ bit-wise from the GPU but follow the same
// formulas). Sources, all in native/Phase6731/Metal (not edited):
//   River.metal   hash3, hash, noise, billows, sky (STAGE >= 6, WEATHER 0)
//   Valley.metal  skyHarmonics, skyMean, cutout waterfall branch (ids 12-14.5)
//   Material.metal Surface, envFit, ggx, couple, soak, surfaceDirect, surfaceAmbient
//                  (fuzz lobe included; wet film and thin-film tint omitted: unused here)
#pragma once
#include "ebref.h"

namespace vport {
using ebref::V3;
inline double fract(double x) { return x - std::floor(x); }
inline V3 fract(V3 v) { return {fract(v.x), fract(v.y), fract(v.z)}; }
inline double saturate(double x) { return std::clamp(x, 0.0, 1.0); }
inline double smoothstep(double a, double b, double x) {
  double t = saturate((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
inline double mix(double a, double b, double t) { return a + (b - a) * t; }
inline V3 mix(V3 a, V3 b, double t) { return a + (b - a) * t; }
inline V3 vmin(V3 a, double m) { return {std::min(a.x, m), std::min(a.y, m), std::min(a.z, m)}; }
inline V3 vmax(V3 a, double m) { return {std::max(a.x, m), std::max(a.y, m), std::max(a.z, m)}; }
struct V2 { double x, y; };
inline V2 operator*(V2 a, double s) { return {a.x * s, a.y * s}; }
inline V2 operator+(V2 a, V2 b) { return {a.x + b.x, a.y + b.y}; }

inline V3 hash3(V3 p) {
  p = fract(p * V3(.1031, .103, .0973));
  double d = ebref::dot(p, V3(p.y, p.z, p.x) + V3(33.33));
  p = p + V3(d);
  return fract((V3(p.x, p.x, p.y) + V3(p.y, p.x, p.x)) * V3(p.z, p.y, p.x));
}
inline double hash(V2 p) { return hash3(V3(p.x, p.y, p.x)).x; }
inline double noise(V2 p) {
  double ix = std::floor(p.x), iy = std::floor(p.y), ux = p.x - ix, uy = p.y - iy;
  ux = ux * ux * (3 - 2 * ux);
  uy = uy * uy * (3 - 2 * uy);
  return mix(mix(hash({ix, iy}), hash({ix + 1, iy}), ux), mix(hash({ix, iy + 1}), hash({ix + 1, iy + 1}), ux), uy);
}
inline double billows(V2 p) {
  double n = 0, a = .54;
  for (int k = 0; k < 6; k++) {
    n += noise(p) * a;
    p = V2{p.x * 1.64 - p.y * 1.32, p.x * 1.32 + p.y * 1.64} + V2{7.7, 7.7};
    a *= .51;
  }
  return n;
}
// River.metal sky() for STAGE >= 6, WEATHER == 0.
inline V3 sky(V3 d, V3 L) {
  double mu = saturate(ebref::dot(d, L)), alt = std::max(.04, d.y);
  V2 p = V2{d.x, d.z} * (.84 / (alt + .075));
  double cloud = billows(p);
  double cover = smoothstep(.44, .69, cloud) * smoothstep(.01, .145, d.y);
  V3 air = mix(V3(.89, 1.01, 1.16), V3(.056, .225, .51), smoothstep(.01, .53, alt));
  double shade = saturate(.5 + 3.7 * (cloud - billows(p + V2{.15 * L.x, .15 * L.z})));
  V3 light = mix(V3(.36, .45, .59), V3(2., 1.84, 1.58), shade);
  V3 glow = V3(1., .57, .26) * (std::pow(mu, 11.) * .74 + std::pow(mu, 170.) * 1.7 + smoothstep(.99988, .99996, mu) * 12.);
  return mix(air + glow, light + glow * .22, cover);
}
// Valley.metal skyHarmonics + skyMean.
struct SkyField {
  V3 c[9];
  static SkyField project(V3 L) {
    return projectFn([&](V3 d) { return d.y > 0. ? vmin(sky(d, L), 4.) : V3(.20, .215, .13); });
  }
  // Same projection for any radiance function (used to match a fixture's
  // surroundings: backdrop geometry instead of a constant ground colour).
  template <class Fn>
  static SkyField projectFn(Fn&& radiance) {
    SkyField f;
    V3 sum[9];
    const int N = 1536;
    for (int i = 0; i < N; i++) {
      double y = 1. - 2. * (i + .5) / N, a = i * 2.39996323, r = std::sqrt(1. - y * y);
      V3 d(r * std::cos(a), y, r * std::sin(a));
      V3 c = radiance(d);
      double w = 12.5663706 / N;
      double b[9] = {.282095, .488603 * d.y, .488603 * d.z, .488603 * d.x, 1.092548 * d.x * d.y,
                     1.092548 * d.y * d.z, .315392 * (3. * d.z * d.z - 1.), 1.092548 * d.x * d.z,
                     .546274 * (d.x * d.x - d.y * d.y)};
      for (int k = 0; k < 9; k++) sum[k] += c * (b[k] * w);
    }
    const double g[9] = {.282095, .488603 * .666667, .488603 * .666667, .488603 * .666667, 1.092548 * .25,
                         1.092548 * .25, .315392 * .25, 1.092548 * .25, .546274 * .25};
    for (int k = 0; k < 9; k++) f.c[k] = sum[k] * g[k];
    return f;
  }
  V3 mean(V3 n) const {
    V3 e = c[0] + c[1] * n.y + c[2] * n.z + c[3] * n.x + c[4] * (n.x * n.y) + c[5] * (n.y * n.z) +
           c[6] * (3. * n.z * n.z - 1.) + c[7] * (n.x * n.z) + c[8] * (n.x * n.x - n.y * n.y);
    return vmax(e, .02);
  }
};

// ---------------------------------------------------------------- Material.metal
struct Surface {
  V3 base = .18, n = V3(0, 1, 0);
  double rough = .7;
  V3 f0 = .04;
  double metal = 0, wet = 0, wetRough = .12, fuzz = 0;
  V3 through = 0;
  double film = 0, ao = 1;
};
inline double schlick5(double c) {
  double x = saturate(1. - c), y = x * x;
  return y * y * x;
}
inline V2 envFit(double rough, double ndv) {
  double r0 = rough * -1 + 1, r1 = rough * -.0275 + .0425, r2 = rough * -.572 + 1.04, r3 = rough * .022 - .04;
  double a = std::min(r0 * r0, std::exp2(-9.28 * ndv)) * r0 + r1;
  return {saturate(-1.04 * a + r2), saturate(1.04 * a + r3)};
}
inline double ggx(double a, double ndh, double ndl, double ndv) {
  double a2 = a * a, d = ndh * ndh * (a2 - 1.) + 1.;
  double vis = .5 / std::max(1e-5, ndl * std::sqrt(ndv * ndv * (1. - a2) + a2) + ndv * std::sqrt(ndl * ndl * (1. - a2) + a2));
  return a2 / (ebref::kPi * d * d + 1e-9) * vis;
}
inline V3 soak(V3 albedo, double wet) { return mix(albedo, albedo * .52 / (V3(1) - albedo * .48), wet); }
inline double couple(double rough, double mu, double f0) {
  V2 e = envFit(rough, mu);
  return 1. - (f0 * e.x + e.y);
}
inline double coupleMean(double rough, double f0) { return 1. - (f0 * .91 + .017 - .050 * rough); }
inline V3 surfaceDirect(const Surface& s, V3 l, V3 v) {
  using ebref::dot;
  double raw = dot(s.n, l), ndl = saturate(raw), ndv = std::max(.02, std::fabs(dot(s.n, v)));
  double grey = ebref::avg(s.f0);
  double seen = couple(s.rough, ndv, grey) / coupleMean(s.rough, grey);
  if (ndl <= 0.)
    return raw < 0. && s.through.y > 0. ? s.through * (-raw * seen * couple(s.rough, -raw, grey) / ebref::kPi) : V3(0);
  V3 h = ebref::normalize(l + v);
  double ndh = saturate(dot(s.n, h)), vdh = saturate(dot(v, h));
  V3 F = s.f0 + (V3(1) - s.f0) * schlick5(vdh);
  V3 spec = F * ggx(s.rough * s.rough, ndh, ndl, ndv);
  V3 kd = soak(s.base, s.wet) * (1. - s.metal) / ebref::kPi;
  kd *= couple(s.rough, ndl, grey) * seen;
  V3 f = kd + spec;
  if (s.fuzz > 0.) {  // inverted Gaussian lobe with Neubelt-Pettineo visibility
    double sinh2 = std::max(0., 1. - ndh * ndh);
    double hair = .30 * std::pow(sinh2, 1.25) / (4. * (ndl + ndv - ndl * ndv));
    f = f * (1. - .25 * s.fuzz) + mix(V3(.6), s.base, .7) * (s.fuzz * hair);
  }
  return f * ndl;
}
inline V3 surfaceAmbient(const Surface& s, V3 v, V3 E, V3 back, V3 mirror) {
  double ndv = std::max(.02, std::fabs(ebref::dot(s.n, v)));
  double grey = ebref::avg(s.f0);
  V2 e = envFit(s.rough, ndv);
  V3 spec = s.f0 * e.x + V3(e.y);
  V3 kd = soak(s.base, s.wet) * (1. - s.metal) * couple(s.rough, ndv, grey);
  double so = saturate(std::pow(ndv + s.ao, std::exp2(-16. * s.rough - 1.)) - 1. + s.ao);
  V3 col = kd * E * s.ao + s.through * back * s.ao + spec * mirror * so;
  if (s.fuzz > 0.) col += E * (s.fuzz * .16 * schlick5(ndv) * s.ao);
  return col;
}
}  // namespace vport
