// Aerated-sheet density field shared by the volumetric reference (falls_ref.cpp)
// and the real-time volume prototype (falls_volume.cpp): analytic parts and a
// voxelisation with a majorant grid. Extracted unchanged from falls_ref.cpp
// (round two); the reference output is byte-identical (checked by
// Reference/refs/make_refs.py --verify-render falls).
#pragma once
#include <atomic>
#include <thread>
#include <vector>
#include "ebref.h"
#include "falls_common.h"

using namespace ebref;

static const double SIGMA0 = 400.0;  // density unit: scattering coefficient per metre
static double gTime = kFrame / 24.0;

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
