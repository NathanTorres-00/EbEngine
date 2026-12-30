// Terrain: samples the production ground (native/Phase6731/Core/Alpine.h land(),
// linked unmodified through groundY() in Scene.cpp) and runs a reference
// fluvial erosion model on it (detachment-limited stream power with the
// implicit O(n) solver of Braun & Willett 2013, priority-flood depression
// filling, and linear hillslope diffusion).
//
// Usage: terrain dump <out.f32> <x0> <z0> <dx> <nx> <nz> [assets_dir]
//        terrain erode <in.f32> <out.f32> <nx> <nz> <dx> <steps> <K> <m> <D> <dt>
// Heights are float32, row-major (z rows, x columns).
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <queue>
#include <string>
#include <vector>

extern "C" float groundY(float x, float z);
extern "C" void prepareBed(const char* dir);

static std::vector<float> readF(const char* p, size_t n) {
  std::vector<float> v(n);
  FILE* f = std::fopen(p, "rb");
  if (!f || std::fread(v.data(), 4, n, f) != n) { std::fprintf(stderr, "read %s\n", p); std::exit(1); }
  std::fclose(f);
  return v;
}
static void writeF(const char* p, const std::vector<float>& v) {
  FILE* f = std::fopen(p, "wb");
  std::fwrite(v.data(), 4, v.size(), f);
  std::fclose(f);
}

// Priority-flood (Barnes et al. 2014) with an epsilon gradient: every cell drains to the boundary.
static void fill(std::vector<double>& z, int nx, int nz) {
  using E = std::pair<double, int>;
  std::priority_queue<E, std::vector<E>, std::greater<E>> q;
  std::vector<char> done(z.size(), 0);
  for (int j = 0; j < nz; j++)
    for (int i = 0; i < nx; i++)
      if (i == 0 || j == 0 || i == nx - 1 || j == nz - 1) {
        q.push({z[j * nx + i], j * nx + i});
        done[j * nx + i] = 1;
      }
  while (!q.empty()) {
    auto [h, c] = q.top();
    q.pop();
    int i = c % nx, j = c / nx;
    for (int dj = -1; dj <= 1; dj++)
      for (int di = -1; di <= 1; di++) {
        int a = i + di, b = j + dj;
        if ((!di && !dj) || a < 0 || b < 0 || a >= nx || b >= nz) continue;
        int n = b * nx + a;
        if (done[n]) continue;
        done[n] = 1;
        if (z[n] <= h) z[n] = h + 1e-4;
        q.push({z[n], n});
      }
  }
}

int main(int argc, char** argv) {
  if (argc < 2) return 2;
  std::string mode = argv[1];
  if (mode == "dump" && argc >= 8) {
    double x0 = std::atof(argv[3]), z0 = std::atof(argv[4]), dx = std::atof(argv[5]);
    int nx = std::atoi(argv[6]), nz = std::atoi(argv[7]);
    if (argc > 8) prepareBed(argv[8]);
    std::vector<float> h(size_t(nx) * nz);
    for (int j = 0; j < nz; j++)
      for (int i = 0; i < nx; i++) h[size_t(j) * nx + i] = groundY(float(x0 + i * dx), float(z0 + j * dx));
    writeF(argv[2], h);
    return 0;
  }
  if (mode == "erode" && argc >= 12) {
    int nx = std::atoi(argv[4]), nz = std::atoi(argv[5]);
    double dx = std::atof(argv[6]);
    int steps = std::atoi(argv[7]);
    double K = std::atof(argv[8]), m = std::atof(argv[9]), D = std::atof(argv[10]), dt = std::atof(argv[11]);
    std::vector<float> in = readF(argv[2], size_t(nx) * nz);
    std::vector<double> z(in.begin(), in.end());
    size_t N = z.size();
    std::vector<int> rec(N);
    std::vector<double> dist(N), area(N);
    std::vector<int> order(N);
    for (int s = 0; s < steps; s++) {
      fill(z, nx, nz);
      // Steepest-descent receiver (D8).
      for (int j = 0; j < nz; j++)
        for (int i = 0; i < nx; i++) {
          int c = j * nx + i, best = c;
          double bs = 0, bd = 0;
          for (int dj = -1; dj <= 1; dj++)
            for (int di = -1; di <= 1; di++) {
              int a = i + di, b = j + dj;
              if ((!di && !dj) || a < 0 || b < 0 || a >= nx || b >= nz) continue;
              double L = dx * std::sqrt(double(di * di + dj * dj)), sl = (z[c] - z[b * nx + a]) / L;
              if (sl > bs) bs = sl, best = b * nx + a, bd = L;
            }
          rec[c] = best;
          dist[c] = bd;
        }
      // Stack: cells sorted by height (receivers are lower after filling).
      for (size_t c = 0; c < N; c++) order[c] = int(c);
      std::sort(order.begin(), order.end(), [&](int a, int b) { return z[a] > z[b]; });
      std::fill(area.begin(), area.end(), dx * dx);
      for (int c : order)
        if (rec[c] != c) area[rec[c]] += area[c];
      // Implicit stream power, n = 1 (Braun & Willett 2013): from the outlets upwards.
      for (auto it = order.rbegin(); it != order.rend(); ++it) {
        int c = *it, r = rec[c];
        if (r == c) continue;
        double f = K * dt * std::pow(area[c], m) / dist[c];
        z[c] = (z[c] + f * z[r]) / (1 + f);
      }
      // Hillslope diffusion (explicit, stable for D dt / dx^2 < .25), fixed boundary.
      if (D > 0) {
        std::vector<double> o = z;
        double k = D * dt / (dx * dx);
        for (int j = 1; j < nz - 1; j++)
          for (int i = 1; i < nx - 1; i++) {
            int c = j * nx + i;
            z[c] = o[c] + k * (o[c - 1] + o[c + 1] + o[c - nx] + o[c + nx] - 4 * o[c]);
          }
      }
    }
    std::vector<float> out(z.begin(), z.end());
    writeF(argv[3], out);
    return 0;
  }
  return 2;
}
