// Leaf transmission and backlight: ebref reference slab vs CPU ports of the
// engine's three leaf transmission rules.
//
// Reference (hypothesized physical model): a 0.25 mm lamina, smooth cuticle
// (dielectric, n = 1.45) around a homogeneous scattering mesophyll (scattering
// optical thickness 4, Henyey-Greenstein g = .7) whose RGB absorption is
// solved by bisection so that the normal-incidence hemispherical transmittance
// matches a typical fresh green leaf integrated to Rec.709 primaries
// (T = .045, .080, .015); the scattering thickness is solved so that the green
// reflectance matches R = .100 (red and blue reflectance then follow from the
// model and are checked against R = .065, .040). Lit by a sun disc of 8 degrees radius
// in the environment (ebref has no sun NEE through specular chains), radiance
// per unit irradiance.
//
// Engine ports (native/Phase6731):
//   valley     Valley.metal broad leaf (id 4..4.9) through/base, Material.metal
//              surfaceDirect (diffuse transmission through * |n.l| * seen * couple / pi);
//   transport  Transport.metal leaf rule: direct |n.l| * base * (.54,.38,.12) / pi,
//              path transmission p = .32 with weight base * (.54,.38,.12) / .32.
//
// Usage: leaf calibrate <out.json> [threads]
//        leaf bsdf <sigmaA_r,g,b> <out.json> [threads] [samples]
//        leaf selftest
#include <cstring>
#include "ebref.h"
#include "../../../Simulation/waterfall/src/valley_port.h"

using namespace ebref;

static const double kD = 2.5e-4, kIor = 1.45, kG = .7, kDisc = 8.0 * kPi / 180;
// Scattering optical thickness: solved (outer bisection in Materials/leaf/analyze.py) so that the
// green R/T ratio matches the target; EB_LEAF_TAUS overrides the default.
static const double kTauS = std::getenv("EB_LEAF_TAUS") ? std::atof(std::getenv("EB_LEAF_TAUS")) : 4.0;
static const V3 kTargetT(.045, .080, .015), kTargetR(.065, .100, .040);

struct Leaf {
  Scene sc;
  Leaf(V3 sigA, V3 sunDir) {
    Medium m;
    m.sigmaS = V3(kTauS / kD);
    m.sigmaA = sigA / kD;  // sigA given as optical thickness per channel
    m.g = kG;
    int mi = sc.addMedium(m);
    Material d;
    d.type = Mat::Dielectric;
    sc.add(std::make_shared<Box>(V3(-10, -kD, -10), V3(10, 0, 10)), sc.addMaterial(d), mi, -1, kIor, 1.0);
    double cosMax = std::cos(kDisc), omega = 2 * kPi * (1 - cosMax);
    sc.env = [sunDir, cosMax, omega](const V3& w) { return dot(w, sunDir) > cosMax ? V3(1 / omega) : V3(0); };
  }
  // Mean radiance seen from direction wo (unit, pointing from the leaf to the camera).
  V3 radiance(V3 wo, int n, uint64_t seed, int threads) const {
    std::vector<V3> part(threads, V3(0));
    std::vector<std::thread> pool;
    Settings st;
    st.maxDepth = 512;
    st.rrStart = 64;
    for (int t = 0; t < threads; t++)
      pool.emplace_back([&, t]() {
        for (int k = t; k < n; k += threads) {
          Rng rng = pixelRng(seed, k, 0, 0);
          V3 c = Li(sc, Ray{wo * 1.0, -wo}, -1, rng, st);
          if (std::isfinite(c.x + c.y + c.z)) part[t] += c;
        }
      });
    for (auto& p : pool) p.join();
    V3 s = 0;
    for (auto& p : part) s += p;
    return s / double(n);
  }
};
static V3 dirAt(double thetaDeg, bool front, double phiSign = 1) {  // in the x-y plane, +y = front side
  double t = thetaDeg * kPi / 180;
  return normalize(V3(phiSign * std::sin(t), (front ? 1 : -1) * std::cos(t), 0));
}
// Hemispherical transmittance (sun behind at normal incidence, camera in front) and
// reflectance (sun in front), by midpoint quadrature in mu = cos(theta_o).
static void hemispherical(V3 sigA, int n, int threads, V3& T, V3& R, uint64_t seed = 7) {
  const int bins = 16;
  T = R = 0;
  Leaf back(sigA, V3(0, -1, 0)), front(sigA, V3(0, 1, 0));
  for (int b = 0; b < bins; b++) {
    double mu = (b + .5) / bins, th = std::acos(mu) * 180 / kPi;
    V3 wo = dirAt(th, true);
    T += back.radiance(wo, n, seed + b, threads) * (2 * kPi * mu / bins);
    R += front.radiance(wo, n, seed + 100 + b, threads) * (2 * kPi * mu / bins);
  }
}

// ---------------------------------------------------------------- engine ports
struct EngineLeaf { V3 base, through; double rough, fuzz; };
static EngineLeaf valleyLeaf() {  // Valley.metal id 4..4.9 at the lamina (vein = 0), mean noise
  double age = .5, u = .5, net = .5;
  EngineLeaf e;
  e.base = vport::mix(V3(.050, .098, .022), V3(.105, .148, .036), .55 * age + .25 * u + .10 * net);
  e.through = V3(.170, .250, .030) * (.9 + .14 * net);
  e.rough = .40 + .14 * age;
  e.fuzz = .12;
  return e;
}
static V3 valleyRadiance(V3 wo, V3 sunDir) {  // per unit irradiance; sunDir points to the sun
  EngineLeaf e = valleyLeaf();
  vport::Surface s;
  s.base = e.base;
  s.through = e.through;
  s.rough = e.rough;
  s.fuzz = e.fuzz;
  s.n = V3(0, 1, 0);
  return vport::surfaceDirect(s, sunDir, wo);
}
static V3 transportRadiance(V3 wo, V3 sunDir) {
  EngineLeaf e = valleyLeaf();
  double nl = sunDir.y;
  (void)wo;
  V3 kd = nl > 0 ? e.base * .68 : e.base * V3(.54, .38, .12);  // leaf: diffuse = base * .68
  return kd * std::fabs(nl) / kPi;
}

int main(int argc, char** argv) {
  if (argc < 2) return 2;
  std::string mode = argv[1];
  if (mode == "selftest") {
    int fail = 0;
    // A clear lamina (no scattering, no absorption) transmits 1 - R_fresnel twice, with
    // multiple internal reflections: T = (1-F)^2 / (1 - F^2) = (1-F)/(1+F) at normal incidence.
    Scene sc;
    Medium m;
    m.sigmaS = V3(0);
    m.sigmaA = V3(0);
    int mi = sc.addMedium(m);
    Material d;
    d.type = Mat::Dielectric;
    sc.add(std::make_shared<Box>(V3(-10, -kD, -10), V3(10, 0, 10)), sc.addMaterial(d), mi, -1, kIor, 1.0);
    sc.env = [](const V3& w) { return w.y < -.999 ? V3(1) : V3(0); };
    double F = std::pow((kIor - 1) / (kIor + 1), 2), want = (1 - F) / (1 + F);
    V3 s = 0;
    const int N = 20000;
    for (int k = 0; k < N; k++) {
      Rng rng = pixelRng(3, k, 0, 0);
      s += Li(sc, Ray{V3(0, 1, 0), V3(0, -1, 0)}, -1, rng);
    }
    s = s / double(N);
    double se = std::sqrt(want * (1 - want) / N);
    std::printf("leaf selftest: clear lamina T %.4f vs %.4f (se %.4f)\n", s.y, want, se);
    if (std::fabs(s.y - want) > 5 * se) fail++;
    // Engine port: the Valley rule's hemispherical transmittance equals through up to its
    // coupling factors (within 10%).
    V3 Te = 0;
    for (int b = 0; b < 64; b++) {
      double mu = (b + .5) / 64;
      Te += valleyRadiance(dirAt(std::acos(mu) * 180 / kPi, true), V3(0, -1, 0)) * (2 * kPi * mu / 64);
    }
    EngineLeaf e = valleyLeaf();
    std::printf("valley port: T_hem %.4f vs through %.4f\n", Te.y, e.through.y);
    if (std::fabs(Te.y / e.through.y - 1) > .1) fail++;
    std::printf(fail ? "leaf selftest FAIL\n" : "leaf selftest PASS\n");
    return fail ? 1 : 0;
  }
  if (mode == "calibrate" && argc >= 3) {
    int threads = argc > 3 ? std::atoi(argv[3]) : 2;
    V3 lo(0), hi(4);  // absorption optical thickness per channel
    V3 T, R;
    for (int it = 0; it < 11; it++) {
      V3 mid = (lo + hi) * .5;
      hemispherical(mid, 12000, threads, T, R, 99);  // same seeds as the final check (common random numbers)
      for (int c = 0; c < 3; c++) (T[c] > kTargetT[c] ? lo[c] : hi[c]) = mid[c];
    }
    V3 sa = (lo + hi) * .5;
    hemispherical(sa, 20000, threads, T, R, 99);
    FILE* f = std::fopen(argv[2], "w");
    std::fprintf(f, "{\"sigma_a_optical_thickness\": [%.6f, %.6f, %.6f], \"T_hem\": [%.5f, %.5f, %.5f], "
                    "\"R_hem\": [%.5f, %.5f, %.5f], \"target_T\": [%.3f, %.3f, %.3f], \"target_R\": [%.3f, %.3f, %.3f], "
                    "\"thickness_m\": %g, \"ior\": %g, \"tau_s\": %g, \"g\": %g, \"sun_disc_deg\": 8}\n",
                 sa.x, sa.y, sa.z, T.x, T.y, T.z, R.x, R.y, R.z, kTargetT.x, kTargetT.y, kTargetT.z, kTargetR.x,
                 kTargetR.y, kTargetR.z, kD, kIor, kTauS, kG);
    std::fclose(f);
    std::printf("sigmaA %g %g %g T %g %g %g R %g %g %g\n", sa.x, sa.y, sa.z, T.x, T.y, T.z, R.x, R.y, R.z);
    return 0;
  }
  if (mode == "bsdf" && argc >= 4) {
    V3 sa;
    if (std::sscanf(argv[2], "%lf,%lf,%lf", &sa.x, &sa.y, &sa.z) != 3) return 2;
    int threads = argc > 4 ? std::atoi(argv[4]) : 2, n = argc > 5 ? std::atoi(argv[5]) : 20000;
    FILE* f = std::fopen(argv[3], "w");
    std::fprintf(f, "{\"rows\": [\n");
    bool first = true;
    // Backlit: sun behind at theta_i (azimuth -x), camera in front at signed theta_o in the
    // incidence plane (+ = forward, along the transmitted direction). Front-lit: sun in front.
    for (int lit = 0; lit < 2; lit++)
      for (double ti : {0.0, 45.0, 70.0}) {
        V3 sun = lit == 0 ? dirAt(ti, false, -1) : dirAt(ti, true, -1);
        Leaf leaf(sa, sun);
        for (double to = -85; to <= 85.1; to += 5) {
          V3 wo = dirAt(std::fabs(to), true, to >= 0 ? 1 : -1);
          V3 r = leaf.radiance(wo, n, 1000 + uint64_t(ti) * 7 + uint64_t(to + 90) + 500 * lit, threads);
          V3 ev = valleyRadiance(wo, sun), et = transportRadiance(wo, sun);
          std::fprintf(f, "%s{\"lit\": \"%s\", \"theta_i\": %g, \"theta_o\": %g, \"ref\": [%.6f, %.6f, %.6f], "
                          "\"valley\": [%.6f, %.6f, %.6f], \"transport\": [%.6f, %.6f, %.6f]}",
                       first ? "" : ",\n", lit ? "front" : "back", ti, to, r.x, r.y, r.z, ev.x, ev.y, ev.z, et.x,
                       et.y, et.z);
          first = false;
        }
      }
    EngineLeaf e = valleyLeaf();
    std::fprintf(f, "\n], \"valley_base\": [%.5f, %.5f, %.5f], \"valley_through\": [%.5f, %.5f, %.5f]}\n", e.base.x,
                 e.base.y, e.base.z, e.through.x, e.through.y, e.through.z);
    std::fclose(f);
    return 0;
  }
  return 2;
}
