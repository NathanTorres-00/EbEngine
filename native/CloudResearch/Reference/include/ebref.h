// ebref: a small, portable, deterministic CPU reference path tracer.
//
// EB Engine CloudResearch, Realism agent. Original code written for this
// repository (no third-party source copied). C++17, double precision, no
// dependencies beyond the standard library and zlib (PNG previews only).
//
// What it is for: strict references for small fixtures (bubble optics,
// aerated waterfall sheets, petal shading, atmosphere checks). Not fast and
// not a production renderer.
//
// Features
//  - Shapes: sphere, axis-aligned box, rectangle (one-sided or two-sided), disk.
//  - Surfaces: Lambert diffuse (procedural albedo), smooth dielectric with exact
//    unpolarized Fresnel, mirror, emitter, and a "null" index-matched boundary
//    that only switches medium.
//  - Media: homogeneous (absorption analytic, scattering by spectral MIS
//    free-flight sampling) and heterogeneous (weighted delta tracking, ratio
//    tracking for shadow rays), Henyey-Greenstein phase.
//  - Lights: environment function (no importance sampling) and a sun disc
//    sampled by next-event estimation through null boundaries and media.
//    Specular chains never see the sun (no sun caustics); fixtures that need
//    them put the light in the environment instead.
//  - Determinism: one PCG32 stream per (seed, pixel, sample). Output is
//    bit-identical for any thread count.
//  - Output: linear RGB float image, PFM writer/reader, PNG preview writer.
#pragma once
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <functional>
#include <limits>
#include <memory>
#include <string>
#include <thread>
#include <vector>
#include <zlib.h>

namespace ebref {

constexpr double kPi = 3.14159265358979323846;
constexpr double kInf = std::numeric_limits<double>::infinity();

// ------------------------------------------------------------------ math
struct V3 {
  double x = 0, y = 0, z = 0;
  V3() = default;
  constexpr V3(double a) : x(a), y(a), z(a) {}
  constexpr V3(double a, double b, double c) : x(a), y(b), z(c) {}
  double operator[](int i) const { return i == 0 ? x : i == 1 ? y : z; }
  double& operator[](int i) { return i == 0 ? x : i == 1 ? y : z; }
};
inline V3 operator+(V3 a, V3 b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
inline V3 operator-(V3 a, V3 b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
inline V3 operator-(V3 a) { return {-a.x, -a.y, -a.z}; }
inline V3 operator*(V3 a, V3 b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
inline V3 operator*(V3 a, double s) { return {a.x * s, a.y * s, a.z * s}; }
inline V3 operator*(double s, V3 a) { return a * s; }
inline V3 operator/(V3 a, double s) { return a * (1.0 / s); }
inline V3 operator/(V3 a, V3 b) { return {a.x / b.x, a.y / b.y, a.z / b.z}; }
inline V3& operator+=(V3& a, V3 b) { return a = a + b; }
inline V3& operator*=(V3& a, V3 b) { return a = a * b; }
inline V3& operator*=(V3& a, double s) { return a = a * s; }
inline double dot(V3 a, V3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
inline V3 cross(V3 a, V3 b) {
  return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x};
}
inline double length(V3 a) { return std::sqrt(dot(a, a)); }
inline V3 normalize(V3 a) { return a / length(a); }
inline double maxc(V3 a) { return std::max(a.x, std::max(a.y, a.z)); }
inline double avg(V3 a) { return (a.x + a.y + a.z) / 3.0; }
inline V3 vexp(V3 a) { return {std::exp(a.x), std::exp(a.y), std::exp(a.z)}; }
inline V3 reflect(V3 d, V3 n) { return d - n * (2 * dot(d, n)); }
inline double luminance(V3 c) { return 0.2126 * c.x + 0.7152 * c.y + 0.0722 * c.z; }

// Orthonormal basis around n (Duff et al. 2017 construction).
inline void basis(V3 n, V3& t, V3& b) {
  double s = n.z >= 0 ? 1.0 : -1.0;
  double a = -1.0 / (s + n.z), c = n.x * n.y * a;
  t = {1 + s * n.x * n.x * a, s * c, -s * n.x};
  b = {c, s + n.y * n.y * a, -n.y};
}

struct Ray {
  V3 o, d;
  V3 at(double t) const { return o + d * t; }
};

// ------------------------------------------------------------------ rng
inline uint64_t splitmix64(uint64_t x) {
  x += 0x9E3779B97F4A7C15ull;
  x = (x ^ (x >> 30)) * 0xBF58476D1CE4E5B9ull;
  x = (x ^ (x >> 27)) * 0x94D049BB133111EBull;
  return x ^ (x >> 31);
}
struct Rng {  // PCG32 (O'Neill), one stream per pixel sample
  uint64_t state = 0, inc = 1;
  Rng() = default;
  Rng(uint64_t seed, uint64_t stream) {
    inc = (stream << 1u) | 1u;
    state = 0;
    next();
    state += seed;
    next();
  }
  uint32_t next() {
    uint64_t old = state;
    state = old * 6364136223846793005ull + inc;
    uint32_t xs = uint32_t(((old >> 18u) ^ old) >> 27u), rot = uint32_t(old >> 59u);
    return (xs >> rot) | (xs << ((32 - rot) & 31));
  }
  double uniform() {  // [0,1) with 53 random bits
    uint64_t a = next(), b = next();
    return double(((a << 21) ^ b) & ((1ull << 53) - 1)) * (1.0 / 9007199254740992.0);
  }
};
inline Rng pixelRng(uint64_t seed, int x, int y, int s) {
  uint64_t k = splitmix64(seed ^ splitmix64(uint64_t(x) + (uint64_t(y) << 20) + (uint64_t(s) << 40)));
  return Rng(k, splitmix64(k + 0x1234567ull));
}

// ------------------------------------------------------------------ sampling
inline V3 cosineHemisphere(V3 n, double u1, double u2) {
  double r = std::sqrt(u1), phi = 2 * kPi * u2;
  V3 t, b;
  basis(n, t, b);
  double z = std::sqrt(std::max(0.0, 1 - u1));
  return normalize(t * (r * std::cos(phi)) + b * (r * std::sin(phi)) + n * z);
}
inline V3 uniformSphere(double u1, double u2) {
  double z = 1 - 2 * u1, r = std::sqrt(std::max(0.0, 1 - z * z)), phi = 2 * kPi * u2;
  return {r * std::cos(phi), r * std::sin(phi), z};
}
// Henyey-Greenstein. cosTheta is between the incoming propagation direction
// and the outgoing one (forward scattering for g>0).
inline double hgPhase(double cosTheta, double g) {
  double d = 1 + g * g - 2 * g * cosTheta;
  return (1 - g * g) / (4 * kPi * d * std::sqrt(d));
}
inline V3 hgSample(V3 wi, double g, double u1, double u2) {
  double c;
  if (std::fabs(g) < 1e-4) c = 1 - 2 * u1;
  else {
    double s = (1 - g * g) / (1 - g + 2 * g * u1);
    c = (1 + g * g - s * s) / (2 * g);
  }
  c = std::clamp(c, -1.0, 1.0);
  double sn = std::sqrt(std::max(0.0, 1 - c * c)), phi = 2 * kPi * u2;
  V3 t, b;
  basis(wi, t, b);
  return normalize(t * (sn * std::cos(phi)) + b * (sn * std::sin(phi)) + wi * c);
}

// Exact unpolarized Fresnel reflectance. cosI >= 0 measured on the incident
// side, eta = n_incident / n_transmitted. Returns 1 for total internal reflection.
inline double fresnelDielectric(double cosI, double eta) {
  double s2t = eta * eta * (1 - cosI * cosI);
  if (s2t >= 1) return 1;
  double cosT = std::sqrt(1 - s2t);
  double rs = (eta * cosI - cosT) / (eta * cosI + cosT);
  double rp = (cosI - eta * cosT) / (cosI + eta * cosT);
  return 0.5 * (rs * rs + rp * rp);
}
// Refract d through a surface with normal n facing the incident side.
inline bool refractDir(V3 d, V3 n, double eta, V3& out) {
  double c = -dot(d, n), s2t = eta * eta * (1 - c * c);
  if (s2t >= 1) return false;
  out = normalize(d * eta + n * (eta * c - std::sqrt(1 - s2t)));
  return true;
}

// ------------------------------------------------------------------ image
struct Image {
  int w = 0, h = 0;
  std::vector<float> px;  // RGB, row 0 at the top
  Image() = default;
  Image(int W, int H) : w(W), h(H), px(size_t(W) * H * 3, 0.f) {}
  V3 get(int x, int y) const {
    const float* p = &px[(size_t(y) * w + x) * 3];
    return {p[0], p[1], p[2]};
  }
  void set(int x, int y, V3 c) {
    float* p = &px[(size_t(y) * w + x) * 3];
    p[0] = float(c.x); p[1] = float(c.y); p[2] = float(c.z);
  }
};

inline bool writePFM(const std::string& path, const Image& im) {
  FILE* f = std::fopen(path.c_str(), "wb");
  if (!f) return false;
  std::fprintf(f, "PF\n%d %d\n-1.0\n", im.w, im.h);
  for (int y = im.h - 1; y >= 0; y--)  // PFM stores bottom row first
    std::fwrite(&im.px[size_t(y) * im.w * 3], sizeof(float), size_t(im.w) * 3, f);
  std::fclose(f);
  return true;
}
inline bool readPFM(const std::string& path, Image& im) {
  FILE* f = std::fopen(path.c_str(), "rb");
  if (!f) return false;
  char tag[3] = {0};
  int w, h;
  double scale;
  if (std::fscanf(f, "%2s %d %d %lf", tag, &w, &h, &scale) != 4 || std::strcmp(tag, "PF") ||
      scale >= 0) {
    std::fclose(f);
    return false;
  }
  std::fgetc(f);
  im = Image(w, h);
  for (int y = h - 1; y >= 0; y--)
    if (std::fread(&im.px[size_t(y) * w * 3], sizeof(float), size_t(w) * 3, f) != size_t(w) * 3) {
      std::fclose(f);
      return false;
    }
  std::fclose(f);
  return true;
}
// Display transform used for every preview in this study: exposure, then the
// soft shoulder 1-exp(-x), then the sRGB transfer curve. Same for before/after.
inline double display(double v, double exposure) {
  v = 1 - std::exp(-std::max(0.0, v) * exposure);
  return v <= 0.0031308 ? 12.92 * v : 1.055 * std::pow(v, 1 / 2.4) - 0.055;
}
inline bool writePNG(const std::string& path, const Image& im, double exposure = 1.0) {
  std::vector<unsigned char> raw;
  raw.reserve(size_t(im.w * 3 + 1) * im.h);
  for (int y = 0; y < im.h; y++) {
    raw.push_back(0);
    for (int x = 0; x < im.w; x++) {
      V3 c = im.get(x, y);
      for (int k = 0; k < 3; k++)
        raw.push_back((unsigned char)std::lround(255 * std::clamp(display(c[k], exposure), 0.0, 1.0)));
    }
  }
  uLongf zlen = compressBound(uLong(raw.size()));
  std::vector<unsigned char> z(zlen);
  if (compress2(z.data(), &zlen, raw.data(), uLong(raw.size()), 9) != Z_OK) return false;
  FILE* f = std::fopen(path.c_str(), "wb");
  if (!f) return false;
  auto be32 = [&](uint32_t v) {
    unsigned char b[4] = {(unsigned char)(v >> 24), (unsigned char)(v >> 16), (unsigned char)(v >> 8),
                          (unsigned char)v};
    std::fwrite(b, 1, 4, f);
  };
  auto chunk = [&](const char* type, const unsigned char* data, uint32_t n) {
    be32(n);
    std::fwrite(type, 1, 4, f);
    if (n) std::fwrite(data, 1, n, f);
    uLong crc = crc32(0, (const Bytef*)type, 4);
    if (n) crc = crc32(crc, data, n);
    be32(uint32_t(crc));
  };
  const unsigned char sig[8] = {137, 80, 78, 71, 13, 10, 26, 10};
  std::fwrite(sig, 1, 8, f);
  unsigned char ihdr[13] = {(unsigned char)(im.w >> 24), (unsigned char)(im.w >> 16),
                            (unsigned char)(im.w >> 8),  (unsigned char)im.w,
                            (unsigned char)(im.h >> 24), (unsigned char)(im.h >> 16),
                            (unsigned char)(im.h >> 8),  (unsigned char)im.h,
                            8, 2, 0, 0, 0};
  chunk("IHDR", ihdr, 13);
  chunk("IDAT", z.data(), uint32_t(zlen));
  chunk("IEND", nullptr, 0);
  std::fclose(f);
  return true;
}

// ------------------------------------------------------------------ shapes
struct Hit {
  double t = kInf;
  V3 p, n;  // n: geometric outward normal (not flipped)
  int obj = -1;
};
struct Shape {
  virtual ~Shape() = default;
  // Nearest hit with t in (tmin, tmax). Fills t, p, n.
  virtual bool intersect(const Ray& r, double tmin, double tmax, Hit& h) const = 0;
};
struct Sphere : Shape {
  V3 c;
  double r;
  Sphere(V3 C, double R) : c(C), r(R) {}
  bool intersect(const Ray& ray, double tmin, double tmax, Hit& h) const override {
    V3 oc = ray.o - c;
    double b = dot(oc, ray.d), cc = dot(oc, oc) - r * r, disc = b * b - cc;
    if (disc < 0) return false;
    double s = std::sqrt(disc);
    double t = -b - s;
    if (t <= tmin || t >= tmax) {
      t = -b + s;
      if (t <= tmin || t >= tmax) return false;
    }
    h.t = t;
    h.p = ray.at(t);
    h.n = (h.p - c) / r;
    return true;
  }
};
struct Box : Shape {  // axis-aligned
  V3 lo, hi;
  Box(V3 L, V3 H) : lo(L), hi(H) {}
  bool slab(const Ray& ray, double& t0, double& t1) const {
    t0 = -kInf;
    t1 = kInf;
    for (int k = 0; k < 3; k++) {
      double inv = 1.0 / ray.d[k];
      double a = (lo[k] - ray.o[k]) * inv, b = (hi[k] - ray.o[k]) * inv;
      if (a > b) std::swap(a, b);
      t0 = std::max(t0, a);
      t1 = std::min(t1, b);
    }
    return t1 >= t0;
  }
  bool intersect(const Ray& ray, double tmin, double tmax, Hit& h) const override {
    double t0, t1;
    if (!slab(ray, t0, t1)) return false;
    double t = t0 > tmin ? t0 : t1;
    if (t <= tmin || t >= tmax) return false;
    h.t = t;
    h.p = ray.at(t);
    V3 c = (lo + hi) * 0.5, e = (hi - lo) * 0.5, q = h.p - c;
    int ax = 0;
    double best = -1;
    for (int k = 0; k < 3; k++) {
      double v = std::fabs(q[k]) / e[k];
      if (v > best) best = v, ax = k;
    }
    h.n = V3(0);
    h.n[ax] = q[ax] > 0 ? 1 : -1;
    return true;
  }
};
// Parallelogram corner + u + v. Normal = normalize(cross(u, v)).
struct Rect : Shape {
  V3 p0, u, v, n;
  double uu, vv;
  Rect(V3 P, V3 U, V3 Vv) : p0(P), u(U), v(Vv) {
    n = normalize(cross(u, v));
    uu = dot(u, u);
    vv = dot(v, v);
  }
  bool intersect(const Ray& ray, double tmin, double tmax, Hit& h) const override {
    double dn = dot(ray.d, n);
    if (std::fabs(dn) < 1e-14) return false;
    double t = dot(p0 - ray.o, n) / dn;
    if (t <= tmin || t >= tmax) return false;
    V3 q = ray.at(t) - p0;
    double a = dot(q, u) / uu, b = dot(q, v) / vv;
    if (a < 0 || a > 1 || b < 0 || b > 1) return false;
    h.t = t;
    h.p = ray.at(t);
    h.n = n;
    return true;
  }
};

// ------------------------------------------------------------------ scene
enum class Mat { Diffuse, Dielectric, Mirror, Emitter, Null };
using AlbedoFn = std::function<V3(const V3& p, const V3& n)>;
struct Material {
  Mat type = Mat::Diffuse;
  V3 albedo = 0.5;
  AlbedoFn albedoFn;  // overrides albedo when set
  V3 emission = 0;
  AlbedoFn emissionFn;  // overrides emission when set (procedural emitters)
  V3 albedoAt(const V3& p, const V3& n) const { return albedoFn ? albedoFn(p, n) : albedo; }
  V3 emissionAt(const V3& p, const V3& n) const { return emissionFn ? emissionFn(p, n) : emission; }
};
// Per-cell density bounds for delta tracking through sparse media (as in
// PBRT v4's majorant grids). Density outside the grid box is taken as zero.
struct MajorantGrid {
  V3 lo, hi;
  int n[3] = {0, 0, 0};
  std::vector<float> m;
  bool empty() const { return m.empty(); }
  float at(int i, int j, int k) const { return m[(size_t(k) * n[1] + j) * n[0] + i]; }
  // Bound from (sub+1)^3 samples per cell (corners included): max * margin
  // plus half the sampled spread.
  // Not strictly conservative for arbitrary functions: densities above the
  // bound are clamped and counted in Medium::violations.
  static MajorantGrid build(const std::function<double(const V3&)>& density, V3 lo, V3 hi, int nx, int ny, int nz,
                            int sub = 4, double margin = 1.25, int threads = 1) {
    MajorantGrid g;
    g.lo = lo;
    g.hi = hi;
    g.n[0] = nx; g.n[1] = ny; g.n[2] = nz;
    g.m.assign(size_t(nx) * ny * nz, 0.f);
    V3 cell = (hi - lo) / V3(nx, ny, nz);
    std::atomic<int> next{0};
    auto work = [&]() {
      for (int k; (k = next.fetch_add(1)) < nz;)
        for (int j = 0; j < ny; j++)
          for (int i = 0; i < nx; i++) {
            double mx = 0, mn = kInf;
            for (int c = 0; c <= sub; c++)
              for (int b = 0; b <= sub; b++)
                for (int a = 0; a <= sub; a++) {
                  V3 p = lo + cell * V3(i + double(a) / sub, j + double(b) / sub, k + double(c) / sub);
                  double d = density(p);
                  mx = std::max(mx, d);
                  mn = std::min(mn, d);
                }
            // Relative margin plus half the sampled spread (covers peaks between samples).
            g.m[(size_t(k) * ny + j) * nx + i] = float(mx * margin + 0.5 * (mx - mn));
          }
    };
    std::vector<std::thread> pool;
    for (int t = 1; t < threads; t++) pool.emplace_back(work);
    work();
    for (auto& t : pool) t.join();
    return g;
  }
  // Visits the cells crossed by r within [0, tmax]: f(t0, t1, bound) -> false stops.
  template <class Fn>
  void walk(const Ray& r, double tmax, Fn&& f) const {
    double t0 = 0, t1 = tmax;
    for (int k = 0; k < 3; k++) {
      double inv = 1.0 / r.d[k];
      double a = (lo[k] - r.o[k]) * inv, b = (hi[k] - r.o[k]) * inv;
      if (a > b) std::swap(a, b);
      if (std::isnan(a) || std::isnan(b)) { if (r.o[k] < lo[k] || r.o[k] > hi[k]) return; continue; }
      t0 = std::max(t0, a);
      t1 = std::min(t1, b);
    }
    if (t1 <= t0) return;
    V3 cs = (hi - lo) / V3(n[0], n[1], n[2]);
    V3 p = r.at(t0);
    int idx[3], step[3];
    double tNext[3], tDelta[3];
    for (int k = 0; k < 3; k++) {
      idx[k] = std::clamp(int((p[k] - lo[k]) / cs[k]), 0, n[k] - 1);
      if (r.d[k] > 0) {
        step[k] = 1;
        tNext[k] = t0 + (lo[k] + (idx[k] + 1) * cs[k] - p[k]) / r.d[k];
        tDelta[k] = cs[k] / r.d[k];
      } else if (r.d[k] < 0) {
        step[k] = -1;
        tNext[k] = t0 + (lo[k] + idx[k] * cs[k] - p[k]) / r.d[k];
        tDelta[k] = -cs[k] / r.d[k];
      } else {
        step[k] = 0;
        tNext[k] = kInf;
        tDelta[k] = kInf;
      }
    }
    double t = t0;
    while (t < t1) {
      int ax = tNext[0] < tNext[1] ? (tNext[0] < tNext[2] ? 0 : 2) : (tNext[1] < tNext[2] ? 1 : 2);
      double te = std::min(tNext[ax], t1);
      if (!f(t, te, double(at(idx[0], idx[1], idx[2])))) return;
      t = te;
      idx[ax] += step[ax];
      if (idx[ax] < 0 || idx[ax] >= n[ax]) return;
      tNext[ax] += tDelta[ax];
    }
  }
};

// Participating medium. Homogeneous if density is empty, otherwise
// coefficients are multiplied by density(p) in [0, majorant]. With a
// majorant grid, the bound is per cell and density outside the grid is zero.
struct Medium {
  V3 sigmaA = 0, sigmaS = 0;  // per metre
  double g = 0;
  std::function<double(const V3&)> density;
  std::function<double(const V3&)> gFn;  // optional spatially varying HG asymmetry
  double majorant = 1;
  MajorantGrid grid;
  std::shared_ptr<std::atomic<long>> violations = std::make_shared<std::atomic<long>>(0);
  bool homogeneous() const { return !density; }
  double gAt(const V3& p) const { return gFn ? gFn(p) : g; }
  double clampDensity(const V3& p, double bound) const {
    double d = density(p);
    if (d > bound) {
      violations->fetch_add(1, std::memory_order_relaxed);
      d = bound;
    }
    return d;
  }
};
struct Object {
  std::shared_ptr<Shape> shape;
  int material = 0;
  int mediumInside = -1, mediumOutside = -1;  // -1: vacuum / clear air
  double iorInside = 1, iorOutside = 1;
};
using EnvFn = std::function<V3(const V3& dir)>;
struct Sun {
  V3 dir = {0, 1, 0};   // towards the sun
  V3 irradiance = 0;    // at normal incidence, W/m^2-like units
  double angularRadius = 0.00465;
};
struct Scene {
  std::vector<Object> objects;
  std::vector<Material> materials;
  std::vector<Medium> media;
  EnvFn env;  // radiance arriving from direction dir (dir points away from scene)
  Sun sun;
  int cameraMedium = -1;
  int addMaterial(const Material& m) { materials.push_back(m); return int(materials.size()) - 1; }
  int addMedium(const Medium& m) { media.push_back(m); return int(media.size()) - 1; }
  int add(std::shared_ptr<Shape> s, int mat, int medIn = -1, int medOut = -1, double iorIn = 1,
          double iorOut = 1) {
    objects.push_back({std::move(s), mat, medIn, medOut, iorIn, iorOut});
    return int(objects.size()) - 1;
  }
  bool intersect(const Ray& r, double tmin, double tmax, Hit& h) const {
    bool any = false;
    for (size_t i = 0; i < objects.size(); i++) {
      Hit tmp;
      if (objects[i].shape->intersect(r, tmin, tmax, tmp)) {
        tmax = tmp.t;
        h = tmp;
        h.obj = int(i);
        any = true;
      }
    }
    return any;
  }
  V3 envAt(V3 d) const { return env ? env(d) : V3(0); }
};

// ------------------------------------------------------------------ media
// Majorants are inflated by 10%: with chromatic absorption a tight majorant
// leaves almost no null-collision mass in one channel, and the weighted delta
// tracking weights sigma_n,c / mean(sigma_n) then grow geometrically (fireflies).
constexpr double kMajorantSlack = 1.1;
// Transmittance along a segment inside one medium. Ratio tracking for
// heterogeneous media (unbiased, uses the rng).
inline V3 mediumTransmittance(const Medium& m, const Ray& r, double tmax, Rng& rng) {
  if (m.homogeneous()) return vexp(-(m.sigmaA + m.sigmaS) * tmax);
  V3 st = m.sigmaA + m.sigmaS;
  if (!m.grid.empty()) {
    V3 T = 1;
    m.grid.walk(r, tmax, [&](double t0, double t1, double bound) {
      double M = bound * maxc(st) * kMajorantSlack;
      if (M <= 0) return true;
      double t = t0;
      for (;;) {
        t -= std::log(1 - rng.uniform()) / M;
        if (t >= t1) return true;
        double d = m.clampDensity(r.at(t), bound);
        T *= V3(1) - st * (d / M);
        if (maxc(T) < 1e-6) { T = 0; return false; }
      }
    });
    return T;
  }
  double M = m.majorant * maxc(st) * kMajorantSlack;
  if (M <= 0) return 1;
  V3 T = 1;
  double t = 0;
  for (int i = 0; i < 100000; i++) {
    t -= std::log(1 - rng.uniform()) / M;
    if (t >= tmax) break;
    double d = m.clampDensity(r.at(t), m.majorant);
    T *= V3(1) - st * (d / M);
    if (maxc(T) < 1e-6) return 0;
  }
  return T;
}
// Samples a real scattering event in [0, tmax). Returns true and sets tOut if
// one occurred. Multiplies beta by the appropriate weight either way.
// Homogeneous media use hero-channel distance sampling with path-level
// spectral MIS (balance heuristic over the three channels): q holds the
// per-channel path pdfs, renormalised so that mean(q) == 1 and beta is the
// MIS-weighted throughput. Absorption is applied analytically.
inline bool sampleMedium(const Medium& m, const Ray& r, double tmax, Rng& rng, V3& beta,
                         double& tOut, int hero, V3& q) {
  if (m.homogeneous()) {
    V3 st = m.sigmaA + m.sigmaS;
    if (maxc(m.sigmaS) <= 0) {
      if (std::isfinite(tmax)) beta *= vexp(-st * tmax);
      else if (maxc(st) > 0) beta = 0;  // an unbounded absorbing medium
      return false;
    }
    double ss = m.sigmaS[hero];
    double t = ss > 0 ? -std::log(1 - rng.uniform()) / ss : kInf;
    V3 pdf;
    bool scattered = t < tmax;
    if (scattered) {
      pdf = m.sigmaS * vexp(-m.sigmaS * t);
      beta *= vexp(-st * t) * m.sigmaS;
      tOut = t;
    } else {
      if (!std::isfinite(tmax)) {
        beta = 0;
        return false;
      }
      pdf = vexp(-m.sigmaS * tmax);
      beta *= vexp(-st * tmax);
    }
    // beta_new = beta * f / mean(q * pdf) relative to mean(q) == 1.
    q *= pdf;
    double a = avg(q);
    if (!(a > 0)) {
      beta = 0;
      return false;
    }
    beta = beta / a;
    q = q / a;
    return scattered;
  }
  // Weighted delta tracking with mean-channel event probabilities.
  V3 st = m.sigmaA + m.sigmaS;
  if (!m.grid.empty()) {
    bool scattered = false;
    m.grid.walk(r, tmax, [&](double t0, double t1, double bound) {
      double M = bound * maxc(st) * kMajorantSlack;
      if (M <= 0) return true;
      double t = t0;
      for (;;) {
        t -= std::log(1 - rng.uniform()) / M;
        if (t >= t1) return true;
        double d = m.clampDensity(r.at(t), bound);
        V3 sa = m.sigmaA * d, ss = m.sigmaS * d, sn = V3(M) - sa - ss;
        double pa = avg(sa) / M, ps = avg(ss) / M, pn = avg(sn) / M;
        double u = rng.uniform() * (pa + ps + pn);
        if (u < pa) { beta = 0; return false; }
        if (u < pa + ps) {
          beta *= ss / (M * ps);
          tOut = t;
          scattered = true;
          return false;
        }
        beta *= sn / (M * pn);
        if (maxc(beta) <= 0) return false;
      }
    });
    return scattered;
  }
  double M = m.majorant * maxc(st) * kMajorantSlack;
  if (M <= 0) return false;
  double t = 0;
  for (int i = 0; i < 1000000; i++) {
    t -= std::log(1 - rng.uniform()) / M;
    if (t >= tmax) return false;
    double d = m.clampDensity(r.at(t), m.majorant);
    V3 sa = m.sigmaA * d, ss = m.sigmaS * d, sn = V3(M) - sa - ss;
    double pa = avg(sa) / M, ps = avg(ss) / M, pn = avg(sn) / M;
    double u = rng.uniform() * (pa + ps + pn);
    if (u < pa) {
      beta = 0;
      return false;
    }
    if (u < pa + ps) {
      beta *= ss / (M * ps);
      tOut = t;
      return true;
    }
    beta *= sn / (M * pn);
    if (maxc(beta) <= 0) return false;
  }
  return false;
}

// ------------------------------------------------------------------ integrator
struct Settings {
  int maxDepth = 64;
  int rrStart = 6;
  double eps = 1e-7;  // relative ray offset, scaled by distance below
};

// Transmittance from p towards direction d (infinite), passing through null
// boundaries only. Starts in medium med.
inline V3 shadowTransmittance(const Scene& sc, V3 p, V3 d, int med, Rng& rng, const Settings& st) {
  V3 T = 1;
  Ray r{p, d};
  for (int i = 0; i < 64; i++) {
    Hit h;
    bool hit = sc.intersect(r, 1e-9, kInf, h);
    if (med >= 0) {
      if (!hit && !(sc.media[med].homogeneous() && maxc(sc.media[med].sigmaA + sc.media[med].sigmaS) == 0))
        return 0;  // an unbounded absorbing medium never lets the sun through
      if (hit) T *= mediumTransmittance(sc.media[med], r, h.t, rng);
    }
    if (!hit) return T;
    const Object& o = sc.objects[h.obj];
    if (sc.materials[o.material].type != Mat::Null) return 0;
    bool front = dot(r.d, h.n) < 0;
    med = front ? o.mediumInside : o.mediumOutside;
    r.o = h.p + r.d * (st.eps * (1 + length(h.p)));
    if (maxc(T) <= 0) return 0;
  }
  return T;
}
inline V3 sampleSunDir(const Sun& s, Rng& rng, double& solidAngle) {
  double cosMax = std::cos(s.angularRadius);
  solidAngle = 2 * kPi * (1 - cosMax);
  double u1 = rng.uniform(), u2 = rng.uniform();
  double c = 1 - u1 * (1 - cosMax), sn = std::sqrt(std::max(0.0, 1 - c * c)), phi = 2 * kPi * u2;
  V3 t, b;
  basis(s.dir, t, b);
  return normalize(t * (sn * std::cos(phi)) + b * (sn * std::sin(phi)) + s.dir * c);
}

// Radiance along a camera ray starting in medium med.
inline V3 Li(const Scene& sc, Ray ray, int med, Rng& rng, const Settings& st = {}) {
  V3 L = 0, beta = 1, q = 1;
  int hero = std::min(2, int(rng.uniform() * 3));
  bool hasSun = maxc(sc.sun.irradiance) > 0;
  int bounces = 0;
  for (int step = 0; step < 4 * st.maxDepth + 64; step++) {
    Hit h;
    bool hit = sc.intersect(ray, 1e-9, kInf, h);
    double tHit = hit ? h.t : kInf;
#ifdef EBREF_TRACE
    std::printf("step %d med %d hit %d obj %d t %g beta %g %g %g L %g %g %g\n", step, med, int(hit), h.obj, tHit,
                beta.x, beta.y, beta.z, L.x, L.y, L.z);
#endif
    if (med >= 0) {
      double ts;
      if (sampleMedium(sc.media[med], ray, tHit, rng, beta, ts, hero, q)) {
        const Medium& m = sc.media[med];
        V3 p = ray.at(ts);
        if (hasSun) {
          double omega;
          V3 ld = sampleSunDir(sc.sun, rng, omega);
          V3 T = shadowTransmittance(sc, p, ld, med, rng, st);
          L += beta * T * sc.sun.irradiance * hgPhase(dot(ray.d, ld), m.gAt(p));
        }
        ray = {p, hgSample(ray.d, m.gAt(p), rng.uniform(), rng.uniform())};
        if (++bounces > st.maxDepth) break;
        if (bounces > st.rrStart && maxc(beta) < 1) {  // PBRT-style: never inflates weights above 1
          double q = maxc(beta);
          if (rng.uniform() >= q) break;
          beta = beta / q;
        }
        continue;
      }
      if (maxc(beta) <= 0) break;
    }
    if (!hit) {
      L += beta * sc.envAt(ray.d);
      break;
    }
    const Object& o = sc.objects[h.obj];
    const Material& mat = sc.materials[o.material];
    bool front = dot(ray.d, h.n) < 0;
    V3 n = front ? h.n : -h.n;  // faces the incoming ray
    double off = st.eps * (1 + length(h.p) + h.t);
    if (mat.type == Mat::Null) {
      med = front ? o.mediumInside : o.mediumOutside;
      ray.o = h.p + ray.d * off;
      continue;
    }
    if (mat.type == Mat::Emitter) {
      if (front) L += beta * mat.emissionAt(h.p, h.n);
      break;
    }
    if (++bounces > st.maxDepth) break;
    if (mat.type == Mat::Diffuse) {
      V3 a = mat.albedoAt(h.p, n);
      V3 p = h.p + n * off;
      if (hasSun) {
        double omega;
        V3 ld = sampleSunDir(sc.sun, rng, omega);
        double c = dot(ld, n);
        if (c > 0) {
          V3 T = shadowTransmittance(sc, p, ld, med, rng, st);
          L += beta * a * (1 / kPi) * T * sc.sun.irradiance * c;
        }
      }
      beta *= a;
      ray = {p, cosineHemisphere(n, rng.uniform(), rng.uniform())};
    } else if (mat.type == Mat::Mirror) {
      beta *= mat.albedoAt(h.p, n);
      ray = {h.p + n * off, reflect(ray.d, n)};
    } else {  // Dielectric
      double ni = front ? o.iorOutside : o.iorInside, nt = front ? o.iorInside : o.iorOutside;
      double eta = ni / nt, cosI = -dot(ray.d, n);
      double F = fresnelDielectric(cosI, eta);
      V3 td;
      if (rng.uniform() < F || !refractDir(ray.d, n, eta, td)) {
        ray = {h.p + n * off, reflect(ray.d, n)};
      } else {
        // Radiance is not rescaled by eta^2: the camera and the lights live in
        // media with the same index in every fixture here.
        ray = {h.p - n * off, td};
        med = front ? o.mediumInside : o.mediumOutside;
      }
    }
    if (bounces > st.rrStart && maxc(beta) < 1) {
      double q = maxc(beta);
      if (rng.uniform() >= q) break;
      beta = beta / q;
    }
  }
  return L;
}

// ------------------------------------------------------------------ camera
struct Camera {
  V3 eye = {0, 0, 0}, forward = {0, 0, 1}, up = {0, 1, 0};
  double tanHalfY = 0.4;  // tan(vertical fov / 2)
  Ray generate(double sx, double sy, int w, int h) const {  // sx, sy pixel coords
    V3 f = normalize(forward), r = normalize(cross(f, up)), u = cross(r, f);
    double aspect = double(w) / h;
    double nx = (2 * sx / w - 1) * tanHalfY * aspect, ny = (1 - 2 * sy / h) * tanHalfY;
    return {eye, normalize(f + r * nx + u * ny)};
  }
};

// Generic parallel pixel loop. fn(x, y) -> V3 must be thread safe.
inline Image parallelImage(int w, int h, int threads, const std::function<V3(int, int)>& fn) {
  Image im(w, h);
  threads = std::max(1, threads);
  std::atomic<int> row{0};
  auto work = [&]() {
    for (int y; (y = row.fetch_add(1)) < h;)
      for (int x = 0; x < w; x++) im.set(x, y, fn(x, y));
  };
  std::vector<std::thread> pool;
  for (int i = 1; i < threads; i++) pool.emplace_back(work);
  work();
  for (auto& t : pool) t.join();
  return im;
}

// Box-filtered render with stratified jitter (sqrt(spp) grid when square).
inline Image render(const Scene& sc, const Camera& cam, int w, int h, int spp, uint64_t seed,
                    int threads, const Settings& st = {}) {
  int g = int(std::lround(std::sqrt(double(spp))));
  bool strat = g * g == spp;
  return parallelImage(w, h, threads, [&](int x, int y) {
    V3 sum = 0;
    for (int s = 0; s < spp; s++) {
      Rng rng = pixelRng(seed, x, y, s);
      double jx = rng.uniform(), jy = rng.uniform();
      if (strat) jx = (s % g + jx) / g, jy = (s / g + jy) / g;
      Ray r = cam.generate(x + jx, y + jy, w, h);
      V3 c = Li(sc, r, sc.cameraMedium, rng, st);
      if (std::isfinite(c.x) && std::isfinite(c.y) && std::isfinite(c.z)) sum += c;
    }
    return sum / double(spp);
  });
}

}  // namespace ebref
