// Geometry statistics for the Study C / StayCA scene (EB_SCENE=12), built by
// compiling native/Phase6731/Core/Scene.cpp unmodified against Geometry/shim.
//
// Reports (all "measured (cloud)" as counts; timings are Linux CPU, never Mac):
//  * static mesh: vertices, triangles, bytes, per-material-id counts, cluster count
//  * animated "living" geometry per shot at a mid frame (life())
//  * per-shot camera statistics at the mid frame of each shot, using the same
//    camera math as Lab/Expedition.swift + Renderer.swift Camera.uniforms:
//    triangles in the view frustum, summed projected area in 3840x2160 pixels
//    (a depth-complexity upper bound, no occlusion), and the share of
//    sub-pixel triangles (a quad-shading efficiency indicator)
//  * an FNV-1a digest of the static vertex buffer for determinism checks
//
// Usage: geomstats <asset-folder> [--frames N] > stats.json
#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <map>
#include <string>
#include <vector>
#include <simd/simd.h>

extern "C" const void *makeScene(int *count, int quality, const char *folder);
extern "C" void releaseScene();
extern "C" int opaqueCount();
extern "C" const void *life(int frame, int stage, int route, int *count);
extern "C" float groundY(float x, float z);

using V = simd_float3;
struct Vertex { simd_float4 pos, normal; };
static_assert(sizeof(Vertex) == 32, "32-byte vertex stride as in Renderer.swift");

struct Cam { V origin, look; float lens, focus, aperture; };
static const int cuts[] = {0, 192, 384, 576, 768, 960, 1152, 1320, 1440};
static int length(int shot) { return cuts[shot + 1] - cuts[shot]; }

// Direct transcription of expedition() in Lab/Expedition.swift (EB_INSERT unset).
static Cam expedition(int shot, int frame) {
  float t = float(frame) / float(length(shot) - 1);
  Cam c{{0, 0, 0}, {0, 0, 0}, 2.05f, 64, 0};
  switch (shot) {
  case 0: c.origin = V{-19 + 11 * t, 46 - 24 * t, -35 + 16 * t}; c.look = V{4, 6 + 9 * t, 39 + 4 * t}; break;
  case 1: c.origin = V{-8 - 4 * t, 19 - 8 * t, -15 + 19 * t}; c.look = V{-5, 7, 29}; break;
  case 2:
    c.origin = V{-12 + 0.45f * sinf(t * 3), 6.8f + 0.65f * t, 5 + 7 * t};
    c.look = V{-9, 6.3f, 24 + 5 * t}; c.lens = 2.18f; c.focus = 11; c.aperture = 0.009f; break;
  case 3: {
    float y = groundY(-6, 0);
    c.origin = V{-6.14f + 0.28f * t, y + 0.39f + 0.09f * t, -0.74f + 0.08f * t};
    c.look = V{-5.95f + 0.06f * t, y + 0.46f, 0.07f};
    c.lens = 2.45f; c.focus = 0.57f + 0.34f * t * t * (3 - 2 * t); c.aperture = 0.008f; break;
  }
  case 4: c.origin = V{-0.3f + 4.3f * t, 0.97f - 0.48f * t, 0.1f + 3.8f * t}; c.look = V{4.5f + 1.6f * t, 0.03f, 5 + 3.5f * t}; break;
  case 5: {
    float a = std::min(1.f, std::max(0.f, (t - 0.46f) * 3.7f));
    float y = 1.45f - 2.02f * a * a * (3 - 2 * a);
    c.origin = V{7.09f + 0.34f * t, y, 7.1f + 3.24f * t}; c.look = V{7.1f, y + 0.2f - 0.34f * t, 14}; c.lens = 1.84f; break;
  }
  case 6: c.origin = V{-6 + 6 * t, 11.65f + 5 * t, -2 + 1.6f * t}; c.look = V{-4.5f + 10 * t, 12.9f + 4.4f * t, 6}; c.lens = 2.55f; break;
  default: c.origin = V{-2 - 8 * t, 12 + 12 * t, -7 - 15 * t}; c.look = V{4, 15, 47}; c.lens = 2.2f - 0.35f * t; break;
  }
  return c;
}

struct ViewStats {
  long inFrustum = 0, subPixel = 0, tiny = 0;  // tiny: < 4 px (one 2x2 quad)
  double area = 0;                              // summed projected pixels
  std::map<int, long> trisById;
  std::map<int, double> areaById;
};

// Same projection as River.metal attributes(): clip = (dot(p,right)*right.w,
// dot(p,up)*up.w, z-.035, z), right.w = scale/aspect, up.w = scale.
static void project(const Vertex *v, long tris, const Cam &c, int W, int H, ViewStats &s) {
  V fwd = simd_normalize(c.look - c.origin);
  V right = simd_normalize(simd_cross(V{0, 1, 0}, fwd));
  V up = simd_cross(fwd, right);
  float aspect = float(W) / float(H), sx = c.lens / aspect, sy = c.lens;
  for (long t = 0; t < tris; t++) {
    float px[3], py[3];
    bool front = true, inside[3];
    for (int k = 0; k < 3; k++) {
      V p = v[3 * t + k].pos.xyz - c.origin;
      float z = simd_dot(p, fwd);
      if (z <= 0.035f) { front = false; break; }
      float x = simd_dot(p, right) * sx / z, y = simd_dot(p, up) * sy / z;
      px[k] = (x * .5f + .5f) * W; py[k] = (.5f - y * .5f) * H;
      inside[k] = x > -1 && x < 1 && y > -1 && y < 1;
    }
    if (!front) continue;  // near-plane straddlers are rare; excluded and conservative
    float minx = std::min({px[0], px[1], px[2]}), maxx = std::max({px[0], px[1], px[2]});
    float miny = std::min({py[0], py[1], py[2]}), maxy = std::max({py[0], py[1], py[2]});
    if (maxx < 0 || minx > W || maxy < 0 || miny > H) continue;
    (void)inside;
    double a = 0.5 * std::fabs(double(px[1] - px[0]) * (py[2] - py[0]) - double(px[2] - px[0]) * (py[1] - py[0]));
    // Clip area to the screen bounding box approximately (big ground triangles).
    double box = double(std::min<float>(maxx, W) - std::max<float>(minx, 0)) * (std::min<float>(maxy, H) - std::max<float>(miny, 0));
    double full = double(maxx - minx) * (maxy - miny);
    if (full > 0) a *= std::min(1.0, box / full);
    int id = int(std::floor(v[3 * t].pos.w + 0.5f));
    s.inFrustum++;
    s.area += a;
    if (a < 1) s.subPixel++;
    if (a < 4) s.tiny++;
    s.trisById[id]++;
    s.areaById[id] += a;
  }
}

static uint64_t fnv(const void *p, size_t n) {
  uint64_t h = 1469598103934665603ull;
  auto b = static_cast<const unsigned char *>(p);
  for (size_t i = 0; i < n; i++) { h ^= b[i]; h *= 1099511628211ull; }
  return h;
}

static void printIds(const char *key, const std::map<int, long> &m, bool comma = true) {
  printf("\"%s\":{", key);
  bool first = true;
  for (auto &kv : m) { printf("%s\"%d\":%ld", first ? "" : ",", kv.first, kv.second); first = false; }
  printf("}%s", comma ? "," : "");
}

int main(int argc, char **argv) {
  if (argc < 2) { fprintf(stderr, "usage: geomstats <assets> [--quick]\n"); return 2; }
  bool quick = argc > 2 && !strcmp(argv[2], "--quick");
  const int W = 3840, H = 2160, stage = 12;
  auto t0 = std::chrono::steady_clock::now();
  int n = 0;
  const Vertex *mesh = static_cast<const Vertex *>(makeScene(&n, stage, argv[1]));
  double buildS = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
  std::vector<Vertex> scene(mesh, mesh + n);  // life() reuses the same scratch array
  int opaque = opaqueCount();
  uint64_t digest = fnv(scene.data(), scene.size() * sizeof(Vertex));
  long tris = n / 3;
  std::map<int, long> byId;
  V lo{1e30f, 1e30f, 1e30f}, hi{-1e30f, -1e30f, -1e30f};
  std::vector<double> areas;
  areas.reserve(tris);
  for (long t = 0; t < tris; t++) {
    byId[int(std::floor(scene[3 * t].pos.w + 0.5f))]++;
    V a = scene[3 * t].pos.xyz, b = scene[3 * t + 1].pos.xyz, c = scene[3 * t + 2].pos.xyz;
    areas.push_back(0.5 * simd_length(simd_cross(b - a, c - a)));
    for (int k = 0; k < 3; k++) {
      V p = scene[3 * t + k].pos.xyz;
      lo = V{std::min(lo.x, p.x), std::min(lo.y, p.y), std::min(lo.z, p.z)};
      hi = V{std::max(hi.x, p.x), std::max(hi.y, p.y), std::max(hi.z, p.z)};
    }
  }
  std::vector<double> sorted = areas;
  std::sort(sorted.begin(), sorted.end());
  auto q = [&](double f) { return sorted.empty() ? 0.0 : sorted[size_t(f * (sorted.size() - 1))]; };

  printf("{\"stage\":%d,\"staticVertices\":%d,\"staticTriangles\":%ld,\"staticBytes\":%ld,", stage, n, tris, long(n) * 32);
  printf("\"opaqueVertices\":%d,\"clusters96\":%ld,\"clusters288\":%ld,", opaque, (long(n) + 95) / 96, (long(n) + 287) / 288);
  printf("\"digestFNV1a\":\"%016llx\",\"buildSecondsLinuxCPU\":%.3f,", (unsigned long long)digest, buildS);
  printf("\"bounds\":[[%.3f,%.3f,%.3f],[%.3f,%.3f,%.3f]],", lo.x, lo.y, lo.z, hi.x, hi.y, hi.z);
  printf("\"worldAreaQuantilesM2\":{\"p10\":%.3g,\"p50\":%.3g,\"p90\":%.3g,\"p99\":%.3g},", q(.1), q(.5), q(.9), q(.99));
  printIds("staticTrianglesById", byId);
  printf("\"shots\":[");
  for (int shot = 0; shot < 8; shot++) {
    int frame = length(shot) / 2;
    int m = 0;
    const Vertex *alive = static_cast<const Vertex *>(life(cuts[shot] + frame, stage, 10 + shot, &m));
    std::vector<Vertex> living(alive, alive + m);
    Cam cam = expedition(shot, frame);
    ViewStats s, d;
    if (!quick) project(scene.data(), tris, cam, W, H, s);
    project(living.data(), m / 3, cam, W, H, d);
    printf("%s{\"shot\":%d,\"frame\":%d,\"livingVertices\":%d,\"livingTriangles\":%d,", shot ? "," : "", shot, frame, m, m / 3);
    printf("\"focus\":%.4f,\"aperture\":%.4f,\"lens\":%.3f,", cam.focus, cam.aperture, cam.lens);
    printf("\"static\":{\"inFrustum\":%ld,\"projectedPixels\":%.0f,\"depthComplexity\":%.3f,\"subPixelShare\":%.4f,\"under4pxShare\":%.4f,",
           s.inFrustum, s.area, s.area / (double(W) * H), s.inFrustum ? double(s.subPixel) / s.inFrustum : 0.0,
           s.inFrustum ? double(s.tiny) / s.inFrustum : 0.0);
    printIds("trianglesById", s.trisById);
    printf("\"pixelsById\":{");
    bool first = true;
    for (auto &kv : s.areaById) { printf("%s\"%d\":%.0f", first ? "" : ",", kv.first, kv.second); first = false; }
    printf("}},\"living\":{\"inFrustum\":%ld,\"projectedPixels\":%.0f,\"subPixelShare\":%.4f}}",
           d.inFrustum, d.area, d.inFrustum ? double(d.subPixel) / d.inFrustum : 0.0);
  }
  printf("]}\n");
  releaseScene();
  return 0;
}
