// CloudResearch perf copy of native/Phase6731/Tools/water.cpp (the original
// is never edited). Change OPT1: the bed slope term .612 cos(.102 z) + ... is
// a function of the grid row only, so it is evaluated once per row in the
// constructor instead of once per cell per step (5,952 steps x 49,152 cells x
// 2 cosf). The expression text and operand types are identical, so with the
// same compiler flags every value is bit-identical; Benchmarks/water/bench.py
// checks the output hash against the unmodified build.
// Change OPT2 (EB_WATER_THREADS=n, default 1 = OPT1 only): the flux, update and
// foam loops write only their own cell, so rows are split across n threads with
// a barrier between loops. The double sums `input`/`output` are order-sensitive,
// so each cell's float contribution is stored and summed serially in the
// original cell order; cfl/peak are max reductions (exact, order-free).
#include <algorithm>
#include <array>
#include <chrono>
#include <cmath>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <random>
#include <vector>
#include <functional>
#include <atomic>
#include <cstdlib>
#include <thread>
#include "Cascade.h"  // -I native/Phase6731/Core
using namespace std;
using Clock = chrono::steady_clock;
extern "C" float groundY(float, float);
extern "C" void prepareBed(const char *);
constexpr int W = 192, H = 256, N = W * H;
constexpr float dx = .125f, dt = 1.f / 96;
struct State {
  float h, u, v, foam;
};
struct Basin {
  vector<float> bed, xflux, zflux, nextFoam, rowSlope;
  vector<State> g;
  double input = 0, output = 0;
  float cfl = 0, peak = 0;
  Basin() : bed(N), xflux(N), zflux(N), nextFoam(N), rowSlope(H), g(N) {
    for (int i = 0; i < N; i += W) {  // OPT1: same expression as step() had
      float z = (i / W + .5f) * dx - 8;
      rowSlope[i / W] = .612f * cosf(.102f * z) + .475f * cosf(.19f * z) + .06f;
    }
    for (int i = 0; i < N; i++) {
      float x = (i % W + .5f) * dx - 8, z = (i / W + .5f) * dx - 8;
      float y = groundY(x, z);
      for (auto p : array<array<float, 3>, 4>{{{2.9f, 4.2f, .64f},
                                               {4.7f, 6, .55f},
                                               {6.4f, 8.7f, .92f},
                                               {8.1f, 7.6f, .44f}}}) {
        float d = hypotf(x - p[0], z - p[1]) / p[2];
        y = max(y, .44f - .64f * d * d);
      }
      bed[i] = y;
      g[i].h = max(0.f, -y);
    }
  }
  double volume() {
    double v = 0;
    for (auto a : g)
      v += a.h;
    return v * dx * dx;
  }
  // One signed face discharge, shared by both cells. Block dry uphill faces.
  float face(int i, int j, float &vel, float accel) {
    float l = bed[i] + g[i].h, r = bed[j] + g[j].h;
    float crest = max(bed[i], bed[j]);
    if (max(l, r) <= crest + .00001f) {
      vel = 0;
      return 0;
    }
    vel = clamp(
        (vel + dt * (9.81f * (max(l, crest) - max(r, crest)) / dx + accel)) *
            .994f,
        -2.4f, 2.4f);
    return vel * max(0.f, (vel > 0 ? l : r) - crest);
  }
  void step(float t, bool active, float impact) {
    for (int i = 0; i < N; i++) {
      float slope = rowSlope[i / W];  // OPT1
      float drive = active ? -.42f : 0;
      if (i % W < W - 1)
        xflux[i] = face(i, i + 1, g[i].u, drive * slope);
      if (i < N - W)
        zflux[i] = face(i, i + W, g[i].v, drive);
    }
    for (int i = 0; i < N; i++) {
      auto &s = g[i];
      float div = xflux[i] + zflux[i] - (i % W ? xflux[i - 1] : 0) -
                  (i >= W ? zflux[i - W] : 0);
      s.h -= dt / dx * div;
      if (s.h < -.000001f || !isfinite(s.h))
        throw runtime_error("invalid depth");
      if (!active || s.h <= 0) {
        nextFoam[i] = 0;
        continue;
      }
      float x = (i % W + .5f) * dx - 8, z = (i / W + .5f) * dx - 8;
      float jet = 0;
      if (abs(x - 7) < 2 && abs(z - 12.6f) < 1.45f) {
        float clock=t+32.f;
        float dz=z-Cascade::impactZ(x,clock);
        jet = 1.22f*Cascade::discharge(x,clock-Cascade::fallTime(x))*expf(-10*dz*dz);
        s.u+=dt*jet*.82f*sinf(x*9+clock*4);
        float added = dt * .55f * jet;
        s.h += added;
        input += added * dx * dx;
        s.v -= dt * jet * 3.4f;
      }
      if (i >= N - W) {
        float added = .325f * dt / dx * max(0.f, -bed[i]);
        s.h += added;
        input += added * dx * dx;
      }
      if (i < W) {
        float removed = .68f * dt / dx * s.h;
        s.h -= removed;
        output += removed * dx * dx;
      }
      // A passing body pushes water sideways in world coordinates.
      float a = x - (3.7f + 1.45f * t), b = z - (5.3f + 1.2f * t);
      if (abs(a) + abs(b) < 1.4f) {
        float w = dt * 36 * expf(-10 * (a * a + b * b));
        s.u += w * a;
        s.v += w * b;
      }
      float px = clamp(i % W - s.u * dt / dx, 0.f, W - 1.001f),
            pz = clamp(i / W - s.v * dt / dx, 0.f, H - 1.001f);
      int k = int(pz) * W + int(px);
      float u = px - int(px), v = pz - int(pz);
      float drift = (1 - v) * ((1 - u) * g[k].foam + u * g[k + 1].foam) +
                    v * ((1 - u) * g[k + W].foam + u * g[k + W + 1].foam);
      float churn = max(0.f, -div / dx - .18f) +
                    max(0.f, abs(s.v) + abs(s.u) - .69f) * .6f;
      nextFoam[i] = min(1.f, drift * .990f + dt * (jet * (impact+1.8f) + churn*.85f));
      cfl = max(cfl, dt / dx * (max(abs(s.u), abs(s.v)) + sqrtf(9.81f * s.h)));
      peak = max(peak, abs(s.h + bed[i]));
    }
    for (int i = 0; i < N; i++)
      g[i].foam = nextFoam[i];
  }
  // ------------------------------------------------------------- OPT2
  vector<float> jetC, inC, outC;
  vector<unsigned char> flag;
  vector<int> cand;  // cells that can touch input/output, in original order
  void prepareParallel() {
    jetC.assign(N, 0); inC.assign(N, 0); outC.assign(N, 0); flag.assign(N, 0);
    for (int i = 0; i < N; i++) {
      float x = (i % W + .5f) * dx - 8, z = (i / W + .5f) * dx - 8;
      if ((abs(x - 7) < 2 && abs(z - 12.6f) < 1.45f) || i >= N - W || i < W) cand.push_back(i);
    }
  }
  void fluxRange(int lo, int hi, bool active) {
    for (int i = lo; i < hi; i++) {
      float slope = rowSlope[i / W];
      float drive = active ? -.42f : 0;
      if (i % W < W - 1)
        xflux[i] = face(i, i + 1, g[i].u, drive * slope);
      if (i < N - W)
        zflux[i] = face(i, i + W, g[i].v, drive);
    }
  }
  // Same statements as step()'s second loop; accumulators redirected.
  void updateRange(int lo, int hi, float t, bool active, float impact, float &cflT, float &peakT, bool &bad) {
    for (int i = lo; i < hi; i++) {
      auto &s = g[i];
      flag[i] = 0;
      float div = xflux[i] + zflux[i] - (i % W ? xflux[i - 1] : 0) -
                  (i >= W ? zflux[i - W] : 0);
      s.h -= dt / dx * div;
      if (s.h < -.000001f || !isfinite(s.h)) { bad = true; return; }
      if (!active || s.h <= 0) {
        nextFoam[i] = 0;
        continue;
      }
      float x = (i % W + .5f) * dx - 8, z = (i / W + .5f) * dx - 8;
      float jet = 0;
      if (abs(x - 7) < 2 && abs(z - 12.6f) < 1.45f) {
        float clock=t+32.f;
        float dz=z-Cascade::impactZ(x,clock);
        jet = 1.22f*Cascade::discharge(x,clock-Cascade::fallTime(x))*expf(-10*dz*dz);
        s.u+=dt*jet*.82f*sinf(x*9+clock*4);
        float added = dt * .55f * jet;
        s.h += added;
        jetC[i] = added * dx * dx; flag[i] |= 1;
        s.v -= dt * jet * 3.4f;
      }
      if (i >= N - W) {
        float added = .325f * dt / dx * max(0.f, -bed[i]);
        s.h += added;
        inC[i] = added * dx * dx; flag[i] |= 2;
      }
      if (i < W) {
        float removed = .68f * dt / dx * s.h;
        s.h -= removed;
        outC[i] = removed * dx * dx; flag[i] |= 4;
      }
      float a = x - (3.7f + 1.45f * t), b = z - (5.3f + 1.2f * t);
      if (abs(a) + abs(b) < 1.4f) {
        float w = dt * 36 * expf(-10 * (a * a + b * b));
        s.u += w * a;
        s.v += w * b;
      }
      float px = clamp(i % W - s.u * dt / dx, 0.f, W - 1.001f),
            pz = clamp(i / W - s.v * dt / dx, 0.f, H - 1.001f);
      int k = int(pz) * W + int(px);
      float u = px - int(px), v = pz - int(pz);
      float drift = (1 - v) * ((1 - u) * g[k].foam + u * g[k + 1].foam) +
                    v * ((1 - u) * g[k + W].foam + u * g[k + W + 1].foam);
      float churn = max(0.f, -div / dx - .18f) +
                    max(0.f, abs(s.v) + abs(s.u) - .69f) * .6f;
      nextFoam[i] = min(1.f, drift * .990f + dt * (jet * (impact+1.8f) + churn*.85f));
      cflT = max(cflT, dt / dx * (max(abs(s.u), abs(s.v)) + sqrtf(9.81f * s.h)));
      peakT = max(peakT, abs(s.h + bed[i]));
    }
  }
  void reduceSerial() {
    for (int i : cand) {
      if (flag[i] & 1) input += jetC[i];
      if (flag[i] & 2) input += inC[i];
      if (flag[i] & 4) output += outC[i];
    }
  }
};

// Persistent row-split pool with a spin barrier (the main thread is worker 0).
struct Pool {
  int n;
  std::atomic<int> count{0}, gen{0};
  std::atomic<bool> stop{false};
  std::vector<std::thread> threads;
  std::function<void(int)> job;
  explicit Pool(int n_) : n(n_) {
    for (int t = 1; t < n; t++)
      threads.emplace_back([this, t] {
        int seen = 0;
        while (true) {
          while (gen.load(std::memory_order_acquire) == seen) {}
          seen = gen.load();
          if (stop) return;
          job(t);
          count.fetch_add(1, std::memory_order_acq_rel);
        }
      });
  }
  void run(const std::function<void(int)> &f) {
    job = f;
    count = 0;
    gen.fetch_add(1, std::memory_order_acq_rel);
    f(0);
    while (count.load(std::memory_order_acquire) < n - 1) {}
  }
  ~Pool() { stop = true; gen.fetch_add(1); for (auto &t : threads) t.join(); }
};
static void parallelStep(Basin &b, Pool &pool, float t, bool active, float impact) {
  int n = pool.n;
  auto lo = [&](int k) { return int((long(H) * k / n)) * W; };
  pool.run([&](int k) { b.fluxRange(lo(k), lo(k + 1), active); });
  std::vector<float> cflT(n, 0), peakT(n, 0);
  std::vector<char> bad(n, 0);
  pool.run([&](int k) { bool e = false; b.updateRange(lo(k), lo(k + 1), t, active, impact, cflT[k], peakT[k], e); bad[k] = e; });
  for (int k = 0; k < n; k++) {
    if (bad[k]) throw runtime_error("invalid depth");
    b.cfl = max(b.cfl, cflT[k]);
    b.peak = max(b.peak, peakT[k]);
  }
  b.reduceSerial();
  pool.run([&](int k) { for (int i = lo(k); i < lo(k + 1); i++) b.g[i].foam = b.nextFoam[i]; });
}
// Local vertical section. Compare two particle grids with the ballistic sheet.
// Scatter to bilinear nodes, project the velocity, gather 95% FLIP increments.
struct Particle {
  float x, y, u, v;
};
struct Node {
  float mass, u, v, oldU, oldV, p, div;
};
double seconds(Clock::time_point t) {
  return chrono::duration<double>(Clock::now() - t).count();
}
vector<float> patch(int n, bool adaptive = false) {
  auto t = Clock::now();
  int h = n * 2;
  vector<Node> g(n * h);
  vector<Particle> particles(1800);
  mt19937 seed(120491);
  auto random = [&]() { return float(seed() >> 8) / 16777216; };
  auto reset = [&](Particle &p) {
    p = {.24f + .08f * random(), 3.65f, 1.37f + .42f * random(), -.4f};
  };
  for (auto &p : particles) {
    reset(p);
    float a = random() * .78f;
    p.x += a * p.u;
    p.y -= 4.905f * a * a;
    p.v -= 9.81f * a;
  }
  vector<float> out;
  int impacts = 0, refinements = 0;
  for (int tick = 0; tick < 384; tick++) {
    fill(g.begin(), g.end(), Node{});
    auto scatter = [&](Particle &p, auto apply) {
      float x = p.x * n * .5f, y = p.y * n * .5f;
      int k = int(x) + int(y) * n;
      x -= int(x);
      y -= int(y);
      apply(g[k], (1 - x) * (1 - y));
      apply(g[k + 1], x * (1 - y));
      apply(g[k + n], (1 - x) * y);
      apply(g[k + n + 1], x * y);
    };
    for (auto &p : particles)
      scatter(p, [&](Node &a, float w) {
        a.mass += w;
        a.u += w * p.u;
        a.v += w * p.v;
      });
    for (auto &a : g)
      if (a.mass) {
        a.oldU = a.u /= a.mass;
        a.oldV = a.v /= a.mass;
        a.v -= dt * 9.81f;
      }
    for (int i = n + 1; i < n * (h - 1) - 1; i++)
      if (g[i].mass)
        g[i].div = (g[i + 1].u - g[i - 1].u + g[i + n].v - g[i - n].v) * .5f;
    for (int j = 0; j < (adaptive ? 16 : 10); j++)
      for (int i = n + 1; i < n * (h - 1) - 1; i++)
        if (g[i].mass && (!adaptive || j < 4 || abs(g[i].div) > .55f)) {
          if (adaptive && j == 4)
            refinements++;
          g[i].p =
              (g[i + 1].p + g[i - 1].p + g[i + n].p + g[i - n].p - g[i].div) *
              .25f;
        }
    for (int i = n + 1; i < n * (h - 1) - 1; i++)
      if (g[i].mass) {
        g[i].u -= (g[i + 1].p - g[i - 1].p) * .5f;
        g[i].v -= (g[i + n].p - g[i - n].p) * .5f;
      }
    int hits = 0;
    for (auto &p : particles) {
      float u = .95f * p.u, v = .95f * p.v;
      scatter(p, [&](Node &a, float w) {
        u += w * (a.u - .95f * a.oldU);
        v += w * (a.v - .95f * a.oldV);
      });
      p.u = clamp(u, -2.f, 3.f);
      p.v = clamp(v, -10.f, 0.f);
      p.x += dt * p.u;
      p.y += dt * p.v;
      if (p.y < .15f) {
        hits++;
        reset(p);
      } else if (p.x < .08f || p.x > 1.9f)
        reset(p);
    }
    impacts += hits;
    out.push_back(2 + hits * .23f);
  }
  cout << "{\"resolution\":" << n << ",\"seconds\":" << seconds(t)
       << ",\"impacts\":" << impacts << ",\"refinedCells\":" << refinements
       << ",\"bytes\":"
       << g.size() * sizeof(Node) + particles.size() * sizeof(Particle) << "}";
  return out;
}
int main(int argc, char **argv) {
  if (argc != 3)
    return 1;
  prepareBed(argv[1]);
  cout << setprecision(10) << "{\"sections\":[";
  patch(24);
  cout << ",";
  patch(48, true);
  cout << ",";
  auto impact = patch(48);
  cout << "],";
  auto begin = Clock::now();
  int splashes = 0;
  for (int i = 0; i < 1800; i++) {
    float y = 3.65f, speed = -.4f;
    for (int j = 0; j < 384; j++) {
      speed -= 9.81f * dt;
      y += dt * speed;
      if (y < .15f) {
        splashes++;
        y = 3.65f + .06f * sinf(i * .2f);
        speed = -.4f;
      }
    }
  }
  cout << "\"sheetSeconds\":" << seconds(begin) << ",\"sheetHits\":" << splashes
       << ",";
  Basin b;
  ofstream depths(string(argv[1]) + "/depths.bin", ios::binary);
  for (float y : b.bed) {
    float h = max(0.f, -y);
    depths.write((char *)&h, 4);
  }
  double initial = b.volume();
  for (int j = 0; j < 96; j++)
    b.step(0, false, 0);
  float still = 0;
  int dry = 0;
  for (int i = 0; i < N; i++) {
    if (b.bed[i] >= 0 && b.g[i].h > 0)
      dry++;
    still = max(still, abs(b.g[i].h - max(0.f, -b.bed[i])));
  }
  auto t = Clock::now();
  ofstream file(argv[2], ios::binary);
  vector<State> image(N);
  int threads = getenv("EB_WATER_THREADS") ? max(1, atoi(getenv("EB_WATER_THREADS"))) : 1;
  Pool pool(threads);
  if (threads > 1) b.prepareParallel();
  for (int j = 0; j < 192 + 1440 * 4; j++) {
    if (threads > 1) parallelStep(b, pool, (j - 192) * dt - 32, true, impact[j % impact.size()]);
    else b.step((j - 192) * dt - 32, true, impact[j % impact.size()]);
    if (j >= 192 && (j - 192) % 4 == 0) {
      for (int i = 0; i < N; i++) {
        auto a = b.g[i];
        image[i] = {a.h > .001f ? a.h + b.bed[i] : 0, a.u, a.v, a.foam};
      }
      file.write((char *)image.data(), N * sizeof(State));
    }
  }
  file.close();
  double final = b.volume(), error = final - initial - b.input + b.output;
  cout << "\"gridSeconds\":" << seconds(t) << ",\"initial\":" << initial
       << ",\"inflow\":" << b.input << ",\"outflow\":" << b.output
       << ",\"final\":" << final << ",\"residual\":" << error
       << ",\"still\":" << still << ",\"dryLeaks\":" << dry
       << ",\"cfl\":" << b.cfl << ",\"peak\":" << b.peak << "}\n";
  return !file || dry || still > 1e-5 || abs(error) > .001 || b.cfl > .95;
}
