// Cross-checks the deterministic bubble tracer against the independent
// Monte Carlo path tracer in Reference/ebref.h (sphere, clear water, a
// direction-only environment), and checks basic optics.
#define BUBBLE_NO_MAIN
#pragma GCC diagnostic ignored "-Wunused-function"
#include "../src/bubble.cpp"

int main() {
  int fail = 0;
  g_squash = 1.0;
  g_medium = false;
  g_geometry = false;
  View view = makeView(V3(0), V3(0, .08, 1), .08, 64, 64);
  std::vector<Bubble> bs = {{V3(0, .008, .10), .006}};
  Scene sc;
  Material m;
  m.type = Mat::Dielectric;
  sc.add(std::make_shared<Sphere>(bs[0].c, bs[0].a), sc.addMaterial(m), -1, -1, 1.0, 1.333);
  sc.env = [](const V3& d) {
    double s;
    bool g;
    return surfaceRadiance(V3(0), d, s, g);
  };
  double worst = 0;
  int n = 0;
  for (int y = 8; y < 56; y += 6)
    for (int x = 8; x < 56; x += 6) {
      V3 ray = normalize(viewRay(view, (x + .5) / 64, (y + .5) / 64, 0, 0));
      V3 e = traceExact(view, bs, view.eye, ray, -1, 0, 1);
      V3 s1 = 0, s2 = 0;
      const int N = 4000;
      for (int k = 0; k < N; k++) {
        Rng rng = pixelRng(11, x, y, k);
        V3 c = Li(sc, Ray{view.eye, ray}, -1, rng);
        s1 += c;
        s2 += c * c;
      }
      V3 mean = s1 / N, var = s2 / N - mean * mean;
      for (int c = 0; c < 3; c++) {
        double se = std::sqrt(std::max(var[c], 1e-12) / N);
        double z = std::fabs(e[c] - mean[c]) / (se + 1e-6);
        worst = std::max(worst, z);
      }
      n++;
    }
  std::printf("bubble: exact vs ebref MC over %d rays, worst |z| = %.2f\n", n, worst);
  if (worst > 5) { std::printf("FAIL exact tracer disagrees with Monte Carlo\n"); fail++; }
  // Normal incidence transmission through the centre: (1-F)^2 / (1 - F^2) of the background.
  {
    V3 c = bs[0].c - view.eye;
    V3 d = normalize(c);
    V3 e = traceExact(view, bs, view.eye, d, -1, 0, 1);
    double s;
    bool g;
    V3 b = surfaceRadiance(V3(0), d, s, g);
    double F = std::pow((1.333 - 1) / 2.333, 2);
    // Straight through: (1-F)^2 b, plus reflections toward -d which see the env behind the camera.
    V3 back = surfaceRadiance(V3(0), -d, s, g);
    V3 expect = b * ((1 - F) * (1 - F)) + back * (F + F * (1 - F) * (1 - F) / (1 - F * F));
    if (std::fabs(e.y - expect.y) > 1e-3 * expect.y) {
      std::printf("FAIL centre transmission %g vs %g\n", e.y, expect.y);
      fail++;
    }
  }
  // Total internal reflection beyond the critical impact parameter: no transmitted energy,
  // so radiance equals the environment along the mirror direction.
  {
    double bimp = 0.9;  // in units of the radius, critical is 1/1.333 = 0.75
    V3 c = bs[0].c;
    V3 o = c + V3(bimp * bs[0].a, 0, -0.05);
    V3 d(0, 0, 1);
    View flat = makeView(V3(0), V3(0, 0, 1), .08, 8, 8);
    double t;
    V3 nn;
    hitSpheroid(flat, bs[0], o, d, 1e-9, t, nn);
    V3 r = reflect(d, nn);
    V3 e = traceExact(flat, bs, o, d, -1, 0, 1);
    double s;
    bool g;
    V3 expect = surfaceRadiance(V3(0), r, s, g);
    if (length(e - expect) > 1e-9) { std::printf("FAIL TIR ring\n"); fail++; }
  }
  std::printf(fail ? "bubble tests FAILED\n" : "bubble: all tests passed\n");
  return fail ? 1 : 0;
}
