// Real-time-style volume pass for the aerated falls and spray (round two, CPU
// prototype of Shaders/Look/falls-volume.metal). Same density field, camera,
// sun, sky and backdrop as the ebref reference (falls_ref.cpp), so the
// comparison isolates the lighting approximation, not the density model.
//
// Per frame (all grids are what a GPU would keep in 3D textures):
//   1. density grid at h (default 4 cm) from the analytic sheet field;
//   2. optical depth to the volume boundary along the 6 axis directions
//      (prefix sums, O(cells)) and along the sun (a short march per cell);
//   3. per pixel, a fixed-step march (h/2). Default model ("diffusion"): the light
//      arriving from each of 26 solid-angle cells is its unscattered part
//      L_q exp(-tau_q) plus a scattered part (1 - exp(-tau_q)) L_diff, both
//      weighted by the phase function integrated over the cell; L_diff, the
//      multiply scattered field, uses normalised diffusion weights
//      D_q = 1 / (2/3 + (1 - g) tau_q) (the two-stream interior of a conservative
//      slab with the 2/3 extrapolation distance) over the cells and the sun.
//      Passes a furnace test (uniform surroundings: L = 1 to the phase-table
//      accuracy). Variant "octave" (EB_VOL_MODEL=octave):
//        sun:     kSun * HG(g c^i, cos) * vis(p) * exp(-b^i tau_sun)
//        ambient: sum over 6 cube faces of L_face * W_i,face * exp(-b^i tau_face)
//      summed over N octaves with weights a^i (Wrenninge et al. 2013
//      multiple-scattering approximation, a = b = c = 1/2 as published, not
//      fitted here); N = 1 is single scattering;
//   4. the backdrop (cliff, pool, sky) attenuated by the view transmittance.
// L_face is the mean radiance of the surroundings over each cube face seen from
// the falls centre; W_i,face integrates the phase function over that face for
// the pixel's view direction (16 directions per face).
//
// Usage: falls_volume <out-prefix> [octaves=4] [voxel_m=.04] [width=256 height=144] [ss=2]
// Prints one JSON line with timings and step counts.
#include <chrono>
#include <cstdlib>
#include "falls_field.h"

static const double kA = .5, kB = .5, kC = .5;

struct Grid {
  V3 lo;
  double h;
  int n[3];
  std::vector<float> v;
  size_t id(int i, int j, int k) const { return (size_t(k) * n[1] + j) * n[0] + i; }
  double lerp(const V3& p) const {
    double fx = (p.x - lo.x) / h, fy = (p.y - lo.y) / h, fz = (p.z - lo.z) / h;
    if (fx < 0 || fy < 0 || fz < 0) return 0;
    int i = int(fx), j = int(fy), k = int(fz);
    if (i >= n[0] - 1 || j >= n[1] - 1 || k >= n[2] - 1) return 0;
    double u = fx - i, w = fy - j, t = fz - k;
    auto a = [&](int x, int y, int z) { return double(v[id(x, y, z)]); };
    double c00 = a(i, j, k) * (1 - u) + a(i + 1, j, k) * u, c10 = a(i, j + 1, k) * (1 - u) + a(i + 1, j + 1, k) * u;
    double c01 = a(i, j, k + 1) * (1 - u) + a(i + 1, j, k + 1) * u,
           c11 = a(i, j + 1, k + 1) * (1 - u) + a(i + 1, j + 1, k + 1) * u;
    return (c00 * (1 - w) + c10 * w) * (1 - t) + (c01 * (1 - w) + c11 * w) * t;
  }
};

int main(int argc, char** argv) {
  if (argc < 2) {
    std::fprintf(stderr, "usage: falls_volume <out-prefix> [octaves] [voxel_m] [W H] [ss]\n");
    return 2;
  }
  std::string out = argv[1];
  int N = argc > 2 ? std::atoi(argv[2]) : 4;
  double h = argc > 3 ? std::atof(argv[3]) : .04;
  int W = argc > 5 ? std::atoi(argv[4]) : 256, H = argc > 5 ? std::atoi(argv[5]) : 144;
  int ss = argc > 6 ? std::atoi(argv[6]) : 2;
  // Model: "diffusion" (default; octaves argument ignored) or "octave" (Wrenninge).
  const bool diffusion = !(std::getenv("EB_VOL_MODEL") && std::string(std::getenv("EB_VOL_MODEL")) == "octave");
  FallsView v = fallsView(gTime);
  vport::SkyField air = vport::SkyField::project(v.L);
  const V3 lo(4.85, -0.02, 11.3), hi(9.15, 3.9, 14.44);
  // Furnace test (EB_VOL_FURNACE=1): uniform unit surroundings and backdrop, no sun, no
  // absorption. A conservative medium must then return 1 everywhere, whatever its thickness.
  const bool furnace = std::getenv("EB_VOL_FURNACE") && std::atoi(std::getenv("EB_VOL_FURNACE"));
  const V3 sigA = furnace ? V3(0) : V3(.147, .043, .046);  // per unit density, as falls_ref.cpp (sigmaS = SIGMA0)
  const V3 sunE = furnace ? V3(0) : kSun;
  auto T0 = std::chrono::steady_clock::now();
  // 1. density (scattering coefficient / SIGMA0) and g
  Voxels vx;
  vx.build(lo, hi, h, 1);
  Grid dens{lo, h, {vx.n[0], vx.n[1], vx.n[2]}, vx.d};
  auto T1 = std::chrono::steady_clock::now();
  // 2. optical depth (scattering + mean absorption, per metre * SIGMA0 units) to the boundary
  const double sigT = SIGMA0 + (sigA.x + sigA.y + sigA.z) / 3;
  std::vector<Grid> tau(6, dens);  // +x -x +y -y +z -z
  for (int f = 0; f < 6; f++) {
    int ax = f / 2, dir = f % 2 == 0 ? 1 : -1;
    Grid& g = tau[f];
    int n[3] = {dens.n[0], dens.n[1], dens.n[2]};
    // Visit cells so that the neighbour in direction +-axis is already done.
    for (int s = 0; s < n[ax]; s++) {
      int c = dir > 0 ? n[ax] - 1 - s : s;
      for (int b2 = 0; b2 < n[(ax + 2) % 3]; b2++)
        for (int b1 = 0; b1 < n[(ax + 1) % 3]; b1++) {
          int ijk[3];
          ijk[ax] = c;
          ijk[(ax + 1) % 3] = b1;
          ijk[(ax + 2) % 3] = b2;
          size_t q = dens.id(ijk[0], ijk[1], ijk[2]);
          int nb = c + dir;
          if (nb < 0 || nb >= n[ax]) { g.v[q] = 0; continue; }
          int m[3] = {ijk[0], ijk[1], ijk[2]};
          m[ax] = nb;
          size_t r = dens.id(m[0], m[1], m[2]);
          g.v[q] = float(g.v[r] + .5 * (dens.v[q] + dens.v[r]) * sigT * h);
        }
    }
  }
  Grid tsun = dens;
  long sunSteps = 0;
  for (int k = 0; k < dens.n[2]; k++)
    for (int j = 0; j < dens.n[1]; j++)
      for (int i = 0; i < dens.n[0]; i++) {
        V3 p = lo + V3(i, j, k) * h;
        double acc = 0;
        for (double t = h * .5; ; t += h) {
          V3 q = p + v.L * t;
          if (q.x < lo.x || q.y < lo.y || q.z < lo.z || q.x > hi.x || q.y > hi.y || q.z > hi.z) break;
          acc += dens.lerp(q) * sigT * h;
          sunSteps++;
        }
        tsun.v[dens.id(i, j, k)] = float(acc);
      }
  // Surroundings: mean radiance over each cube face seen from the falls centre.
  V3 c0(7.0, 1.8, 13.4);
  auto surround = [&](V3 d) {
    double t = kInf;
    if (d.z > 1e-9) {
      double tc = (kCliffZ - c0.z) / d.z;
      if (c0.y + d.y * tc < kCliffTop && c0.y + d.y * tc > 0) t = tc;
    }
    if (d.y < -1e-9) t = std::min(t, -c0.y / d.y);
    if (furnace) return V3(1);
    if (std::isfinite(t)) return backdropRadiance(c0 + d * t, c0, air, v.L);
    return d.y > 0 ? vport::vmin(vport::sky(d, v.L), 4.) : V3(.20, .215, .13);
  };
  // Face directions: 16 stratified directions per face (cube-map texel centres).
  std::vector<V3> fdir[6];
  V3 Lface[6];
  for (int f = 0; f < 6; f++) {
    int ax = f / 2;
    double sgn = f % 2 == 0 ? 1 : -1;
    V3 sum = 0;
    const int M = 64;
    for (int a = 0; a < M; a++)
      for (int b = 0; b < M; b++) {
        double u = 2 * (a + .5) / M - 1, w = 2 * (b + .5) / M - 1;
        V3 d = ax == 0 ? V3(sgn, u, w) : ax == 1 ? V3(u, sgn, w) : V3(u, w, sgn);
        double jac = 1 / std::pow(dot(d, d), 1.5);  // solid angle weight of a cube texel
        sum += surround(normalize(d)) * jac;
        if (a % 16 == 8 && b % 16 == 8) fdir[f].push_back(normalize(d));
      }
    double wsum = 0;
    for (int a = 0; a < M; a++)
      for (int b = 0; b < M; b++) {
        double u = 2 * (a + .5) / M - 1, w = 2 * (b + .5) / M - 1;
        wsum += 1 / std::pow(1 + u * u + w * w, 1.5);
      }
    Lface[f] = sum / wsum;
  }
  auto T2 = std::chrono::steady_clock::now();
  // 2b. Directional optical depth on a coarse grid (2h) for K = 26 directions (cube faces,
  //     edges and corners), marched through the density: the mean of exp(-tau) over the
  //     directions of each solid-angle cell, instead of exp of the axial tau (Jensen gap:
  //     a thin sheet aligned with an axis has a huge axial tau but escapes sideways).
  const int K = std::getenv("EB_VOL_DIRS") ? std::atoi(std::getenv("EB_VOL_DIRS")) : 26;
  std::vector<V3> kdir;
  for (int a = -1; a <= 1; a++)
    for (int b = -1; b <= 1; b++)
      for (int c = -1; c <= 1; c++)
        if (a || b || c) kdir.push_back(normalize(V3(a, b, c)));
  std::vector<Grid> ktau;
  std::vector<V3> kL(kdir.size(), V3(0));
  std::vector<double> kOmega(kdir.size(), 0);
  std::vector<std::vector<V3>> ksub(kdir.size());
  long dirSteps = 0;
  if (K == 26) {
    // Solid-angle cells: nearest of the 26 directions, 6 x 96 x 96 cube texels.
    const int M = 96;
    for (int f = 0; f < 6; f++) {
      int ax = f / 2;
      double sgn = f % 2 == 0 ? 1 : -1;
      for (int a = 0; a < M; a++)
        for (int b = 0; b < M; b++) {
          double u = 2 * (a + .5) / M - 1, w = 2 * (b + .5) / M - 1;
          V3 d = ax == 0 ? V3(sgn, u, w) : ax == 1 ? V3(u, sgn, w) : V3(u, w, sgn);
          double om = (4.0 / (M * M)) / std::pow(dot(d, d), 1.5);
          d = normalize(d);
          int best = 0;
          for (size_t q = 1; q < kdir.size(); q++)
            if (dot(d, kdir[q]) > dot(d, kdir[best])) best = int(q);
          kL[best] += surround(d) * om;
          kOmega[best] += om;
          if (a % 12 == 6 && b % 12 == 6 && ksub[best].size() < 16) ksub[best].push_back(d);  // <= 16 (Metal table)
        }
    }
    for (size_t q = 0; q < kdir.size(); q++) kL[q] = kL[q] / kOmega[q];
    double hc = 2 * h;
    Grid cg{lo, hc, {int(std::ceil((hi.x - lo.x) / hc)) + 1, int(std::ceil((hi.y - lo.y) / hc)) + 1,
                     int(std::ceil((hi.z - lo.z) / hc)) + 1}, {}};
    cg.v.assign(size_t(cg.n[0]) * cg.n[1] * cg.n[2], 0.f);
    ktau.assign(kdir.size(), cg);
    for (size_t q = 0; q < kdir.size(); q++)
      for (int k = 0; k < cg.n[2]; k++)
        for (int j = 0; j < cg.n[1]; j++)
          for (int i = 0; i < cg.n[0]; i++) {
            V3 p = lo + V3(i, j, k) * hc;
            double acc = 0;
            for (double t = h * .5;; t += h) {
              V3 r = p + kdir[q] * t;
              if (r.x < lo.x || r.y < lo.y || r.z < lo.z || r.x > hi.x || r.y > hi.y || r.z > hi.z) break;
              acc += dens.lerp(r) * sigT * h;
              dirSteps++;
            }
            ktau[q].v[cg.id(i, j, k)] = float(acc);
          }
  }
  // 2c. Engine form (EB_VOL_SOURCE=grid, default with the diffusion model): fold everything but
  //     the density into one RGB source grid on the coarse lattice, evaluated per cell for the
  //     direction to the eye (the camera is known per frame). The march then reads 2 textures.
  const bool sourceGrid = diffusion && K == 26 &&
                          !(std::getenv("EB_VOL_SOURCE") && std::string(std::getenv("EB_VOL_SOURCE")) == "sample");
  std::vector<Grid> src;
  if (sourceGrid) {
    src.assign(3, dens);  // fine lattice: the source is nonlinear in tau, so interpolate tau, not S
    std::vector<std::vector<V3>> ksubAll = ksub;
    for (int k = 0; k < src[0].n[2]; k++)
      for (int j = 0; j < src[0].n[1]; j++)
        for (int i = 0; i < src[0].n[0]; i++) {
          V3 p = lo + V3(i, j, k) * h;
          V3 d = normalize(p - v.eye);
          size_t id = src[0].id(i, j, k);
          double tl[26];
          for (size_t q = 0; q < kdir.size(); q++) tl[q] = ktau[q].lerp(p);
          V3 num = 0, single = 0;
          double den = 0, scat = 0, wqs[26], W = 0;
          for (size_t q = 0; q < kdir.size(); q++) {
            double sw = 0;
            for (const V3& w : ksubAll[q]) sw += hgPhase(dot(w, d), .85);
            wqs[q] = sw / ksubAll[q].size() * kOmega[q];
            W += wqs[q];
          }
          for (size_t q = 0; q < kdir.size(); q++) {
            double tq = tl[q], e = std::exp(-tq), Dk = 1 / (2.0 / 3 + (1 - .85) * tq);
            double wq = wqs[q] / W;
            single += kL[q] * (wq * e);
            num += kL[q] * (kOmega[q] * Dk);
            den += kOmega[q] * Dk;
            scat += wq * (1 - e);
          }
          double tauS = tsun.lerp(p), vis = sunVisible(p, v.L);
          V3 Ldiff = (num + sunE * (vis / (2.0 / 3 + (1 - .85) * tauS))) / den;
          V3 S = single + sunE * (hgPhase(dot(d, v.L), .85) * vis * std::exp(-tauS)) + Ldiff * scat;
          for (int c = 0; c < 3; c++) src[c].v[id] = float(S[c]);
        }
  }
  auto T2b = std::chrono::steady_clock::now();
  // 3. camera march
  std::vector<double> gi(N);
  for (int i = 0; i < N; i++) gi[i] = .85 * std::pow(kC, i);
  long marchSteps = 0, rays = 0;
  Image im(W, H);
  const double step = h * .5;
  for (int y = 0; y < H; y++)
    for (int x = 0; x < W; x++) {
      V3 acc = 0;
      for (int sy = 0; sy < ss; sy++)
        for (int sx = 0; sx < ss; sx++) {
          double px = (x + (sx + .5) / ss) * double(kW) / W, py = (y + (sy + .5) / ss) * double(kH) / H;
          V3 d = viewDir(v, px, py, kW, kH);
          V3 bg;
          double depth = backdrop(v, px, py, kW, kH, bg, air);
          if (furnace) bg = V3(1);
          double tEnd = std::isfinite(depth) ? depth / dot(d, v.fwd) : kInf;
          // Phase weights of the solid-angle cells for this view direction, per octave
          // (light arriving from w scatters towards the camera, -d).
          double wf[16][26];
          if (K == 26)
            for (int i = 0; i < N; i++)
              for (size_t q = 0; q < kdir.size(); q++) {
                double sw = 0;
                for (const V3& w : ksub[q]) sw += hgPhase(dot(w, d), gi[i]);
                wf[i][q] = sw / ksub[q].size() * kOmega[q];
              }
          if (K == 26)  // normalise the coarse phase quadrature (g = .85 has a narrow peak): sum = 1
            for (int i = 0; i < N; i++) {
              double W = 0;
              for (size_t q = 0; q < kdir.size(); q++) W += wf[i][q];
              for (size_t q = 0; q < kdir.size(); q++) wf[i][q] /= W;
            }
          if (K != 26) for (int i = 0; i < N; i++)
            for (int f = 0; f < 6; f++) {
              double s = 0;
              for (const V3& w : fdir[f]) s += hgPhase(dot(w, d), gi[i]);
              wf[i][f] = s / fdir[f].size() * (4 * kPi / 6);
            }
          double cs = dot(d, v.L);
          double ps[16];
          for (int i = 0; i < N; i++) ps[i] = hgPhase(cs, gi[i]);
          // Box entry/exit
          double t0 = 0, t1 = tEnd;
          for (int k = 0; k < 3; k++) {
            double inv = 1 / d[k], ta = (lo[k] - v.eye[k]) * inv, tb = (hi[k] - v.eye[k]) * inv;
            if (ta > tb) std::swap(ta, tb);
            t0 = std::max(t0, ta);
            t1 = std::min(t1, tb);
          }
          V3 L = 0, T = 1;
          rays++;
          if (t1 > t0) {
            for (double t = t0 + step * .5; t < t1; t += step) {
              V3 p = v.eye + d * t;
              double rho = dens.lerp(p);
              marchSteps++;
              if (rho <= 0) continue;
              V3 st = (V3(SIGMA0) + sigA) * rho;
              double vis = sourceGrid ? 0 : sunVisible(p, v.L), tauS = sourceGrid ? 0 : tsun.lerp(p);
              double tf[26];
              if (sourceGrid) {
              } else if (K == 26)
                for (size_t q = 0; q < kdir.size(); q++) tf[q] = ktau[q].lerp(p);
              else
                for (int f = 0; f < 6; f++) tf[f] = tau[f].lerp(p);
              V3 S = 0;
              if (sourceGrid) {
                S = V3(src[0].lerp(p), src[1].lerp(p), src[2].lerp(p));
              } else if (diffusion && K == 26) {
                // Unscattered light (exact phase over each solid-angle cell) + the multiply
                // scattered, near-isotropic field from normalised diffusion weights (see header).
                V3 num = 0, single = 0;
                double den = 0, scat = 0;
                for (size_t q = 0; q < kdir.size(); q++) {
                  double e = std::exp(-tf[q]), Dk = 1 / (2.0 / 3 + (1 - .85) * tf[q]);
                  single += kL[q] * (wf[0][q] * e);
                  num += kL[q] * (kOmega[q] * Dk);
                  den += kOmega[q] * Dk;
                  scat += wf[0][q] * (1 - e);  // light arriving from cell q that has scattered on the way
                }
                double Ds = 1 / (2.0 / 3 + (1 - .85) * tauS);
                V3 Ldiff = (num + sunE * (vis * Ds)) / den;
                S = single + sunE * (ps[0] * vis * std::exp(-tauS)) + Ldiff * scat;
              } else {
              double ai = 1, bi = 1;
              for (int i = 0; i < N; i++) {
                V3 amb = 0;
                if (K == 26)
                  for (size_t q = 0; q < kdir.size(); q++) amb += kL[q] * (wf[i][q] * std::exp(-bi * tf[q]));
                else
                  for (int f = 0; f < 6; f++) amb += Lface[f] * (wf[i][f] * std::exp(-bi * tf[f]));
                S += (sunE * (ps[i] * vis * std::exp(-bi * tauS)) + amb) * ai;
                ai *= kA;
                bi *= kB;
              }
              }
              S = S * (SIGMA0 * rho);
              // Exact integral of a constant source over the step.
              V3 Ts(std::exp(-st.x * step), std::exp(-st.y * step), std::exp(-st.z * step));
              for (int c = 0; c < 3; c++) L[c] += T[c] * S[c] * (1 - Ts[c]) / std::max(st[c], 1e-9);
              T = T * Ts;
              if (std::max(T.x, std::max(T.y, T.z)) < 1e-3) break;  // as fallsMarch
            }
          }
          acc += L + T * bg;
        }
      im.set(x, y, acc / double(ss * ss));
    }
  auto T3 = std::chrono::steady_clock::now();
  writePFM(out + ".pfm", im);
  writePNG(out + ".png", im, kExposure);
  auto sec = [](auto a, auto b) { return std::chrono::duration<double>(b - a).count(); };
  size_t cells = dens.v.size();
  std::printf("{\"source_grid\": %s, \"model\": \"%s\", \"octaves\": %d, \"voxel_m\": %.3f, \"cells\": %zu, \"width\": %d, \"height\": %d, \"ss\": %d, "
              "\"dirs\": %d, \"density_s\": %.3f, \"tau_s\": %.3f, \"dir_tau_and_source_s\": %.3f, \"dir_steps_per_coarse_cell\": %.1f, \"march_s\": %.3f, \"total_s\": %.3f, "
              "\"sun_steps_per_cell\": %.2f, \"march_steps_per_ray\": %.2f, \"lface\": [",
              sourceGrid ? "true" : "false", diffusion ? "diffusion" : "octave", N, h, cells, W, H, ss, K, sec(T0, T1), sec(T1, T2), sec(T2, T2b),
              ktau.empty() ? 0.0 : double(dirSteps) / ktau[0].v.size(), sec(T2b, T3), sec(T0, T3),
              double(sunSteps) / cells, double(marchSteps) / rays);
  for (int f = 0; f < 6; f++) std::printf("%s[%.4f, %.4f, %.4f]", f ? ", " : "", Lface[f].x, Lface[f].y, Lface[f].z);
  std::printf("]}\n");
  return 0;
}
