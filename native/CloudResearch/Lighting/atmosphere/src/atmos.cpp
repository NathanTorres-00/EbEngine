// Atmosphere study: Hillaire-2020 style LUTs (atmosphere_model.h) validated
// against brute-force references, and compared with the engine's sky/fog.
//
//   validate <out.json> [threads]   numbers for the evidence file
//   images <prefix> [threads]       equirectangular upper-hemisphere previews
//
// Brute-force references:
//   - transmittance: 512-step midpoint optical depth;
//   - single scattering: the same integrator with 512 quadratic steps and no
//     multiple-scattering term, and an analog Monte Carlo with one bounce;
//   - full radiance: analog Monte Carlo path tracing per channel (delta
//     tracking with a ground-level majorant, Rayleigh/Mie/absorption events,
//     sun next-event estimation with numerically integrated transmittance and
//     a hard planet shadow, Lambert ground with albedo .3).
#include <atomic>
#include <cstdlib>
#include <string>
#include <thread>
#include "atmosphere_model.h"
#include "../../../Simulation/waterfall/src/valley_port.h"

using namespace atmo;
using ebref::Rng;

static const double CAM_ALT = 500;  // m

static double sunT(const Params& P, V3 pos, V3 sun, int c) {
  double r = ebref::length(pos), mu = ebref::dot(pos, sun) / r, tg;
  if (hitsGround(P, r, mu, tg)) return 0;
  return std::exp(-opticalDepth(P, r, mu, distToTop(P, r, mu), 128)[c]);
}

// Analog MC estimate of radiance (channel c) arriving at the camera along w.
// tmaxFirst truncates the first segment (aerial perspective); maxScatter = 1 gives single scattering.
static double mcRadiance(const Params& P, double r0, V3 w, V3 sun, int c, Rng& rng, double tmaxFirst, int maxScatter) {
  Medium m0 = sampleMedium(P, 0);
  double M = m0.extinction[c] + P.ozone[c];  // majorant: extinction decreases with altitude except ozone
  V3 pos(0, r0, 0), dir = w;
  double beta = 1, L = 0;
  bool first = true;
  for (int bounce = 0; bounce < 64; bounce++) {
    double r = ebref::length(pos), mu = ebref::dot(pos, dir) / r, tg = 0;
    bool ground = hitsGround(P, r, mu, tg);
    double tb = ground ? tg : distToTop(P, r, mu);
    bool truncated = false;
    if (first && tmaxFirst < tb) tb = tmaxFirst, truncated = true;
    double t = 0;
    int event = 0;  // 0 none, 1 Rayleigh, 2 Mie, 3 absorbed
    for (;;) {
      t -= std::log(1 - rng.uniform()) / M;
      if (t >= tb) break;
      V3 p = pos + dir * t;
      Medium m = sampleMedium(P, ebref::length(p) - P.Rg);
      double u = rng.uniform() * M;
      if (u < m.scatterR[c]) { event = 1; break; }
      if (u < m.scatterR[c] + m.scatterM) { event = 2; break; }
      if (u < m.extinction[c]) { event = 3; break; }
    }
    if (event == 3) break;
    if (event == 0) {
      if (!ground || truncated || maxScatter == 1) break;  // single-scattering mode: atmosphere only
      V3 gp = pos + dir * tg, n = ebref::normalize(gp);
      double muS = ebref::dot(n, sun);
      if (muS > 0) L += beta * P.groundAlbedo[c] / kPi * muS * sunT(P, gp + n * 1.0, sun, c);
      dir = ebref::cosineHemisphere(n, rng.uniform(), rng.uniform());
      beta *= P.groundAlbedo[c];
      pos = gp + n * 1.0;
      first = false;
      continue;
    }
    V3 p = pos + dir * t;
    double cs = ebref::dot(dir, sun);
    double ph = event == 1 ? rayleighPhase(cs) : miePhase(cs, P.mieG);
    L += beta * ph * sunT(P, p, sun, c);
    if (bounce + 1 >= maxScatter) break;
    V3 nd = ebref::uniformSphere(rng.uniform(), rng.uniform());
    double c2 = ebref::dot(dir, nd);
    beta *= (event == 1 ? rayleighPhase(c2) : miePhase(c2, P.mieG)) * 4 * kPi;
    dir = nd;
    pos = p;
    first = false;
  }
  return L;
}
static V3 mc(const Params& P, double r0, V3 w, V3 sun, int paths, uint64_t seed, double tmaxFirst = 1e12,
             int maxScatter = 64) {
  V3 out;
  for (int c = 0; c < 3; c++) {
    double s = 0;
    for (int i = 0; i < paths; i++) {
      Rng rng = ebref::pixelRng(seed, c, i, 0);
      s += mcRadiance(P, r0, w, sun, c, rng, tmaxFirst, maxScatter);
    }
    out[c] = s / paths;
  }
  return out;
}
// Engine sky without clouds: River.metal sky() air and glow terms (STAGE >= 6, WEATHER 0).
static V3 engineClearSky(V3 d, V3 L) {
  using namespace vport;
  double mu = saturate(ebref::dot(d, L)), alt = std::max(.04, d.y);
  V3 air = mix(V3(.89, 1.01, 1.16), V3(.056, .225, .51), smoothstep(.01, .53, alt));
  V3 glow = V3(1., .57, .26) * (std::pow(mu, 11.) * .74 + std::pow(mu, 170.) * 1.7);
  return air + glow;
}

template <class Fn>
static void parallelFor(int n, int threads, Fn&& fn) {
  std::atomic<int> next{0};
  auto work = [&]() { for (int i; (i = next.fetch_add(1)) < n;) fn(i); };
  std::vector<std::thread> pool;
  for (int t = 1; t < threads; t++) pool.emplace_back(work);
  work();
  for (auto& t : pool) t.join();
}

int main(int argc, char** argv) {
  if (argc < 3) {
    std::fprintf(stderr, "usage: atmos validate <out.json> [threads] | atmos images <prefix> [threads]\n");
    return 2;
  }
  std::string mode = argv[1];
  int threads = argc > 3 ? std::atoi(argv[3]) : 2;
  Params P;
  LUT2 T = buildTransmittance(P);
  LUT2 M = buildMultiScattering(P, T);
  double r0 = P.Rg + CAM_ALT;
  if (mode == "validate") {
    FILE* f = std::fopen(argv[2], "w");
    std::fprintf(f, "{\n");
    // 1. Transmittance LUT vs brute force.
    {
      double worst = 0, sum = 0;
      int n = 0;
      for (int i = 0; i < 40; i++)
        for (int j = 0; j < 40; j++) {
          double h = 50e3 * std::pow(i / 39.0, 2), mu = -0.2 + 1.2 * j / 39.0, r = P.Rg + h, tg;
          if (hitsGround(P, r, mu, tg)) continue;
          V3 a = transmittanceToTop(P, T, r, mu), b = ebref::vexp(-opticalDepth(P, r, mu, distToTop(P, r, mu), 512));
          for (int c = 0; c < 3; c++) {
            double e = std::fabs(a[c] - b[c]);
            worst = std::max(worst, e), sum += e, n++;
          }
        }
      std::fprintf(f, " \"transmittance_lut\": {\"max_abs_error\": %.3g, \"mean_abs_error\": %.3g, \"samples\": %d},\n",
                   worst, sum / n, n);
    }
    // 2./3. Sky radiance: LUT (sky view) vs MC, single-scattering checks, for three sun elevations.
    std::vector<double> sunElev = {5, 22, 60}, elev = {-2, .5, 2, 5, 10, 20, 35, 55, 80}, az = {0, 30, 60, 90, 135, 180};
    std::fprintf(f, " \"sky\": [\n");
    for (size_t s = 0; s < sunElev.size(); s++) {
      V3 sun = dirFrom(sunElev[s] * kPi / 180, 0);
      LUT2 S = buildSkyView(P, T, M, r0, sun);
      struct Row { double e, a; V3 lut, direct, mcv, ss, ssmc, eng; };
      std::vector<Row> rows(elev.size() * az.size());
      parallelFor(int(rows.size()), threads, [&](int i) {
        Row& R = rows[i];
        R.e = elev[i / az.size()];
        R.a = az[i % az.size()];
        double e = R.e * kPi / 180, a = R.a * kPi / 180;
        V3 w = dirFrom(e, a);
        R.lut = skyFromLUT(P, S, r0, e, a);
        R.direct = integrate(P, T, &M, r0, w, sun, 1e12, 256, true).L;  // same model, no LUT interpolation
        R.mcv = mc(P, r0, w, sun, 16384, 1000 + i);
        R.ss = integrate(P, T, nullptr, r0, w, sun, 1e12, 512, false).L;
        R.ssmc = mc(P, r0, w, sun, 16384, 5000 + i, 1e12, 1);
        R.eng = engineClearSky(w, sun);
      });
      std::fprintf(f, "  {\"sun_elevation_deg\": %.1f, \"directions\": [\n", sunElev[s]);
      for (size_t i = 0; i < rows.size(); i++) {
        const Row& R = rows[i];
        auto v = [](V3 x) {
          static char b[96];
          std::snprintf(b, sizeof b, "[%.6g, %.6g, %.6g]", x.x, x.y, x.z);
          return std::string(b);
        };
        std::fprintf(f, "   {\"elev\": %.1f, \"azim\": %.0f, \"lut\": %s, \"direct\": %s, \"mc\": %s, \"single\": %s, "
                        "\"single_mc\": %s, \"engine\": %s}%s\n",
                     R.e, R.a, v(R.lut).c_str(), v(R.direct).c_str(), v(R.mcv).c_str(), v(R.ss).c_str(),
                     v(R.ssmc).c_str(), v(R.eng).c_str(), i + 1 < rows.size() ? "," : "");
      }
      std::fprintf(f, "  ]}%s\n", s + 1 < sunElev.size() ? "," : "");
      std::fprintf(stderr, "sun %.0f deg done\n", sunElev[s]);
    }
    std::fprintf(f, " ],\n");
    // 4. Aerial perspective along near-horizontal views (sun 22 deg).
    {
      V3 sun = dirFrom(22 * kPi / 180, 0);
      std::vector<double> dist = {500, 2000, 8000, 30000}, azs = {0, 90, 180};
      std::fprintf(f, " \"aerial\": [\n");
      std::vector<std::string> lines(dist.size() * azs.size());
      parallelFor(int(lines.size()), threads, [&](int i) {
        double d = dist[i / azs.size()], a = azs[i % azs.size()] * kPi / 180;
        V3 w = dirFrom(1 * kPi / 180, a);
        Integral I = integrate(P, T, &M, r0, w, sun, d, 32, false);
        V3 Tex = ebref::vexp(-opticalDepth(P, r0, w.y, d, 512));
        V3 Lmc = mc(P, r0, w, sun, 65536, 9000 + i, d);
        char b[512];
        std::snprintf(b, sizeof b,
                      "  {\"distance_m\": %.0f, \"azim\": %.0f, \"lut_L\": [%.6g, %.6g, %.6g], \"mc_L\": [%.6g, %.6g, %.6g], "
                      "\"lut_T\": [%.6g, %.6g, %.6g], \"exact_T\": [%.6g, %.6g, %.6g]}",
                      d, azs[i % azs.size()], I.L.x, I.L.y, I.L.z, Lmc.x, Lmc.y, Lmc.z, I.T.x, I.T.y, I.T.z, Tex.x,
                      Tex.y, Tex.z);
        lines[i] = b;
      });
      for (size_t i = 0; i < lines.size(); i++) std::fprintf(f, "%s%s\n", lines[i].c_str(), i + 1 < lines.size() ? "," : "");
      std::fprintf(f, " ]\n}\n");
    }
    std::fclose(f);
    return 0;
  }
  if (mode == "images") {
    std::string prefix = argv[2];
    V3 sun = dirFrom(22 * kPi / 180, 0);
    LUT2 S = buildSkyView(P, T, M, r0, sun);
    const int W = 384, H = 96;  // azimuth -180..180, elevation 0..90 (row 0 = zenith)
    ebref::Image lut(W, H), eng(W, H), ref(W / 4, H / 4);
    for (int y = 0; y < H; y++)
      for (int x = 0; x < W; x++) {
        double e = (1 - (y + .5) / H) * kPi / 2, a = ((x + .5) / W * 2 - 1) * kPi;
        lut.set(x, y, skyFromLUT(P, S, r0, e, a));
        eng.set(x, y, engineClearSky(dirFrom(e, a), sun));
      }
    parallelFor((W / 4) * (H / 4), threads, [&](int i) {
      int x = i % (W / 4), y = i / (W / 4);
      double e = (1 - (y + .5) / (H / 4)) * kPi / 2, a = ((x + .5) / (W / 4) * 2 - 1) * kPi;
      ref.set(x, y, mc(P, r0, dirFrom(e, a), sun, 512, 20000 + i));
    });
    // Physical sky in engine units: scale so the zenith luminance matches the engine's.
    double k = ebref::luminance(engineClearSky(V3(0, 1, 0), sun)) /
               ebref::luminance(integrate(P, T, &M, r0, V3(0, 1, 0), sun, 1e12, 64, true).L);
    for (auto& v : lut.px) v *= float(k);
    for (auto& v : ref.px) v *= float(k);
    ebref::writePFM(prefix + "-lut.pfm", lut);
    ebref::writePNG(prefix + "-lut.png", lut, 1.2);
    ebref::writePFM(prefix + "-engine.pfm", eng);
    ebref::writePNG(prefix + "-engine.png", eng, 1.2);
    ebref::writePFM(prefix + "-mc.pfm", ref);
    ebref::writePNG(prefix + "-mc.png", ref, 1.2);
    std::printf("{\"engine_units_scale\": %.6g}\n", k);
    return 0;
  }
  return 2;
}
