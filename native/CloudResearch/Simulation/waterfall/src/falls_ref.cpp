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
#include "falls_field.h"

using namespace ebref;

static uint64_t gSeed = std::getenv("EB_SEED") ? std::strtoull(std::getenv("EB_SEED"), nullptr, 10) : 2027;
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
