// LUT-based physical sky and aerial perspective after Hillaire, "A Scalable and
// Production Ready Sky and Atmosphere Rendering Technique", EGSR 2020
// (transmittance LUT with Bruneton-Neyret 2008 parametrisation, multiple
// scattering LUT from the isotropic second-order approximation and the
// infinite series 1/(1-f_ms), sky-view LUT with a horizon-concentrated
// latitude mapping, aerial-perspective froxels). Original implementation for
// EB Engine CloudResearch, written from the paper; no code copied. The Metal
// candidate (../atmosphere.metal) follows this file function by function.
//
// Units: metres, per-metre coefficients, sun illuminance 1 (white). Earth-like
// parameters from the paper / Bruneton 2017.
#pragma once
#include <algorithm>
#include <cmath>
#include <vector>
#include "ebref.h"

namespace atmo {
using ebref::V3;
using ebref::kPi;

struct Params {
  double Rg = 6360e3, Rt = 6460e3;
  V3 rayleigh = V3(5.802e-6, 13.558e-6, 33.1e-6);
  double rayleighH = 8000;
  double mieScatter = 3.996e-6, mieAbsorb = 4.40e-6, mieH = 1200, mieG = 0.8;
  V3 ozone = V3(0.650e-6, 1.881e-6, 0.085e-6);
  double ozoneCenter = 25e3, ozoneWidth = 15e3;
  V3 groundAlbedo = V3(0.3);
};

struct Medium { V3 scatterR, extinction; double scatterM; };
inline Medium sampleMedium(const Params& P, double h) {
  h = std::max(h, 0.0);
  double dr = std::exp(-h / P.rayleighH), dm = std::exp(-h / P.mieH);
  double doz = std::max(0.0, 1 - std::fabs(h - P.ozoneCenter) / P.ozoneWidth);
  Medium m;
  m.scatterR = P.rayleigh * dr;
  m.scatterM = P.mieScatter * dm;
  m.extinction = m.scatterR + V3((P.mieScatter + P.mieAbsorb) * dm) + P.ozone * doz;
  return m;
}
inline double rayleighPhase(double c) { return 3 / (16 * kPi) * (1 + c * c); }
inline double miePhase(double c, double g) {  // Cornette-Shanks
  double k = 3 / (8 * kPi) * (1 - g * g) / (2 + g * g);
  return k * (1 + c * c) / std::pow(1 + g * g - 2 * g * c, 1.5);
}
// Distance along a ray from radius r with zenith cosine mu to the sphere of radius R
// (outside root), and whether the ray hits the ground first.
inline double distToTop(const Params& P, double r, double mu) {
  double d = r * r * (mu * mu - 1) + P.Rt * P.Rt;
  return std::max(0.0, -r * mu + std::sqrt(std::max(0.0, d)));
}
inline bool hitsGround(const Params& P, double r, double mu, double& t) {
  double d = r * r * (mu * mu - 1) + P.Rg * P.Rg;
  if (mu >= 0 || d < 0) return false;
  t = std::max(0.0, -r * mu - std::sqrt(d));
  return true;
}
// Brute-force optical depth by midpoint integration (reference).
inline V3 opticalDepth(const Params& P, double r, double mu, double len, int steps = 512) {
  V3 tau = 0;
  double dt = len / steps;
  for (int i = 0; i < steps; i++) {
    double t = (i + .5) * dt;
    double ri = std::sqrt(r * r + t * t + 2 * r * mu * t);
    tau += sampleMedium(P, ri - P.Rg).extinction * dt;
  }
  return tau;
}

// ---------------------------------------------------------------- LUTs
struct LUT2 {
  int w = 0, h = 0;
  std::vector<V3> v;
  V3 at(int x, int y) const { return v[size_t(std::clamp(y, 0, h - 1)) * w + std::clamp(x, 0, w - 1)]; }
  V3 sample(double u, double vv) const {  // bilinear, texel centres at (i + .5) / w
    double x = u * w - .5, y = vv * h - .5;
    int x0 = int(std::floor(x)), y0 = int(std::floor(y));
    double fx = x - x0, fy = y - y0;
    return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
  }
};
// Transmittance LUT (256 x 64): x = distance fraction to the top, y = rho / H.
inline void transmittanceUV(const Params& P, double r, double mu, double& u, double& v) {
  double H = std::sqrt(P.Rt * P.Rt - P.Rg * P.Rg), rho = std::sqrt(std::max(0.0, r * r - P.Rg * P.Rg));
  double d = distToTop(P, r, mu), dmin = P.Rt - r, dmax = rho + H;
  u = (d - dmin) / std::max(dmax - dmin, 1e-6);
  v = rho / H;
}
inline void transmittanceRMu(const Params& P, double u, double v, double& r, double& mu) {
  double H = std::sqrt(P.Rt * P.Rt - P.Rg * P.Rg), rho = H * v;
  r = std::sqrt(rho * rho + P.Rg * P.Rg);
  double dmin = P.Rt - r, dmax = rho + H, d = dmin + u * (dmax - dmin);
  mu = d == 0 ? 1.0 : std::clamp((H * H - rho * rho - d * d) / (2 * r * d), -1.0, 1.0);
}
inline LUT2 buildTransmittance(const Params& P, int W = 256, int Hh = 64, int steps = 40) {
  LUT2 L{W, Hh, std::vector<V3>(size_t(W) * Hh)};
  for (int y = 0; y < Hh; y++)
    for (int x = 0; x < W; x++) {
      double r, mu;
      transmittanceRMu(P, (x + .5) / W, (y + .5) / Hh, r, mu);
      L.v[size_t(y) * W + x] = ebref::vexp(-opticalDepth(P, r, mu, distToTop(P, r, mu), steps));
    }
  return L;
}
inline V3 transmittanceToTop(const Params& P, const LUT2& T, double r, double mu) {
  double u, v;
  transmittanceUV(P, r, mu, u, v);
  return T.sample(u, v);
}
// Sun transmittance including the planet's shadow (soft over the sun's radius).
inline V3 sunTransmittance(const Params& P, const LUT2& T, double r, double muS) {
  double sinH = P.Rg / r, cosH = -std::sqrt(std::max(0.0, 1 - sinH * sinH));
  double vis = std::clamp((muS - cosH) / 0.00935 + .5, 0.0, 1.0);  // ~ sun diameter in cosine
  return transmittanceToTop(P, T, r, muS) * vis;
}

// Multiple-scattering LUT (32 x 32): x = mu_s * .5 + .5, y = altitude fraction.
inline LUT2 buildMultiScattering(const Params& P, const LUT2& T, int W = 32, int Hh = 32, int dirs = 64,
                                 int steps = 20) {
  LUT2 L{W, Hh, std::vector<V3>(size_t(W) * Hh)};
  for (int y = 0; y < Hh; y++)
    for (int x = 0; x < W; x++) {
      double muS = (x + .5) / W * 2 - 1, r = P.Rg + (y + .5) / Hh * (P.Rt - P.Rg);
      V3 sunDir(std::sqrt(std::max(0.0, 1 - muS * muS)), muS, 0);
      V3 L2 = 0, fms = 0;
      for (int i = 0; i < dirs; i++) {  // Fibonacci sphere directions
        double zz = 1 - 2 * (i + .5) / dirs, a = i * 2.39996323, s = std::sqrt(1 - zz * zz);
        V3 w(s * std::cos(a), zz, s * std::sin(a));
        double mu = w.y, tg;
        bool ground = hitsGround(P, r, mu, tg);
        double tmax = ground ? tg : distToTop(P, r, mu);
        V3 Tc = 1, lum = 0, lf = 0;
        double dt = tmax / steps;
        for (int k = 0; k < steps; k++) {
          double t = (k + .5) * dt;
          double ri = std::sqrt(r * r + t * t + 2 * r * mu * t);
          V3 pos = V3(0, r, 0) + w * t;
          double muSi = ebref::dot(pos, sunDir) / ri;
          Medium m = sampleMedium(P, ri - P.Rg);
          V3 scat = m.scatterR + V3(m.scatterM);
          V3 Ts = sunTransmittance(P, T, ri, muSi);
          V3 stepT = ebref::vexp(-m.extinction * dt);
          V3 integ = (V3(1) - stepT) / ebref::V3(std::max(m.extinction.x, 1e-20), std::max(m.extinction.y, 1e-20), std::max(m.extinction.z, 1e-20));
          lum += Tc * scat * Ts * (1 / (4 * kPi)) * integ;  // isotropic phase
          lf += Tc * scat * integ;
          Tc *= stepT;
        }
        if (ground) {
          V3 gp = V3(0, r, 0) + w * tg;
          double muG = ebref::dot(ebref::normalize(gp), sunDir);
          lum += Tc * sunTransmittance(P, T, P.Rg, muG) * P.groundAlbedo * (std::max(muG, 0.0) / kPi);
        }
        L2 += lum * (4 * kPi / dirs) * (1 / (4 * kPi));
        fms += lf * (4 * kPi / dirs) * (1 / (4 * kPi));
      }
      L.v[size_t(y) * W + x] = L2 / (V3(1) - fms);
    }
  return L;
}
inline V3 multiScattering(const Params& P, const LUT2& M, double r, double muS) {
  return M.sample(muS * .5 + .5, (r - P.Rg) / (P.Rt - P.Rg));
}

// Integrates in-scattered radiance along a ray from radius r (camera at
// (0,r,0)) in direction w, up to tmax (or the atmosphere/ground). Returns the
// radiance and the transmittance. useMS adds the multiple-scattering term.
struct Integral { V3 L, T; };
inline Integral integrate(const Params& P, const LUT2& T, const LUT2* M, double r, V3 w, V3 sunDir, double tmaxIn,
                          int steps, bool addGround, int maxSteps = 0) {
  double mu = w.y, tg;
  bool ground = hitsGround(P, r, mu, tg);
  double tend = ground ? tg : distToTop(P, r, mu);
  bool truncated = tmaxIn < tend;
  tend = std::min(tend, tmaxIn);
  // Long grazing paths need more samples: scale with length (100 km per base
  // sample count), as Hillaire suggests, up to maxSteps.
  if (maxSteps > steps) steps = std::min(maxSteps, int(std::ceil(steps * std::max(1.0, tend / 100e3))));
  double c = ebref::dot(w, sunDir);
  double pr = rayleighPhase(c), pm = miePhase(c, P.mieG);
  V3 Tc = 1, L = 0;
  double tPrev = 0;
  for (int k = 0; k < steps; k++) {
    // Quadratic step distribution concentrates samples near the camera.
    double t1 = tend * std::pow((k + 1.0) / steps, 2.0), t = .5 * (tPrev + t1), dt = t1 - tPrev;
    tPrev = t1;
    double ri = std::sqrt(r * r + t * t + 2 * r * mu * t);
    V3 pos = V3(0, r, 0) + w * t;
    double muSi = ebref::dot(pos, sunDir) / ri;
    Medium m = sampleMedium(P, ri - P.Rg);
    V3 Ts = sunTransmittance(P, T, ri, muSi);
    V3 S = Ts * (m.scatterR * pr + V3(m.scatterM * pm));
    if (M) S += multiScattering(P, *M, ri, muSi) * (m.scatterR + V3(m.scatterM));
    V3 stepT = ebref::vexp(-m.extinction * dt);
    V3 ext(std::max(m.extinction.x, 1e-20), std::max(m.extinction.y, 1e-20), std::max(m.extinction.z, 1e-20));
    L += Tc * S * (V3(1) - stepT) / ext;
    Tc *= stepT;
  }
  if (ground && !truncated && addGround) {
    V3 gp = V3(0, r, 0) + w * tg;
    double muG = ebref::dot(ebref::normalize(gp), sunDir);
    L += Tc * sunTransmittance(P, T, P.Rg, muG) * P.groundAlbedo * (std::max(muG, 0.0) / kPi);
  }
  return {L, Tc};
}

// Sky-view LUT (192 x 108) for one camera altitude: x = view azimuth relative
// to the sun, y = elevation, square-root concentrated at the horizon. The
// ground half (y > .5) mirrors the sky half below the geometric horizon.
// Angle of the geometric horizon below the local horizontal.
inline double horizonDip(const Params& P, double r) { return std::acos(std::clamp(P.Rg / r, 0.0, 1.0)); }
inline void skyViewUV(const Params& P, double r, double elev, double azim, double& u, double& v) {
  double dip = horizonDip(P, r), e = elev + dip;  // angle above the geometric horizon
  if (e >= 0) {
    double c = e / (kPi / 2 + dip);
    v = .5 * (1 - std::sqrt(c));
  } else {
    double c = -e / (kPi / 2 - dip);
    v = .5 + .5 * std::sqrt(std::min(c, 1.0));
  }
  u = std::fabs(azim) / kPi;
}
inline void skyViewDir(const Params& P, double r, double u, double v, double& elev, double& azim) {
  double dip = horizonDip(P, r);
  if (v < .5) {
    double s = 1 - 2 * v;
    elev = s * s * (kPi / 2 + dip) - dip;
  } else {
    double s = 2 * v - 1;
    elev = -s * s * (kPi / 2 - dip) - dip;
  }
  azim = u * kPi;
}
inline V3 dirFrom(double elev, double azim) {  // sun lies in the x-y plane at azim 0
  return V3(std::cos(elev) * std::cos(azim), std::sin(elev), std::cos(elev) * std::sin(azim));
}
inline LUT2 buildSkyView(const Params& P, const LUT2& T, const LUT2& M, double r, V3 sunDir, int W = 192, int Hh = 108,
                         int steps = 30) {
  LUT2 L{W, Hh, std::vector<V3>(size_t(W) * Hh)};
  for (int y = 0; y < Hh; y++)
    for (int x = 0; x < W; x++) {
      double e, a;
      skyViewDir(P, r, (x + .5) / W, (y + .5) / Hh, e, a);
      L.v[size_t(y) * W + x] = integrate(P, T, &M, r, dirFrom(e, a), sunDir, 1e12, steps, true, 4 * steps).L;
    }
  return L;
}
inline V3 skyFromLUT(const Params& P, const LUT2& S, double r, double elev, double azim) {
  double u, v;
  skyViewUV(P, r, elev, azim, u, v);
  // Never blend across the horizon: sky and ground rows meet at v = .5.
  double half = .5 / S.h;
  v = elev + horizonDip(P, r) >= 0 ? std::min(v, .5 - half) : std::max(v, .5 + half);
  return S.sample(u, v);
}
}  // namespace atmo
