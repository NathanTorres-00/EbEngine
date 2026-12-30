// Lupine petal: per-pixel variance and prefiltering under the macro footprint.
//
// Ports the petal branch of Valley.metal (ids 7.5-9, lines ~330-350, with the
// EB_FEATURES & 262144 pigment/ridge/pollen block) and its lighting (shared
// Material.metal lobes incl. fuzz, sky SH, sun suns[0]) onto a tilted planar
// petal. Three shading modes:
//   truth      the material with every detail term at full strength (no LOD
//              fade): the strict reference after box-filtering 1024 samples;
//   current    the shipped shader, including detail = 1 - smoothstep(.3 mm,
//              1.6 mm, fw) which fades the terms *towards zero*, not towards
//              their mean;
//   candidate  prefiltered (Shaders/Look/lupine-prefilter.patch): exact
//              Fourier box filter of the sin^8 vein and sin^12 ridge (finite
//              series), value noise attenuated towards its mean by its
//              measured box-filter response, pollen threshold widened.
// The pixel footprint uses the exact screen Jacobian of the plane, as
// dfdx/dfdy give it in Metal.
//
// Usage: lupine study <out.json> [threads]
//        lupine image <out-prefix> <fw_mm> <spp_current> <spp_candidate> [threads]
#include <cstdlib>
#include <string>
#include "ebref.h"
#include "../../../Simulation/waterfall/src/valley_port.h"

using namespace ebref;
using namespace vport;

static const V3 SUNL = normalize(V3(-0.65, 0.36, 0.61));
static const V3 SUN = V3(7.4, 5.57, 3.44) * 0.83;
static SkyField AIR;

// ---------------------------------------------------------------- noise filter
// Box-filter response of River.metal noise() along one axis: std of the
// average over a segment of w cells divided by the std of the noise itself.
// A smooth field keeps its variance for w << 1 and loses it as 1/w for
// w >> 1: A1(w) = (1 + w^2 / (2.47 + 1.14 w))^(-1/2), fitted offline to the
// ratios measured at start-up (they are written to the study JSON; max error
// 0.024 over w = 0.25..8). The same constants are in the Metal candidate.
static double K_NOISE = 0.9;  // single-parameter fit kept for the record
static std::vector<double> RATIOS;
static double noiseModel(double w) { return 1 / std::sqrt(1 + w * w / (2.47 + 1.14 * w)); }
// Statistical prefiltering only matches the variance of the box average, not its
// value, so it is switched on gradually above half a cell where film samples
// alone would alias.
static double noiseResponse(double w) { return mix(1.0, noiseModel(w), smoothstep(.5, 1.5, w)); }
// Film samples already average within the pixel; prefiltering over the whole
// pixel on top of that would filter twice. Filter over half the footprint.
static const double PREFILTER_SCALE = 0.5;
static void fitNoiseResponse(double& kOut, double& varOut) {
  Rng rng(5, 6);
  const int P = 4000;
  std::vector<double> ws = {0.25, 0.5, 1, 2, 4, 8};
  std::vector<double> ratio;
  double s1 = 0, s2 = 0;
  for (int i = 0; i < 20000; i++) {
    double v = noise({rng.uniform() * 1000, rng.uniform() * 1000});
    s1 += v, s2 += v * v;
  }
  double var0 = s2 / 20000 - (s1 / 20000) * (s1 / 20000);
  varOut = var0;
  for (double w : ws) {
    double a1 = 0, a2 = 0;
    for (int i = 0; i < P; i++) {
      double x = rng.uniform() * 1000, y = rng.uniform() * 1000, ang = rng.uniform() * 2 * kPi;
      double dx = std::cos(ang), dy = std::sin(ang), m = 0;
      const int S = 64;
      for (int k = 0; k < S; k++) {
        double t = ((k + .5) / S - .5) * w;
        m += noise({x + dx * t, y + dy * t});
      }
      m /= S;
      a1 += m, a2 += m * m;
    }
    double var = a2 / P - (a1 / P) * (a1 / P);
    ratio.push_back(std::sqrt(var / var0));
  }
  // Fit 1/r^2 - 1 = w / K  (least squares through the origin).
  double num = 0, den = 0;
  for (size_t i = 0; i < ws.size(); i++) {
    double y = 1 / (ratio[i] * ratio[i]) - 1, x = ws[i];
    num += x * y, den += y * y;
  }
  kOut = num / den;
  RATIOS = ratio;
}

// ---------------------------------------------------------------- petal shading
enum Mode { TRUTH, CURRENT, CANDIDATE };
struct Footprint { V3 dpx, dpy; };  // world-space change across one pixel in x and y

static double sin8Filtered(double phi, double dx, double dy) {
  static const double a[5] = {.2734375, -.4375, .21875, -.0625, .0078125};
  double r = a[0];
  for (int k = 1; k <= 4; k++) {
    auto sinc = [](double u) { return std::fabs(u) < 1e-6 ? 1.0 : std::sin(u) / u; };
    r += a[k] * std::cos(2 * k * phi) * sinc(k * dx) * sinc(k * dy);
  }
  return std::max(0.0, r);
}
static double sin12Filtered(double phi, double dx, double dy) {
  static const double a[7] = {.2255859375, -.38671875, .24169921875, -.107421875, .0322265625, -.005859375, .00048828125};
  double r = a[0];
  for (int k = 1; k <= 6; k++) {
    auto sinc = [](double u) { return std::fabs(u) < 1e-6 ? 1.0 : std::sin(u) / u; };
    r += a[k] * std::cos(2 * k * phi) * sinc(k * dx) * sinc(k * dy);
  }
  return std::max(0.0, r);
}

static Surface petal(V3 p, V3 N, double t, double id, double fw, Mode mode, const Footprint& fp0) {
  Surface s;
  double detail = mode == CURRENT ? 1. - smoothstep(.0003, .0016, fw) : 1.0;
  double cell = noise(V2{p.x * 1500. + p.z * 900., p.y * 1500. + p.z * 900.});
  double broad = noise(V2{p.x * 130., p.y * 130.});
  double n3 = noise(V2{p.z * 900., p.y * 900.});
  double phiV = 260. * p.x + 190. * p.z + 1.2 * broad;
  double phiR = p.x * 470. + p.y * 165. + p.z * 360. + 3. * broad;
  double vein, ridge, cellF = cell, n3F = n3, pollenWiden = 0;
  if (mode == CANDIDATE) {
    // Footprint in each domain, as dfdx/dfdy would give it (broad is smooth at this scale).
    Footprint fp{fp0.dpx * PREFILTER_SCALE, fp0.dpy * PREFILTER_SCALE};
    auto dphi = [&](V3 d, double kx, double ky, double kz) { return kx * d.x + ky * d.y + kz * d.z; };
    double vx = dphi(fp.dpx, 260, 0, 190), vy = dphi(fp.dpy, 260, 0, 190);
    double rx = dphi(fp.dpx, 470, 165, 360), ry = dphi(fp.dpy, 470, 165, 360);
    vein = sin8Filtered(phiV, vx, vy);
    ridge = sin12Filtered(phiR, rx, ry);
    double cu = std::hypot(1500 * fp.dpx.x + 900 * fp.dpx.z, 1500 * fp.dpx.y + 900 * fp.dpx.z);
    double cv = std::hypot(1500 * fp.dpy.x + 900 * fp.dpy.z, 1500 * fp.dpy.y + 900 * fp.dpy.z);
    double ac = noiseResponse(cu) * noiseResponse(cv);
    cellF = .5 + (cell - .5) * ac;
    double nu = std::hypot(900 * fp.dpx.z, 900 * fp.dpx.y), nv = std::hypot(900 * fp.dpy.z, 900 * fp.dpy.y);
    n3F = .5 + (n3 - .5) * noiseResponse(nu) * noiseResponse(nv);
    pollenWiden = .5 * (1 - ac);  // widen the pollen threshold as the cell variance is filtered out
  } else {
    vein = std::pow(std::fabs(std::sin(phiV)), 8.);
    ridge = std::pow(std::fabs(std::sin(phiR)), 12.);
  }
  vein *= detail;
  double value = smoothstep(.40, 1.42, t + .15 * (broad - .5));
  s.base = mix(V3(.055, .030, .215), V3(.270, .175, .520), value);
  s.base *= (1. - .07 * vein) * (.90 + .18 * cellF * detail);
  double eye = 1. - smoothstep(.05, .36, std::fabs(id - 8.4));
  s.base = mix(s.base, V3(.80, .74, .60), eye * .85);
  s.through = mix(V3(.105, .050, .300), V3(.30, .20, .50), value) * (1. - .35 * vein);
  s.n = normalize(N + V3(cellF - .5, broad - .5, n3F - .5) * (detail * .20));
  s.rough = .58;
  s.fuzz = .45;
  // EB_FEATURES & 262144
  ridge *= detail;
  double pigment = smoothstep(.2, .8, broad) * (.5 + .5 * cellF);
  s.base *= mix(V3(.68, .62, .84), V3(1.23, .97, 1.10), pigment);
  s.base = mix(s.base, V3(.85, .61, .21), eye * detail * smoothstep(.59 - pollenWiden, .82 + pollenWiden, cellF));
  s.through *= 1. - .38 * ridge;
  s.fuzz = .56;
  s.rough = .50 + .12 * ridge;
  return s;
}
static V3 shadeSurface(const Surface& s, V3 Vd) {
  V3 open = AIR.mean(s.n);
  V3 back = AIR.mean(-s.n);
  V3 R = reflect(-Vd, s.n);
  V3 around = AIR.mean(R);
  return surfaceDirect(s, SUNL, Vd) * SUN + surfaceAmbient(s, Vd, open, back, around);
}

// ---------------------------------------------------------------- fixture
// A tilted petal plane 0.6 m in front of the camera, tint and the pale banner
// ("eye") varying across it. tanHalfY is set so that the footprint at the
// centre is fw_mm (the engine's fw = dist * target.w).
struct Fixture {
  V3 eye = V3(0), fwd = normalize(V3(0, .05, 1)), right, up, c = V3(0, .03, .6), n;
  double tanHalfY;
  int W, H;
  Fixture(double fwMM, int w, int h) : W(w), H(h) {
    right = normalize(cross(V3(0, 1, 0), fwd));
    up = cross(fwd, right);
    n = normalize(V3(.35, .25, -1));  // petal tilted towards the camera
    double dist = length(c - eye);
    tanHalfY = fwMM * 1e-3 * H / (2 * dist);
  }
  V3 dir(double sx, double sy) const {
    double nx = (2 * sx / W - 1) * tanHalfY * double(W) / H, ny = (1 - 2 * sy / H) * tanHalfY;
    return normalize(fwd + right * nx + up * ny);
  }
  V3 hit(V3 d) const { return eye + d * (dot(c - eye, n) / dot(d, n)); }
  double fw(V3 p) const { return length(p - eye) * 2 * tanHalfY / H; }
  V3 shade(double sx, double sy, Mode mode) const {
    V3 d = dir(sx, sy), p = hit(d);
    int px = int(sx), py = int(sy);
    Footprint fp{hit(dir(px + 1., py + .5)) - hit(dir(px + 0., py + .5)),
                 hit(dir(px + .5, py + 1.)) - hit(dir(px + .5, py + 0.))};
    V3 q = p - c;
    double a = dot(q, right), b = dot(q, up);
    double t = .95 + .25 * std::sin(a * 60.);                   // tint across petals
    double id = 8.0 + .45 * (.5 + .5 * std::sin(b * 45. + .7));  // banner (eye) bands
    Surface s = petal(p, n, t, id, fw(p), mode, fp);
    return shadeSurface(s, normalize(eye - p));
  }
};

// Per-pixel statistics of a single-sample estimator: mean and variance over
// n stratified sub-pixel positions (n = g*g).
static void pixelStats(const Fixture& f, int x, int y, Mode m, int g, V3& mean, double& varL) {
  V3 s = 0;
  double l1 = 0, l2 = 0;
  for (int j = 0; j < g; j++)
    for (int i = 0; i < g; i++) {
      V3 c = f.shade(x + (i + .5) / g, y + (j + .5) / g, m);
      s += c;
      double l = luminance(c);
      l1 += l, l2 += l * l;
    }
  double n = g * g;
  mean = s / n;
  varL = l2 / n - (l1 / n) * (l1 / n);
}

int main(int argc, char** argv) {
  if (argc < 3) {
    std::fprintf(stderr, "usage: lupine study <out.json> [threads] | lupine image <prefix> <fw_mm> <sppC> <sppK> [threads]\n");
    return 2;
  }
  AIR = SkyField::project(SUNL);
  double var0;
  fitNoiseResponse(K_NOISE, var0);
  std::string mode = argv[1];
  if (mode == "selftest") {  // deterministic checks of the prefilter maths
    int fail = 0;
    Rng rng(3, 4);
    double worst = 0;
    for (int i = 0; i < 200; i++) {
      double phi = rng.uniform() * 20, dx = rng.uniform() * 6 - 3, dy = rng.uniform() * 6 - 3;
      double m8 = 0, m12 = 0;
      const int S = 400;
      for (int a = 0; a < S; a++)
        for (int b = 0; b < S / 8; b++) {
          double ph = phi + ((a + .5) / S - .5) * dx + ((b + .5) / (S / 8) - .5) * dy;
          m8 += std::pow(std::sin(ph), 8.);
          m12 += std::pow(std::sin(ph), 12.);
        }
      m8 /= S * (S / 8);
      m12 /= S * (S / 8);
      worst = std::max({worst, std::fabs(m8 - sin8Filtered(phi, dx, dy)), std::fabs(m12 - sin12Filtered(phi, dx, dy))});
    }
    std::printf("lupine: Fourier box filter vs numeric average, worst |err| = %.2e\n", worst);
    if (worst > 2e-3) fail++;
    double z = std::fabs(sin8Filtered(.7, 0, 0) - std::pow(std::sin(.7), 8.)) + std::fabs(sin12Filtered(.7, 0, 0) - std::pow(std::sin(.7), 12.));
    if (z > 1e-12) { std::printf("FAIL zero-footprint series\n"); fail++; }
    double we[6] = {0.25, 0.5, 1, 2, 4, 8}, me = 0;
    for (int i = 0; i < 6; i++) me = std::max(me, std::fabs(noiseModel(we[i]) - RATIOS[i]));
    std::printf("lupine: noise box response model vs measurement, worst |err| = %.3f\n", me);
    if (me > .03) fail++;
    std::printf(fail ? "lupine tests FAILED\n" : "lupine: all tests passed\n");
    return fail ? 1 : 0;
  }
  if (mode == "study") {
    int threads = argc > 3 ? std::atoi(argv[3]) : 2;
    FILE* out = std::fopen(argv[2], "w");
    std::fprintf(out, "{\"noise_K\": %.5f, \"noise_variance\": %.6f, \"noise_ratio_w\": [0.25, 0.5, 1, 2, 4, 8], "
                      "\"noise_ratio_measured\": [%.4f, %.4f, %.4f, %.4f, %.4f, %.4f], \"footprints\": [\n",
                 K_NOISE, var0, RATIOS[0], RATIOS[1], RATIOS[2], RATIOS[3], RATIOS[4], RATIOS[5]);
    std::vector<double> fws = {0.10, 0.15, 0.23, 0.35, 0.5, 0.8, 1.2, 1.8, 2.7};
    for (size_t k = 0; k < fws.size(); k++) {
      Fixture f(fws[k], 96, 96);
      // Per-pixel mean and single-sample variance: truth from 32x32 sub-pixel positions,
      // current and candidate from 16x16 (stored in image channels: x mean luma, y variance).
      Image iT = parallelImage(f.W, f.H, threads, [&](int x, int y) { V3 m; double v; pixelStats(f, x, y, TRUTH, 32, m, v); return V3(luminance(m), v, 0); });
      Image iC = parallelImage(f.W, f.H, threads, [&](int x, int y) { V3 m; double v; pixelStats(f, x, y, CURRENT, 16, m, v); return V3(luminance(m), v, 0); });
      Image iK = parallelImage(f.W, f.H, threads, [&](int x, int y) { V3 m; double v; pixelStats(f, x, y, CANDIDATE, 16, m, v); return V3(luminance(m), v, 0); });
      double sumT = 0, sVarT = 0, sVarC = 0, sVarK = 0, sBC = 0, sBK = 0;
      int n = f.W * f.H;
      for (int y = 0; y < f.H; y++)
        for (int x = 0; x < f.W; x++) {
          V3 t = iT.get(x, y), c = iC.get(x, y), q = iK.get(x, y);
          sumT += t.x;
          sVarT += t.y;
          sVarC += c.y;
          sVarK += q.y;
          sBC += (c.x - t.x) * (c.x - t.x);
          sBK += (q.x - t.x) * (q.x - t.x);
        }
      std::fprintf(out,
                   "  {\"fw_mm\": %.3f, \"mean_luma_truth\": %.6f, \"var_truth\": %.8g, \"var_current\": %.8g, "
                   "\"var_candidate\": %.8g, \"bias2_current\": %.8g, \"bias2_candidate\": %.8g, "
                   "\"mean_luma_current\": %.6f, \"mean_luma_candidate\": %.6f}%s\n",
                   fws[k], sumT / n, sVarT / n, sVarC / n, sVarK / n, sBC / n, sBK / n,
                   [&] { double s = 0; for (int y = 0; y < f.H; y++) for (int x = 0; x < f.W; x++) s += iC.get(x, y).x; return s / n; }(),
                   [&] { double s = 0; for (int y = 0; y < f.H; y++) for (int x = 0; x < f.W; x++) s += iK.get(x, y).x; return s / n; }(),
                   k + 1 < fws.size() ? "," : "");
      std::fprintf(stderr, "fw %.2f mm done\n", fws[k]);
    }
    std::fprintf(out, "]}\n");
    std::fclose(out);
    return 0;
  }
  if (mode == "ref" && argc >= 6) {  // reference set: truth only, one seed (Reference/refs/make_refs.py)
    std::string path = argv[2];
    double fw = std::atof(argv[3]);
    int spp = std::atoi(argv[4]);
    uint64_t seed = std::strtoull(argv[5], nullptr, 10);
    int threads = argc > 6 ? std::atoi(argv[6]) : 2;
    Fixture f(fw, 384, 216);
    Image t = parallelImage(f.W, f.H, threads, [&](int x, int y) {
      V3 s = 0;
      for (int k = 0; k < spp; k++) {
        Rng rng = pixelRng(seed, x, y, k);
        s += f.shade(x + rng.uniform(), y + rng.uniform(), TRUTH);
      }
      return s / double(spp);
    });
    writePFM(path, t);
    return 0;
  }
  if (mode == "image" && argc >= 6) {
    std::string prefix = argv[2];
    double fw = std::atof(argv[3]);
    int sc = std::atoi(argv[4]), sk = std::atoi(argv[5]), threads = argc > 6 ? std::atoi(argv[6]) : 2;
    Fixture f(fw, 384, 216);
    auto renderMode = [&](Mode m, int spp, uint64_t seed) {
      return parallelImage(f.W, f.H, threads, [&](int x, int y) {
        V3 s = 0;
        int g = int(std::lround(std::sqrt(double(spp))));
        for (int k = 0; k < spp; k++) {
          Rng rng = pixelRng(seed, x, y, k);
          double jx = rng.uniform(), jy = rng.uniform();
          if (g * g == spp) jx = (k % g + jx) / g, jy = (k / g + jy) / g;
          s += f.shade(x + jx, y + jy, m);
        }
        return s / double(spp);
      });
    };
    Image t = renderMode(TRUTH, 1024, 1), c = renderMode(CURRENT, sc, 2), k = renderMode(CANDIDATE, sk, 3);
    writePFM(prefix + "-truth.pfm", t);
    writePNG(prefix + "-truth.png", t, 1.4);
    writePFM(prefix + "-current.pfm", c);
    writePNG(prefix + "-current.png", c, 1.4);
    writePFM(prefix + "-candidate.pfm", k);
    writePNG(prefix + "-candidate.png", k, 1.4);
    std::printf("{\"noise_K\": %.5f}\n", K_NOISE);
    return 0;
  }
  return 2;
}
