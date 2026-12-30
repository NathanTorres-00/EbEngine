// Lupine macro-shot sample-allocation fixture (CPU, deterministic).
//
// A procedural stand-in for the lupine shot: thin-lens camera (aperture 8 mm,
// lens scale 2.45, focus ~0.62 m) looking over in-focus stems, petals and dew
// at 0.5-0.75 m towards thin grass, stems and bright glints at 1.5-25 m. The
// image is a 512x288 crop of a 3840x2160 frame at native 4K pixel pitch, so
// the defocus blur (~37 px radius for the far field) and the width of thin
// features (a few px) have the 4K relationship that drives per-pixel variance.
//
// Like the engine (Lab/Renderer.swift:586-601) one "sample" is one full pass
// with one jitter and one lens position shared by every pixel; shading is a
// deterministic function of the hit, so variance comes only from the
// camera sample pattern. Methods:
//   uniform-engine  N: the engine's own pattern (stratified x jitter, golden
//                      ratio y jitter, sunflower lens disk sqrt(j/N))
//   uniform-prog    N: progressive pattern (Halton 2,3 jitter, R2-rotated
//                      sunflower lens with radius from a van der Corput index)
//                      whose prefixes stay well distributed
//   adaptive  N0,B   : N0 progressive passes everywhere, then per 8x8 tile
//                      sample doubling driven by the estimated error of the
//                      tile mean until B pixel-samples per pixel are spent;
//                      tiles use prefixes of one progressive sequence, so a
//                      GPU version needs max(n) passes with a stencil mask
//   layer  Nn,Nf     : near layer at full resolution with Nn samples, far
//                      layer (near geometry removed) at half resolution with
//                      Nf samples, composited with the near coverage
// Output: one line of JSON per configuration on stdout; PFM images in --out.
//
// Build: see Sampling/build.sh. Usage:
//   lupine_fixture --out DIR [--ref-spp 2048] [--threads 2] [--quick]
#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <functional>
#include <numeric>
#include <random>
#include <string>
#include <thread>
#include <vector>

struct V3 { double x, y, z; };
static V3 operator+(V3 a, V3 b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static V3 operator-(V3 a, V3 b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static V3 operator*(V3 a, double s) { return {a.x * s, a.y * s, a.z * s}; }
static V3 mul(V3 a, V3 b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
static double dot(V3 a, V3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static V3 norm(V3 a) { return a * (1.0 / std::sqrt(dot(a, a))); }
static V3 cross(V3 a, V3 b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }

// ------------------------------------------------------------------ scene
struct Prim {
  int kind;        // 0 vertical capped cylinder, 1 sphere
  double cx, cy, cz, r, y0, y1;
  V3 albedo;
  double emit;     // emissive glint (dew / sun sparkle)
  bool near;       // belongs to the near (in-focus) layer
};
struct Hit { double t; int prim; V3 n; bool ground; };

// Mutable so Sampling/lupine_v2.cpp can set the Forest lens and a focus pull;
// the defaults (and every v1 result) are unchanged.
static double FOCUS = 0.62, APERTURE = 0.008, SCALE = 2.45;
static const int FW = 3840, FH = 2160;           // full frame
static const int CW = 512, CH = 288;             // crop size
static const int CX0 = 1536, CY0 = 1000;         // crop origin in the full frame
static const double GROUND = -0.39;
static const V3 SUN = {-0.45, 0.62, 0.64};

struct Grid {
  double x0 = -12, z0 = 0.3, cell = 0.08;
  int nx = 300, nz = 320;
  std::vector<std::vector<int>> cells;
  void build(const std::vector<Prim> &p) {
    cells.assign(size_t(nx) * nz, {});
    for (int i = 0; i < int(p.size()); i++) {
      int a = int(std::floor((p[i].cx - p[i].r - x0) / cell)), b = int(std::floor((p[i].cx + p[i].r - x0) / cell));
      int c = int(std::floor((p[i].cz - p[i].r - z0) / cell)), d = int(std::floor((p[i].cz + p[i].r - z0) / cell));
      for (int x = std::max(0, a); x <= std::min(nx - 1, b); x++)
        for (int z = std::max(0, c); z <= std::min(nz - 1, d); z++) cells[size_t(z) * nx + x].push_back(i);
    }
  }
};

struct Scene {
  std::vector<Prim> prims;
  Grid grid;
  explicit Scene(uint32_t seed) {
    std::mt19937 rng(seed);
    auto u = [&]() { return std::uniform_real_distribution<double>(0, 1)(rng); };
    // Foreground lupine: stems with petal clusters and dew, in focus.
    for (int s = 0; s < 9; s++) {
      double x = -0.11 + 0.035 * s + 0.01 * u(), z = 0.55 + 0.17 * u();
      double top = -0.02 + 0.12 * u();
      prims.push_back({0, x, 0, z, 0.0016 + 0.001 * u(), GROUND, top, {0.06, 0.11, 0.03}, 0, true});
      for (int k = 0; k < 26; k++) {
        double a = 6.2832 * u(), h = top - 0.11 * u(), rr = 0.006 + 0.004 * u();
        prims.push_back({1, x + rr * std::cos(a), h, z + rr * std::sin(a), 0.0035 + 0.002 * u(), 0, 0,
                         {0.21 + 0.1 * u(), 0.12, 0.46}, 0, true});
        if (u() < 0.25)
          prims.push_back({1, x + 1.6 * rr * std::cos(a), h + 0.003, z + 1.6 * rr * std::sin(a), 0.0007, 0, 0,
                           {1, 1, 1}, 40, true});
      }
    }
    // Mid and far field: thin grass, stems and glints out to 25 m.
    for (int i = 0; i < 9000; i++) {
      double z = 1.2 + 24 * u() * u(), x = (u() - 0.5) * (0.9 * z + 1.0);
      double h = GROUND + (0.15 + 0.65 * u()) * (1 + 0.04 * z);
      double r = 0.0012 + 0.0025 * u() + 0.0004 * z;
      V3 g = {0.05 + 0.05 * u(), 0.10 + 0.12 * u(), 0.02 + 0.03 * u()};
      prims.push_back({0, x, 0, z, r, GROUND, h, g, 0, false});
      if (u() < 0.04)
        prims.push_back({1, x + 0.004, h - 0.01 * u(), z, 0.0012 + 0.0003 * z, 0, 0, {1, 1, 1}, 10 + 15 * u(), false});
      if (u() < 0.12)
        prims.push_back({1, x, h, z, 0.006 + 0.002 * z, 0, 0, {0.18, 0.10, 0.40}, 0, false});
    }
    grid.build(prims);
  }
  static double sphere(V3 o, V3 d, const Prim &p, V3 &n) {
    V3 c = {p.cx, p.cy, p.cz}, oc = o - c;
    double b = dot(oc, d), cc = dot(oc, oc) - p.r * p.r, disc = b * b - cc;
    if (disc < 0) return -1;
    double t = -b - std::sqrt(disc);
    if (t < 1e-6) return -1;
    n = norm(o + d * t - c);
    return t;
  }
  static double cylinder(V3 o, V3 d, const Prim &p, V3 &n) {
    double ox = o.x - p.cx, oz = o.z - p.cz;
    double a = d.x * d.x + d.z * d.z, b = ox * d.x + oz * d.z, c = ox * ox + oz * oz - p.r * p.r;
    if (a < 1e-12) return -1;
    double disc = b * b - a * c;
    if (disc < 0) return -1;
    double t = (-b - std::sqrt(disc)) / a;
    if (t < 1e-6) return -1;
    double y = o.y + d.y * t;
    if (y < p.y0 || y > p.y1) return -1;
    n = norm(V3{ox + d.x * t, 0, oz + d.z * t});
    return t;
  }
  // 2D DDA over the xz grid; `skipNear` removes the near layer.
  Hit trace(V3 o, V3 d, bool skipNear) const {
    Hit best{1e30, -1, {0, 1, 0}, false};
    if (d.y < -1e-9) {
      double t = (GROUND - o.y) / d.y;
      if (t > 0) best = {t, -1, {0, 1, 0}, true};
    }
    double gx = (o.x - grid.x0) / grid.cell, gz = (o.z - grid.z0) / grid.cell;
    int ix = int(std::floor(gx)), iz = int(std::floor(gz));
    double dx = d.x / grid.cell, dz = d.z / grid.cell;
    int sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
    double tdx = std::fabs(dx) > 1e-12 ? 1 / std::fabs(dx) : 1e30, tdz = std::fabs(dz) > 1e-12 ? 1 / std::fabs(dz) : 1e30;
    double tx = std::fabs(dx) > 1e-12 ? ((sx > 0 ? ix + 1 - gx : gx - ix)) * tdx : 1e30;
    double tz = std::fabs(dz) > 1e-12 ? ((sz > 0 ? iz + 1 - gz : gz - iz)) * tdz : 1e30;
    double tcell = 0;
    for (int step = 0; step < 4000; step++) {
      if (ix >= 0 && ix < grid.nx && iz >= 0 && iz < grid.nz) {
        for (int i : grid.cells[size_t(iz) * grid.nx + ix]) {
          const Prim &p = prims[i];
          if (skipNear && p.near) continue;
          V3 n;
          double t = p.kind == 0 ? cylinder(o, d, p, n) : sphere(o, d, p, n);
          if (t > 0 && t < best.t) best = {t, i, n, false};
        }
      } else if ((ix < 0 && sx < 0) || (ix >= grid.nx && sx > 0) || (iz < 0 && sz < 0) || (iz >= grid.nz && sz > 0)) {
        break;
      }
      double next = std::min(tx, tz);
      if (best.t <= next) break;  // nearest hit lies within cells already visited
      tcell = next;
      if (tx < tz) { tx += tdx; ix += sx; } else { tz += tdz; iz += sz; }
    }
    (void)tcell;
    return best;
  }
  V3 shade(V3 o, V3 d, const Hit &h) const {
    V3 L = norm(SUN);
    if (h.t >= 1e29) {
      double up = std::max(0.0, d.y);
      return V3{0.55, 0.70, 0.95} * (0.6 + 0.8 * up) + V3{3, 2.6, 2} * std::pow(std::max(0.0, dot(d, L)), 400);
    }
    V3 p = o + d * h.t, n = h.n;
    if (dot(n, d) > 0) n = n * -1;
    if (h.ground) {
      double c = 0.5 + 0.5 * std::sin(p.x * 37) * std::sin(p.z * 29);
      V3 a = V3{0.07, 0.09, 0.03} * (0.6 + 0.8 * c);
      return mul(a, V3{1.0, 0.95, 0.85} * (2.4 * std::max(0.0, dot(n, L))) + V3{0.25, 0.3, 0.38});
    }
    const Prim &q = prims[h.prim];
    if (q.emit > 0) return V3{q.emit, q.emit * 0.95, q.emit * 0.85};
    V3 lit = V3{1.0, 0.95, 0.85} * (2.4 * std::max(0.0, dot(n, L))) + V3{0.25, 0.3, 0.38};
    double back = 0.6 * std::max(0.0, -dot(n, L));  // thin-leaf transmission
    V3 R = d - n * (2 * dot(d, n));
    double spec = 2.0 * std::pow(std::max(0.0, dot(R, L)), 60);
    return mul(q.albedo, lit + V3{back, back * 1.1, back * 0.5}) + V3{spec, spec, spec};
  }
};

// ---------------------------------------------------------------- camera
struct Camera { V3 eye, fwd, right, up; };
static Camera camera() {
  Camera c;
  c.eye = {0, 0, 0};
  c.fwd = norm(V3{0.02, 0.07, 1});
  c.right = norm(cross(V3{0, 1, 0}, c.fwd));
  c.up = cross(c.fwd, c.right);
  return c;
}
struct CamSample { double jx, jy, lx, ly; };  // jitter in pixels, lens offset in metres

// The engine's pattern for pass i of n (Renderer.swift:586-601).
static CamSample engineSample(int i, int n) {
  double j = i + 0.5;
  double jx = (2 * j / n - 1) * 0.5, jy = (2 * std::fmod(j * 0.618034, 1.0) - 1) * 0.5;
  double theta = j * 2.399963 + 0.32 * std::sin(j * 17.93), radius = APERTURE * std::sqrt(j / n);
  return {jx, jy, std::cos(theta) * radius, std::sin(theta) * radius};
}
// Same lens spiral as the engine, but the pixel jitter decorrelated from it.
// In engineSample() x jitter is monotone in j like the lens radius, and the y
// jitter frac(0.618 j) equals 1 - (lens angle / 2 pi) up to the small wobble:
// the four sample dimensions collapse onto a 2D set. Variant "r2" takes the
// jitter from the R2 sequence (plastic-number constants); "perm" permutes the
// stratified x jitter by a coprime stride and uses frac(0.7549 j) for y.
static CamSample engineDecorrelated(int i, int n, bool r2) {
  CamSample s = engineSample(i, n);
  double j = i + 0.5;
  if (r2) {
    s.jx = std::fmod(0.5 + j * 0.7548776662466927, 1.0) - 0.5;
    s.jy = std::fmod(0.5 + j * 0.5698402909980532, 1.0) - 0.5;
  } else {
    int a = int(std::lround(0.618034 * n));
    while (std::gcd(a, n) != 1) a++;
    int k = int((long(i) * a) % n);
    s.jx = (2 * (k + 0.5) / n - 1) * 0.5;
    s.jy = std::fmod(j * 0.7548776662466927, 1.0) - 0.5;
  }
  return s;
}
static double radical(uint32_t i, uint32_t b) {
  double f = 1, r = 0;
  while (i) { f /= b; r += f * (i % b); i /= b; }
  return r;
}
// Progressive: every prefix is well spread. Jitter Halton(2,3); lens radius
// from base-5 van der Corput (area-uniform), angle from base 7 plus golden turn.
static CamSample progSample(int i) {
  double jx = radical(i + 1, 2) - 0.5, jy = radical(i + 1, 3) - 0.5;
  double radius = APERTURE * std::sqrt(radical(i + 1, 5));
  double theta = 6.283185307 * radical(i + 1, 7) + i * 2.399963;
  return {jx, jy, std::cos(theta) * radius, std::sin(theta) * radius};
}
static void primaryRay(const Camera &c, int fx, int fy, const CamSample &s, double scaleFactor, V3 &o, V3 &d) {
  double aspect = double(FW) / FH;
  double nx = ((fx + 0.5 + s.jx * scaleFactor) / FW) * 2 - 1, ny = 1 - ((fy + 0.5 + s.jy * scaleFactor) / FH) * 2;
  V3 dir = norm(c.fwd + c.right * (nx * aspect / SCALE) + c.up * (ny / SCALE));
  V3 focal = c.eye + dir * (FOCUS / dot(dir, c.fwd));
  o = c.eye + c.right * s.lx + c.up * s.ly;
  d = norm(focal - o);
}

// --------------------------------------------------------------- images
struct Image {
  int w, h;
  std::vector<double> rgb;
  Image(int w_ = CW, int h_ = CH) : w(w_), h(h_), rgb(size_t(w_) * h_ * 3, 0) {}
  double *at(int x, int y) { return &rgb[(size_t(y) * w + x) * 3]; }
  const double *at(int x, int y) const { return &rgb[(size_t(y) * w + x) * 3]; }
};
static void writePFM(const std::string &path, const Image &im) {
  FILE *f = fopen(path.c_str(), "wb");
  if (!f) return;
  fprintf(f, "PF\n%d %d\n-1.0\n", im.w, im.h);
  std::vector<float> row(size_t(im.w) * 3);
  for (int y = im.h - 1; y >= 0; y--) {
    for (int x = 0; x < im.w * 3; x++) row[x] = float(im.rgb[size_t(y) * im.w * 3 + x]);
    fwrite(row.data(), 4, row.size(), f);
  }
  fclose(f);
}

static int THREADS = 2;
static void parallelRows(int h, const std::function<void(int)> &fn) {
  std::atomic<int> next{0};
  std::vector<std::thread> pool;
  for (int t = 0; t < THREADS; t++)
    pool.emplace_back([&] { for (int y; (y = next++) < h;) fn(y); });
  for (auto &t : pool) t.join();
}

static const Scene *SCENE = nullptr;
static Camera CAM;
static V3 radiance(int fx, int fy, const CamSample &s, bool skipNear = false, double scale = 1, bool *nearHit = nullptr) {
  V3 o, d;
  primaryRay(CAM, fx, fy, s, scale, o, d);
  Hit h = SCENE->trace(o, d, skipNear);
  if (nearHit) *nearHit = h.prim >= 0 && SCENE->prims[h.prim].near;
  return SCENE->shade(o, d, h);
}

// Accumulates `count` samples of `gen` into pixel (x,y) of a crop image.
static V3 pixelMean(int x, int y, int first, int count, const std::function<CamSample(int)> &gen) {
  V3 sum{0, 0, 0};
  for (int i = first; i < first + count; i++) sum = sum + radiance(CX0 + x, CY0 + y, gen(i));
  return sum * (1.0 / count);
}

// pattern: 0 engine, 1 progressive, 2 engine lens + R2 jitter, 3 engine lens + permuted jitter
static Image uniform(int n, int pattern) {
  Image im;
  parallelRows(CH, [&](int y) {
    for (int x = 0; x < CW; x++) {
      V3 m = pixelMean(x, y, 0, n, [&](int i) {
        return pattern == 0 ? engineSample(i, n) : pattern == 1 ? progSample(i) : engineDecorrelated(i, n, pattern == 2);
      });
      double *p = im.at(x, y);
      p[0] = m.x; p[1] = m.y; p[2] = m.z;
    }
  });
  return im;
}

// Reference: independent random camera samples (stratified lens and pixel
// grid), two halves kept separately to measure the reference's own noise.
static Image reference(int spp, uint32_t seed, Image *halfA, Image *halfB) {
  Image im, a, b;
  int side = int(std::sqrt(double(spp)));
  parallelRows(CH, [&](int y) {
    std::mt19937 rng(seed * 7919u + uint32_t(y));
    std::uniform_real_distribution<double> U(0, 1);
    for (int x = 0; x < CW; x++) {
      V3 sa{0, 0, 0}, sb{0, 0, 0};
      for (int k = 0; k < spp; k++) {
        int sxk = k % side, syk = (k / side) % side;
        double r = APERTURE * std::sqrt((sxk + U(rng)) / side), th = 6.283185307 * (syk + U(rng)) / side;
        CamSample s{U(rng) - 0.5, U(rng) - 0.5, r * std::cos(th), r * std::sin(th)};
        V3 v = radiance(CX0 + x, CY0 + y, s);
        if (k & 1) sb = sb + v; else sa = sa + v;
      }
      double *p = im.at(x, y), *pa = a.at(x, y), *pb = b.at(x, y);
      V3 m = (sa + sb) * (1.0 / spp);
      p[0] = m.x; p[1] = m.y; p[2] = m.z;
      V3 ma = sa * (2.0 / spp), mb = sb * (2.0 / spp);
      pa[0] = ma.x; pa[1] = ma.y; pa[2] = ma.z;
      pb[0] = mb.x; pb[1] = mb.y; pb[2] = mb.z;
    }
  });
  if (halfA) *halfA = a;
  if (halfB) *halfB = b;
  return im;
}

// Adaptive: N0 progressive passes everywhere; per 8x8 tile, estimate the
// standard error of the tile mean in tonemapped space from per-pixel sample
// variance, then double the tile with the largest error-reduction per added
// sample until the average budget B is spent. Pixels in a tile with n samples
// use progressive passes 0..n-1.
struct AdaptiveResult { Image img; double effSpp; int passes; std::vector<int> tileSamples; };
static double tm(double v) { return v / (1 + v); }
static AdaptiveResult adaptive(int n0, double budget, int nmax) {  // nmax caps passes (vertex work)
  const int T = 8, tx = CW / T, ty = CH / T;
  std::vector<double> err(size_t(tx) * ty, 0);
  Image im;
  std::vector<V3> sum(size_t(CW) * CH, V3{0, 0, 0});
  std::vector<double> sq(size_t(CW) * CH, 0);
  parallelRows(CH, [&](int y) {
    for (int x = 0; x < CW; x++) {
      V3 s{0, 0, 0};
      double q = 0, m1 = 0;
      for (int i = 0; i < n0; i++) {
        V3 v = radiance(CX0 + x, CY0 + y, progSample(i));
        s = s + v;
        double l = tm(0.2126 * v.x + 0.7152 * v.y + 0.0722 * v.z);
        m1 += l; q += l * l;
      }
      sum[size_t(y) * CW + x] = s;
      double mean = m1 / n0, var = std::max(0.0, q / n0 - mean * mean) * n0 / std::max(1, n0 - 1);
      sq[size_t(y) * CW + x] = var;
    }
  });
  std::vector<double> tvar(size_t(tx) * ty, 0);
  for (int y = 0; y < CH; y++)
    for (int x = 0; x < CW; x++) tvar[size_t(y / T) * tx + x / T] += sq[size_t(y) * CW + x] / (T * T);
  std::vector<int> n(size_t(tx) * ty, n0);
  double spent = n0;
  // Expected per-pixel squared error of a tile ~ var / n. Doubling n halves it,
  // for a cost of n extra samples on T*T pixels. Greedy by gain per cost.
  while (true) {
    int best = -1;
    double gain = 0;
    for (size_t t = 0; t < n.size(); t++) {
      if (n[t] * 2 > nmax) continue;
      double g = (tvar[t] / n[t] - tvar[t] / (2 * n[t])) / n[t];
      if (g > gain) { gain = g; best = int(t); }
    }
    double add = best < 0 ? 0 : double(n[best]) / (tx * ty);
    if (best < 0 || spent + add > budget + 1e-9) break;
    spent += add;
    n[best] *= 2;
  }
  parallelRows(CH, [&](int y) {
    for (int x = 0; x < CW; x++) {
      int k = n[size_t(y / T) * tx + x / T];
      V3 s = sum[size_t(y) * CW + x];
      for (int i = n0; i < k; i++) s = s + radiance(CX0 + x, CY0 + y, progSample(i));
      V3 m = s * (1.0 / k);
      double *p = im.at(x, y);
      p[0] = m.x; p[1] = m.y; p[2] = m.z;
    }
  });
  int passes = *std::max_element(n.begin(), n.end());
  return {im, spent, passes, n};
}

// Layered defocus: near layer at full resolution (alpha = near coverage over
// samples), far layer with near geometry removed at half resolution
// (bilinear upsample), composite C = near + (1 - alpha) * far.
struct LayerResult { Image img; double fragmentCost; };
static LayerResult layered(int nNear, int nFar) {
  Image nearC, farHalf(CW / 2, CH / 2);
  std::vector<double> alpha(size_t(CW) * CH, 0);
  parallelRows(CH, [&](int y) {
    for (int x = 0; x < CW; x++) {
      V3 s{0, 0, 0};
      int hits = 0;
      for (int i = 0; i < nNear; i++) {
        bool nh = false;
        V3 v = radiance(CX0 + x, CY0 + y, engineSample(i, nNear), false, 1, &nh);
        if (nh) { s = s + v; hits++; }
      }
      double *p = nearC.at(x, y);
      V3 m = s * (1.0 / nNear);
      p[0] = m.x; p[1] = m.y; p[2] = m.z;
      alpha[size_t(y) * CW + x] = double(hits) / nNear;
    }
  });
  parallelRows(CH / 2, [&](int y) {
    for (int x = 0; x < CW / 2; x++) {
      V3 s{0, 0, 0};
      // Half-resolution pixel centre at full-res (2x+0.5, 2y+0.5); jitter spans two pixels.
      for (int i = 0; i < nFar; i++) {
        CamSample c = engineSample(i, nFar);
        CamSample c2{c.jx * 2 + 0.5, c.jy * 2 + 0.5, c.lx, c.ly};
        s = s + radiance(CX0 + 2 * x, CY0 + 2 * y, c2, true);
      }
      double *p = farHalf.at(x, y);
      V3 m = s * (1.0 / nFar);
      p[0] = m.x; p[1] = m.y; p[2] = m.z;
    }
  });
  Image out;
  for (int y = 0; y < CH; y++)
    for (int x = 0; x < CW; x++) {
      double fx = std::clamp((x - 0.5) / 2.0, 0.0, CW / 2 - 1.0), fy = std::clamp((y - 0.5) / 2.0, 0.0, CH / 2 - 1.0);
      int x0 = int(fx), y0 = int(fy), x1 = std::min(x0 + 1, CW / 2 - 1), y1 = std::min(y0 + 1, CH / 2 - 1);
      double ax = fx - x0, ay = fy - y0, a = alpha[size_t(y) * CW + x];
      for (int c = 0; c < 3; c++) {
        double f = (1 - ay) * ((1 - ax) * farHalf.at(x0, y0)[c] + ax * farHalf.at(x1, y0)[c]) +
                   ay * ((1 - ax) * farHalf.at(x0, y1)[c] + ax * farHalf.at(x1, y1)[c]);
        out.at(x, y)[c] = nearC.at(x, y)[c] + (1 - a) * f;
      }
    }
  return {out, nNear + nFar / 4.0};
}

// ---------------------------------------------------------------- metrics
struct Err { double rmse, rel, psnrTm, maxTm, p999Tm; };
static Err compare(const Image &a, const Image &ref) {
  double se = 0, rel = 0, mx = 0;
  std::vector<double> e;
  e.reserve(a.rgb.size());
  for (size_t i = 0; i < a.rgb.size(); i++) {
    double d = a.rgb[i] - ref.rgb[i];
    se += d * d;
    rel += d * d / (ref.rgb[i] * ref.rgb[i] + 1e-2);
    double t = std::fabs(tm(a.rgb[i]) - tm(ref.rgb[i]));
    e.push_back(t);
    mx = std::max(mx, t);
  }
  double n = double(a.rgb.size());
  double mseTm = 0;
  for (double t : e) mseTm += t * t;
  mseTm /= n;
  std::nth_element(e.begin(), e.begin() + size_t(0.999 * (e.size() - 1)), e.end());
  return {std::sqrt(se / n), rel / n, 10 * std::log10(1.0 / std::max(mseTm, 1e-20)), mx, e[size_t(0.999 * (e.size() - 1))]};
}

static double now() { return std::chrono::duration<double>(std::chrono::steady_clock::now().time_since_epoch()).count(); }

#ifndef FIXTURE_NO_MAIN
int main(int argc, char **argv) {
  std::string out = "out";
  int refSpp = 2048;
  bool quick = false;
  for (int i = 1; i < argc; i++) {
    if (!strcmp(argv[i], "--out") && i + 1 < argc) out = argv[++i];
    else if (!strcmp(argv[i], "--ref-spp") && i + 1 < argc) refSpp = atoi(argv[++i]);
    else if (!strcmp(argv[i], "--threads") && i + 1 < argc) THREADS = std::max(1, atoi(argv[++i]));
    else if (!strcmp(argv[i], "--quick")) quick = true;
  }
  Scene scene(20261230u);
  SCENE = &scene;
  CAM = camera();
  double t0 = now();
  Image halfA, halfB;
  Image ref = reference(refSpp, 1u, &halfA, &halfB);
  Err self = compare(halfA, halfB);
  writePFM(out + "/reference.pfm", ref);
  writePFM(out + "/reference-halfA.pfm", halfA);
  printf("{\"kind\":\"reference\",\"spp\":%d,\"seconds\":%.2f,\"halves_rmse\":%.6g,\"halves_psnr_tm\":%.3f,\"prims\":%zu}\n",
         refSpp, now() - t0, self.rmse, self.psnrTm, scene.prims.size());
  fflush(stdout);
  auto emit = [&](const char *method, const char *params, double eff, int passes, const Image &im, double secs) {
    Err e = compare(im, ref);
    printf("{\"kind\":\"result\",\"method\":\"%s\",\"params\":\"%s\",\"effective_spp\":%.4f,\"passes\":%d,"
           "\"rmse\":%.6g,\"relmse\":%.6g,\"psnr_tm\":%.3f,\"max_tm\":%.5f,\"p999_tm\":%.5f,\"cpu_s\":%.2f}\n",
           method, params, eff, passes, e.rmse, e.rel, e.psnrTm, e.maxTm, e.p999Tm, secs);
    fflush(stdout);
  };
  std::vector<int> counts = quick ? std::vector<int>{8, 22, 44} : std::vector<int>{8, 11, 16, 22, 32, 44, 64, 88};
  for (int n : counts) {
    double t = now();
    Image im = uniform(n, 0);
    emit("uniform-engine", std::to_string(n).c_str(), n, n, im, now() - t);
    if (n == 44 || n == 22) writePFM(out + "/uniform-engine-" + std::to_string(n) + ".pfm", im);
    t = now();
    Image ip = uniform(n, 1);
    emit("uniform-prog", std::to_string(n).c_str(), n, n, ip, now() - t);
    t = now();
    Image ir = uniform(n, 2);
    emit("uniform-engine-r2", std::to_string(n).c_str(), n, n, ir, now() - t);
    if (n == 22 || n == 44) writePFM(out + "/uniform-engine-r2-" + std::to_string(n) + ".pfm", ir);
    t = now();
    Image iq = uniform(n, 3);
    emit("uniform-engine-perm", std::to_string(n).c_str(), n, n, iq, now() - t);
  }
  struct Ad { int n0; double budget; int nmax; };
  std::vector<Ad> ad = quick ? std::vector<Ad>{{8, 22, 64}}
                             : std::vector<Ad>{{8, 12, 64}, {8, 16, 64}, {8, 22, 64}, {8, 28, 64}, {8, 33, 64},
                                               {11, 22, 88}, {11, 33, 88}, {16, 33, 64}, {16, 44, 64},
                                               {8, 22, 128}, {8, 33, 128}};
  for (auto [n0, b, nmax] : ad) {
    double t = now();
    AdaptiveResult r = adaptive(n0, b, nmax);
    char p[64];
    snprintf(p, sizeof p, "n0=%d,budget=%.0f,nmax=%d", n0, b, nmax);
    emit("adaptive", p, r.effSpp, r.passes, r.img, now() - t);
    if (n0 == 8 && int(b) == 22 && nmax == 64) {
      writePFM(out + "/adaptive-8-22.pfm", r.img);
      Image map;
      for (int y = 0; y < CH; y++)
        for (int x = 0; x < CW; x++) {
          double v = std::log2(double(r.tileSamples[size_t(y / 8) * (CW / 8) + x / 8])) / 8.0;
          map.at(x, y)[0] = map.at(x, y)[1] = map.at(x, y)[2] = v;
        }
      writePFM(out + "/adaptive-8-22-samples.pfm", map);
    }
  }
  std::vector<std::pair<int, int>> ly = quick ? std::vector<std::pair<int, int>>{{22, 44}}
                                              : std::vector<std::pair<int, int>>{{16, 44}, {22, 44}, {22, 88}, {32, 64}, {44, 44}, {44, 88}};
  for (auto [nn, nf] : ly) {
    double t = now();
    LayerResult r = layered(nn, nf);
    char p[64];
    snprintf(p, sizeof p, "near=%d,far=%d", nn, nf);
    emit("layer", p, r.fragmentCost, nn + nf, r.img, now() - t);
    if (nn == 22 && nf == 88) writePFM(out + "/layer-22-88.pfm", r.img);
  }
  return 0;
}
#endif  // FIXTURE_NO_MAIN
