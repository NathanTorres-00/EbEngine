// Deterministic tests for the ebref reference path tracer.
// Build and run: native/CloudResearch/Reference/build.sh test
#include "../include/ebref.h"
#include <cstdio>
#include <cstdlib>

using namespace ebref;
static int failures = 0;
#define CHECK(cond, ...)                         \
  do {                                           \
    if (!(cond)) {                               \
      std::printf("FAIL %s:%d ", __FILE__, __LINE__); \
      std::printf(__VA_ARGS__);                  \
      std::printf("\n");                         \
      failures++;                                \
    }                                            \
  } while (0)

static V3 meanCenter(const Image& im, int r) {
  V3 s = 0;
  int n = 0;
  for (int y = im.h / 2 - r; y <= im.h / 2 + r; y++)
    for (int x = im.w / 2 - r; x <= im.w / 2 + r; x++) s += im.get(x, y), n++;
  return s / double(n);
}
static Camera lookZ(double dist) {
  Camera c;
  c.eye = {0, 0, -dist};
  c.forward = {0, 0, 1};
  c.tanHalfY = 0.12;
  return c;
}

int main() {
  // 1. Fresnel at normal incidence and total internal reflection.
  {
    double f = fresnelDielectric(1, 1 / 1.333), e = std::pow((1.333 - 1) / (1.333 + 1), 2);
    CHECK(std::fabs(f - e) < 1e-12, "fresnel normal %g vs %g", f, e);
    CHECK(fresnelDielectric(std::cos(50 * kPi / 180), 1.333) == 1, "TIR expected beyond 48.6 deg");
    CHECK(fresnelDielectric(std::cos(47 * kPi / 180), 1.333) < 1, "no TIR below critical angle");
  }
  // 2. White furnace: Lambert sphere albedo 0.8 in a uniform environment.
  {
    Scene sc;
    Material m;
    m.albedo = 0.8;
    sc.add(std::make_shared<Sphere>(V3(0), 1.0), sc.addMaterial(m));
    sc.env = [](const V3&) { return V3(1); };
    Image im = render(sc, lookZ(4), 32, 32, 256, 1, 2);
    V3 c = meanCenter(im, 4);
    CHECK(std::fabs(c.y - 0.8) < 0.01, "diffuse furnace %g", c.y);
  }
  // 3. Dielectric sphere in a uniform environment conserves radiance exactly.
  {
    Scene sc;
    Material m;
    m.type = Mat::Dielectric;
    sc.add(std::make_shared<Sphere>(V3(0), 1.0), sc.addMaterial(m), -1, -1, 1.5, 1.0);
    sc.env = [](const V3&) { return V3(1); };
    Image im = render(sc, lookZ(4), 24, 24, 64, 2, 2);
    double worst = 0;
    for (float v : im.px) worst = std::max(worst, std::fabs(v - 1.0));
    CHECK(worst < 1e-9, "dielectric furnace worst %g", worst);
  }
  // 4. Air bubble in clear water (nested media) conserves radiance exactly.
  {
    Scene sc;
    Medium water;
    int w = sc.addMedium(water);
    Material m;
    m.type = Mat::Dielectric;
    sc.add(std::make_shared<Sphere>(V3(0), 1.0), sc.addMaterial(m), -1, w, 1.0, 1.333);
    sc.cameraMedium = w;
    sc.env = [](const V3&) { return V3(1); };
    Image im = render(sc, lookZ(4), 24, 24, 64, 3, 2);
    double worst = 0;
    for (float v : im.px) worst = std::max(worst, std::fabs(v - 1.0));
    CHECK(worst < 1e-9, "bubble furnace worst %g", worst);
  }
  // 5. Non-absorbing homogeneous scattering sphere behind a null boundary.
  {
    Scene sc;
    Medium fog;
    fog.sigmaS = {4, 4, 4};  // grey: the estimator has zero variance
    fog.g = 0.6;
    int f = sc.addMedium(fog);
    Material m;
    m.type = Mat::Null;
    sc.add(std::make_shared<Sphere>(V3(0), 1.0), sc.addMaterial(m), f, -1);
    sc.env = [](const V3&) { return V3(1); };
    Settings st;
    st.maxDepth = 100000;
    st.rrStart = 100000;
    Image im = render(sc, lookZ(4), 16, 16, 64, 4, 2, st);
    V3 c = meanCenter(im, 3);
    CHECK(std::fabs(c.x - 1) < 1e-9 && std::fabs(c.z - 1) < 1e-9, "homogeneous furnace %g %g", c.x, c.z);
  }
  // 5b. Chromatic scattering sphere: spectral MIS is unbiased (statistical check).
  {
    Scene sc;
    Medium fog;
    fog.sigmaS = {2, 4, 6};
    fog.g = 0.3;
    int f = sc.addMedium(fog);
    Material m;
    m.type = Mat::Null;
    sc.add(std::make_shared<Sphere>(V3(0), 1.0), sc.addMaterial(m), f, -1);
    sc.env = [](const V3&) { return V3(1); };
    Settings st;
    st.maxDepth = 100000;
    st.rrStart = 100000;
    Image im = render(sc, lookZ(4), 16, 16, 1024, 4, 2, st);
    V3 c = meanCenter(im, 3);
    CHECK(std::fabs(c.x - 1) < 0.01 && std::fabs(c.z - 1) < 0.01, "chromatic furnace %g %g %g", c.x, c.y, c.z);
  }
  // 6. Heterogeneous scattering box (delta tracking), albedo 1: furnace.
  {
    Scene sc;
    Medium cloud;
    cloud.sigmaS = {8, 8, 8};
    cloud.density = [](const V3& p) { return 0.5 + 0.5 * std::sin(7 * p.x) * std::cos(5 * p.y); };
    cloud.majorant = 1;
    int f = sc.addMedium(cloud);
    Material m;
    m.type = Mat::Null;
    sc.add(std::make_shared<Box>(V3(-1), V3(1)), sc.addMaterial(m), f, -1);
    sc.env = [](const V3&) { return V3(1); };
    Settings st;
    st.maxDepth = 100000;
    st.rrStart = 100000;
    Image im = render(sc, lookZ(4), 16, 16, 64, 5, 2, st);
    V3 c = meanCenter(im, 3);
    CHECK(std::fabs(c.y - 1) < 1e-9, "heterogeneous furnace %g", c.y);
  }
  // 6b. Same heterogeneous furnace with a majorant grid (sparse delta tracking),
  // and a density that is zero in half the box.
  {
    Scene sc;
    Medium cloud;
    cloud.sigmaS = {8, 8, 8};
    cloud.density = [](const V3& p) { return p.x > 0 ? 0.5 + 0.5 * std::sin(7 * p.x) * std::cos(5 * p.y) : 0.0; };
    cloud.grid = MajorantGrid::build(cloud.density, V3(-1), V3(1), 8, 8, 8, 4, 1.25);
    int f = sc.addMedium(cloud);
    Material m;
    m.type = Mat::Null;
    sc.add(std::make_shared<Box>(V3(-1), V3(1)), sc.addMaterial(m), f, -1);
    sc.env = [](const V3&) { return V3(1); };
    Settings st;
    st.maxDepth = 100000;
    st.rrStart = 100000;
    Image im = render(sc, lookZ(4), 16, 16, 64, 5, 2, st);
    V3 c = meanCenter(im, 3);
    CHECK(std::fabs(c.y - 1) < 1e-9, "grid furnace %g", c.y);
    CHECK(sc.media[f].violations->load() == 0, "grid majorant violated %ld times", sc.media[f].violations->load());
  }
  // 6c. Russian roulette regression: in a conservative medium with default
  // settings no single sample may exceed the furnace radiance (an earlier
  // version divided by a 0.95 survival cap and inflated long paths).
  {
    Scene sc;
    Medium cloud;
    cloud.sigmaS = {30, 30, 30};
    cloud.density = [](const V3& p) { return 0.5 + 0.5 * std::sin(7 * p.x) * std::cos(5 * p.y); };
    cloud.grid = MajorantGrid::build(cloud.density, V3(-1), V3(1), 8, 8, 8, 4, 1.25);
    int f = sc.addMedium(cloud);
    Material m;
    m.type = Mat::Null;
    sc.add(std::make_shared<Box>(V3(-1), V3(1)), sc.addMaterial(m), f, -1);
    sc.env = [](const V3&) { return V3(1); };
    Settings st;
    st.maxDepth = 100000;
    Image im = render(sc, lookZ(4), 12, 12, 1, 9, 2, st);
    double worst = 0;
    for (float v : im.px) worst = std::max(worst, double(v));
    CHECK(worst <= 1 + 1e-9, "roulette inflated a sample to %g", worst);
  }
  // 7. Beer-Lambert: absorbing slab, analytic.
  {
    Scene sc;
    Medium ink;
    ink.sigmaA = {1, 2, 3};
    int f = sc.addMedium(ink);
    Material m;
    m.type = Mat::Null;
    sc.add(std::make_shared<Box>(V3(-5, -5, -0.25), V3(5, 5, 0.25)), sc.addMaterial(m), f, -1);
    sc.env = [](const V3&) { return V3(1); };
    Camera cam = lookZ(4);
    cam.tanHalfY = 1e-4;
    Image im = render(sc, cam, 4, 4, 4, 6, 1);
    V3 c = im.get(2, 2);
    CHECK(std::fabs(c.x - std::exp(-0.5)) < 1e-6 && std::fabs(c.z - std::exp(-1.5)) < 1e-6,
          "beer %g %g", c.x, c.z);
  }
  // 8. Ratio tracking through a heterogeneous ramp against the analytic integral.
  {
    Medium ink;
    ink.sigmaA = {2, 2, 2};
    ink.density = [](const V3& p) { return std::clamp(p.z + 0.5, 0.0, 1.0); };  // 0..1 across z
    ink.majorant = 1;
    Rng rng(7, 9);
    double sum = 0;
    const int N = 20000;
    for (int i = 0; i < N; i++) sum += mediumTransmittance(ink, Ray{{0, 0, -0.5}, {0, 0, 1}}, 1.0, rng).x;
    double expect = std::exp(-1.0);  // integral of 2*(z+0.5) over unit length = 1
    CHECK(std::fabs(sum / N - expect) < 0.01, "ratio tracking %g vs %g", sum / N, expect);
  }
  // 8b. Ratio tracking through a majorant grid: same analytic answer.
  {
    Medium ink;
    ink.sigmaA = {2, 2, 2};
    ink.density = [](const V3& p) { return std::clamp(p.z + 0.5, 0.0, 1.0); };
    ink.grid = MajorantGrid::build(ink.density, V3(-1, -1, -0.5), V3(1, 1, 0.5), 2, 2, 10, 2, 1.0);
    Rng rng(7, 10);
    double sum = 0;
    const int N = 20000;
    for (int i = 0; i < N; i++) sum += mediumTransmittance(ink, Ray{{0.1, 0.2, -0.7}, {0, 0, 1}}, 5.0, rng).x;
    CHECK(std::fabs(sum / N - std::exp(-1.0)) < 0.01, "grid ratio tracking %g", sum / N);
  }
  // 9. Sun next-event estimation on a tilted Lambert plane.
  {
    Scene sc;
    Material m;
    m.albedo = 0.5;
    double tilt = 60 * kPi / 180;
    sc.add(std::make_shared<Rect>(V3(-50, -50, 0), V3(100, 0, 0), V3(0, 100, 0)), sc.addMaterial(m));
    // Rect normal is +z; camera is on the -z side looking +z so it sees the back... flip camera.
    sc.sun.dir = normalize(V3(std::sin(tilt), 0, -std::cos(tilt)));
    sc.sun.irradiance = 1;
    Camera cam = lookZ(3);
    Image im = render(sc, cam, 8, 8, 256, 8, 2);
    double expect = 0.5 / kPi * std::cos(tilt);
    V3 c = meanCenter(im, 2);
    CHECK(std::fabs(c.x / expect - 1) < 0.01, "sun NEE %g vs %g", c.x, expect);
  }
  // 10. Determinism across thread counts, PFM round trip, PNG writer.
  {
    Scene sc;
    Material m;
    m.albedo = 0.7;
    sc.add(std::make_shared<Sphere>(V3(0), 1.0), sc.addMaterial(m));
    Medium fog;
    fog.sigmaS = 0.2;
    fog.sigmaA = 0.05;
    int f = sc.addMedium(fog);
    Material nul;
    nul.type = Mat::Null;
    sc.add(std::make_shared<Box>(V3(-3), V3(3)), sc.addMaterial(nul), f, -1);
    sc.sun.dir = normalize(V3(1, 1, -1));
    sc.sun.irradiance = 3;
    sc.env = [](const V3& d) { return V3(0.2, 0.3, 0.5) * (0.5 + 0.5 * d.y); };
    Image a = render(sc, lookZ(6), 20, 12, 16, 42, 1), b = render(sc, lookZ(6), 20, 12, 16, 42, 3);
    CHECK(std::memcmp(a.px.data(), b.px.data(), a.px.size() * 4) == 0, "thread-count determinism");
    Image c = render(sc, lookZ(6), 20, 12, 16, 43, 2);
    CHECK(std::memcmp(a.px.data(), c.px.data(), a.px.size() * 4) != 0, "seed changes output");
    std::string dir = std::getenv("EBREF_TMP") ? std::getenv("EBREF_TMP") : "/tmp";
    CHECK(writePFM(dir + "/ebref_test.pfm", a), "pfm write");
    Image r;
    CHECK(readPFM(dir + "/ebref_test.pfm", r) && r.w == a.w && r.h == a.h &&
              std::memcmp(r.px.data(), a.px.data(), a.px.size() * 4) == 0,
          "pfm round trip");
    CHECK(writePNG(dir + "/ebref_test.png", a, 1.0), "png write");
  }
  std::printf(failures ? "%d test(s) FAILED\n" : "ebref: all tests passed\n", failures);
  return failures ? 1 : 0;
}
