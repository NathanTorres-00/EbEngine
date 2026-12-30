// Reference render of a physically motivated aerated waterfall sheet with the
// ebref path tracer: heterogeneous participating medium (bubble clouds inside
// the falling water, detached packets, spray and impact mist), sun next-event
// estimation through the medium, River Valley sky as the environment, and the
// same cliff/pool backdrop and camera as the CPU port of the current look.
//
// Usage: falls_ref <out-prefix> [spp] [threads] [width height]
#include <chrono>
#include <cstdlib>
#include "ebref.h"
#include "falls_common.h"

using namespace ebref;

static const double SIGMA0 = 400.0;  // density unit: scattering coefficient per metre
static double gTime = kFrame / 24.0;
static uint64_t gSeed = std::getenv("EB_SEED") ? std::strtoull(std::getenv("EB_SEED"), nullptr, 10) : 2027;

struct Parts { double sheet, packets, spray; };
// Sheet coordinates of p: fall age, birth time, signed normal offset and half thickness.
static bool sheetCoords(V3 p, double& age, double& birth, double& n, double& h) {
  if (p.y < 0 || p.x < 4.9 || p.x > 9.1) return false;
  double x = p.x;
  if (p.y > sheet::lip(x) + .05) return false;
  age = sheet::ageAt(x, p.y);
  birth = gTime - age;
  double zc = sheet::launchZ(x) - age * sheet::speed(x, birth);
  double vy = .44 + 9.81 * age, vz = sheet::speed(x, birth);
  n = (p.z - zc) * vy / std::sqrt(vy * vy + vz * vz);
  h = .5 * sheet::envelope(x, birth, age);
  return true;
}
static Parts parts(V3 p) {
  Parts r{0, 0, 0};
  double age, birth, n, h;
  if (sheetCoords(p, age, birth, n, h)) {
    double alpha = sheet::voids(p.x, age), sig = sheet::sigmaBubbles(alpha) / SIGMA0;
    double conn = sheet::coverage(p.x, birth, age);
    double u = n / h;
    if (std::fabs(u) < 1) r.sheet = sig * conn * std::sqrt(1 - u * u);
    // Detached packets: the broken-up water, spread over 2.5x the envelope.
    double up = n / (2.5 * h);
    if (std::fabs(up) < 1 && age > .2) r.packets = .25 * sig * (1 - conn) * (1 - up * up) * sheet::ss(.2, .45, age);
    // Spray around the lower sheet and the banks (droplets, 4/m at the sheet face).
    double fringe = std::max(sheet::ss(.35, .85, age), .6 * (1 - sheet::banks(p.x)));
    r.spray = 4.0 / SIGMA0 * fringe * std::exp(-std::fabs(n) / .22);
  }
  // Impact mist rising from the plunge zone.
  double zi = sheet::launchZ(p.x) - .82 * sheet::speed(p.x, gTime - .82);
  double dz = p.z - zi;
  if (p.x > 5.0 && p.x < 9.0 && p.y < 1.4)
    r.spray += 6.0 / SIGMA0 * std::exp(-p.y / .35) * std::exp(-dz * dz / (2 * .45 * .45)) * sheet::banks(p.x + 0.0);
  return r;
}
[[maybe_unused]] static double density(const V3& p) {
  Parts q = parts(p);
  return q.sheet + q.packets + q.spray;
}
// Smooth upper bound of the analytic density (kept for tests of the field): no breakup noise,
// thickness dilated by 9 cm (more than a 5 cm cell diagonal over 2).
[[maybe_unused]] static double bound(const V3& p) {
  double b = 0, age, birth, n, h;
  if (sheetCoords(p, age, birth, n, h)) {
    double sig = sheet::sigmaBubbles(sheet::voids(p.x, age)) / SIGMA0;
    if (std::fabs(n) < 2.5 * h + .09) b += sig;
    double fringe = std::max(sheet::ss(.35, .85, age), .6 * (1 - sheet::banks(p.x)));
    b += 4.0 / SIGMA0 * fringe * std::exp(-std::max(0.0, std::fabs(n) - .09) / .22);
  }
  if (p.x > 4.9 && p.x < 9.1 && p.y < 1.5) b += 6.0 / SIGMA0 * std::exp(-std::max(0.0, p.y - .1) / .35);
  return b;
}
[[maybe_unused]] static double phaseG(const V3& p) {
  Parts q = parts(p);
  double s = q.sheet + q.packets + q.spray;
  // Bubble clouds in water scatter forward (g ~ .85 for large bubbles, reduced by
  // multiple-interface paths); droplets in air g ~ .8 (large-particle Mie).
  return s > 0 ? (.85 * (q.sheet + q.packets) + .8 * q.spray) / s : .85;
}

// The analytic field costs ~0.5 us per lookup; the reference renders from a
// 2 cm voxelisation (trilinear), which bounds the majorant grid exactly.
struct Voxels {
  V3 lo, hi, cell;
  int n[3];
  std::vector<float> d, g;
  void build(V3 L, V3 Hh, double h, int threads) {
    lo = L;
    hi = Hh;
    for (int k = 0; k < 3; k++) n[k] = int(std::ceil((hi[k] - lo[k]) / h)) + 1;
    cell = V3(h);
    d.assign(size_t(n[0]) * n[1] * n[2], 0.f);
    g.assign(d.size(), .85f);
    std::atomic<int> next{0};
    auto work = [&]() {
      for (int k; (k = next.fetch_add(1)) < n[2];)
        for (int j = 0; j < n[1]; j++)
          for (int i = 0; i < n[0]; i++) {
            V3 p = lo + V3(i, j, k) * h;
            Parts q = parts(p);
            double s = q.sheet + q.packets + q.spray;
            size_t id = (size_t(k) * n[1] + j) * n[0] + i;
            d[id] = float(s);
            g[id] = float(s > 0 ? (.85 * (q.sheet + q.packets) + .8 * q.spray) / s : .85);
          }
    };
    std::vector<std::thread> pool;
    for (int t = 1; t < threads; t++) pool.emplace_back(work);
    work();
    for (auto& t : pool) t.join();
  }
  double lerp(const std::vector<float>& a, const V3& p) const {
    double fx = (p.x - lo.x) / cell.x, fy = (p.y - lo.y) / cell.y, fz = (p.z - lo.z) / cell.z;
    if (fx < 0 || fy < 0 || fz < 0) return 0;
    int i = int(fx), j = int(fy), k = int(fz);
    if (i >= n[0] - 1 || j >= n[1] - 1 || k >= n[2] - 1) return 0;
    double u = fx - i, v = fy - j, w = fz - k;
    auto at = [&](int a0, int b0, int c0) { return double(a[(size_t(c0) * n[1] + b0) * n[0] + a0]); };
    double c00 = at(i, j, k) * (1 - u) + at(i + 1, j, k) * u, c10 = at(i, j + 1, k) * (1 - u) + at(i + 1, j + 1, k) * u;
    double c01 = at(i, j, k + 1) * (1 - u) + at(i + 1, j, k + 1) * u,
           c11 = at(i, j + 1, k + 1) * (1 - u) + at(i + 1, j + 1, k + 1) * u;
    return (c00 * (1 - v) + c10 * v) * (1 - w) + (c01 * (1 - v) + c11 * v) * w;
  }
  // Majorant cells of m x m x m voxels; bound = max over the voxels touching the cell.
  MajorantGrid majorants(int m) const {
    MajorantGrid G;
    G.lo = lo;
    for (int k = 0; k < 3; k++) G.n[k] = (n[k] - 1 + m - 1) / m;
    G.hi = lo + V3(G.n[0], G.n[1], G.n[2]) * (cell.x * m);
    G.m.assign(size_t(G.n[0]) * G.n[1] * G.n[2], 0.f);
    for (int c = 0; c < G.n[2]; c++)
      for (int b = 0; b < G.n[1]; b++)
        for (int a = 0; a < G.n[0]; a++) {
          float mx = 0;
          for (int k = c * m; k <= std::min(n[2] - 1, c * m + m); k++)
            for (int j = b * m; j <= std::min(n[1] - 1, b * m + m); j++)
              for (int i = a * m; i <= std::min(n[0] - 1, a * m + m); i++)
                mx = std::max(mx, d[(size_t(k) * n[1] + j) * n[0] + i]);
          G.m[(size_t(c) * G.n[1] + b) * G.n[0] + a] = mx;
        }
    return G;
  }
};
static Voxels vox;

int main(int argc, char** argv) {
  if (argc < 2) {
    std::fprintf(stderr, "usage: falls_ref <out-prefix> [spp] [threads] [width height]\n");
    return 2;
  }
  std::string out = argv[1];
  int spp = argc > 2 ? std::atoi(argv[2]) : 16, threads = argc > 3 ? std::atoi(argv[3]) : 2;
  int W = argc > 5 ? std::atoi(argv[4]) : kW, H = argc > 5 ? std::atoi(argv[5]) : kH;
  FallsView v = fallsView(gTime);
  vport::SkyField air = vport::SkyField::project(v.L);
  auto t0 = std::chrono::steady_clock::now();
  Scene sc;
  Material cliff;
  cliff.type = Mat::Emitter;
  V3 eye = v.eye, L = v.L;
  cliff.emissionFn = [&](const V3& p, const V3&) { return backdropRadiance(p, eye, air, L); };
  int cm = sc.addMaterial(cliff);
  sc.add(std::make_shared<Rect>(V3(-3, 0, kCliffZ), V3(0, kCliffTop, 0), V3(20, 0, 0)), cm);
  sc.add(std::make_shared<Rect>(V3(-3, 0, 0), V3(0, 0, kCliffZ), V3(20, 0, 0)), cm);
  Medium water;
  water.sigmaS = SIGMA0;
  water.sigmaA = V3(.147, .043, .046);  // ~70% water by volume inside the sheet
  V3 lo(4.85, -0.02, 11.3), hi(9.15, 3.9, 14.44);
  double voxel = std::getenv("EB_VOXEL") ? std::atof(std::getenv("EB_VOXEL")) : .02;
  vox.build(lo, hi, voxel, threads);
  water.density = [](const V3& p) { return vox.lerp(vox.d, p); };
  water.gFn = [](const V3& p) { return vox.lerp(vox.g, p); };
  water.grid = vox.majorants(3);
  int wm = sc.addMedium(water);
  Material nul;
  nul.type = Mat::Null;
  sc.add(std::make_shared<Box>(lo, hi), sc.addMaterial(nul), wm, -1);
  sc.env = [&](const V3& d) { return d.y > 0 ? vport::vmin(vport::sky(d, L), 4.) : V3(.20, .215, .13); };
  sc.sun.dir = L;
  sc.sun.irradiance = kSun;
  auto t1 = std::chrono::steady_clock::now();
  Settings st;
  st.maxDepth = 256;
  st.rrStart = 32;
  int g = int(std::lround(std::sqrt(double(spp))));
  if (const char* dbg = std::getenv("EB_DEBUG_PIXEL")) {  // print per-sample radiance of one pixel
    int dx, dy;
    if (std::sscanf(dbg, "%d,%d", &dx, &dy) == 2)
      for (int s = 0; s < spp; s++) {
        Rng rng = pixelRng(gSeed, dx, dy, s);
        double jx = rng.uniform(), jy = rng.uniform();
        if (g * g == spp) jx = (s % g + jx) / g, jy = (s / g + jy) / g;
        Ray r{v.eye, viewDir(v, (dx + jx) * double(kW) / W, (dy + jy) * double(kH) / H, kW, kH)};
        V3 c = Li(sc, r, -1, rng, st);
        std::printf("sample %d: %g %g %g dir %g %g %g\n", s, c.x, c.y, c.z, r.d.x, r.d.y, r.d.z);
      }
    return 0;
  }
  Image im = parallelImage(W, H, threads, [&](int x, int y) {
    V3 sum = 0;
    for (int s = 0; s < spp; s++) {
      Rng rng = pixelRng(gSeed, x, y, s);
      double jx = rng.uniform(), jy = rng.uniform();
      if (g * g == spp) jx = (s % g + jx) / g, jy = (s / g + jy) / g;
      Ray r{v.eye, viewDir(v, (x + jx) * double(kW) / W, (y + jy) * double(kH) / H, kW, kH)};
      V3 c = Li(sc, r, -1, rng, st);
      if (std::isfinite(c.x + c.y + c.z)) sum += c;
    }
    return sum / double(spp);
  });
  auto t2 = std::chrono::steady_clock::now();
  writePFM(out + ".pfm", im);
  writePNG(out + ".png", im, kExposure);
  std::printf("{\"grid_s\": %.3f, \"render_s\": %.3f, \"spp\": %d, \"threads\": %d, \"width\": %d, \"height\": %d, "
              "\"majorant_violations\": %ld}\n",
              std::chrono::duration<double>(t1 - t0).count(), std::chrono::duration<double>(t2 - t1).count(), spp,
              threads, W, H, sc.media[wm].violations->load());
  return 0;
}
