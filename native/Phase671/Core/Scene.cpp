#include <algorithm>
#include <cmath>
#include <random>
#include <simd/simd.h>
#include <vector>
using V = simd_float3;
using F = simd_float4;
using namespace std;
struct Vertex {
  F pos, normal;
};
static vector<Vertex> data3D;
static mt19937 rng;
static float r() { return float(rng() >> 8) / 16777216.f; }
static float s(float a) { return sinf(a); }
static float c(float a) { return cosf(a); }
static V radial(float a) { return V{c(a), 0, s(a)}; }
static float bend(float z) { return 1.7 * s(z * .33f) + .06f * z; }
static float height(float x, float z) {
  float d = fabs(x - bend(z)) - 1.92f - .27f * s(z * 1.6f);
  float h = .39f * d + .14f * s(1.6f * x + z) + .11f * c(z * 2.2f - x * .2f);
  float ripple =
      .027f * s(z * 8 + x * 5) * c(6 * x - 2 * z) + .012f * s(x * 19 + z * 14);
  return max(-.34f + .08f * s(z * 2 + x), h) + ripple + max(0.f, z - 18) * .24f;
}
static void tri(V a, V b, V d, float id, float tint, V n = {0, 0, 0}) {
  if (simd_length_squared(n) == 0)
    n = simd_normalize(simd_cross(b - a, d - a));
  if (!isfinite(n.x))
    return;
  auto vertex = [&](V p) {
    data3D.push_back({{p.x, p.y, p.z, id}, {n.x, n.y, n.z, tint}});
  };
  vertex(a);
  vertex(b);
  vertex(d);
}
static void quad(V a, V b, V d, V e, float id, float tint) {
  tri(a, b, d, id, tint);
  tri(a, d, e, id, tint);
}
static void stick(V a, V b, float w, float t, int sides = 6) {
  V v = simd_normalize(b - a), u = simd_normalize(simd_cross(v, V{0, 0, 1})),
    k = simd_cross(v, u);
  auto side = [&](int i) {
    float f = i * 6.283185f / sides;
    return u * c(f) + k * s(f);
  };
  for (int i = 0; i < sides; i++) {
    V l = side(i), q = side(i + 1);
    quad(a + l * w, a + q * w, b + q * t, b + l * t, 2, 1);
  }
}
// Preserve the original face normals for the Phase 1 control.
static std::vector<F> relief;
extern "C" const void *rockNormals(int *count) {
  *count = int(relief.size());
  return relief.data();
}
#include "Field.h"
static void stone(V p, float w, float h, int N) {
  float f = r() * 6.28f, t = .38f + r() * .78f;
  auto pt = [&](int i, int j) {
    float a = 6.283185f * i / N, b = 3.14f * (float(j) / (N / 2) - .5f);
    V m = radial(a) * c(b) + V{0, s(b), 0};
    float g = 1 + .098f * s(m.x * 6 + m.z * 3 + f) * c(m.y * 4 + f) +
              .064f * s(m.z * 9 - m.y * 7 + f) + .021f * s(m.x * 23 + m.y * 17);
    for (int k = 0; k < 3; k++)
      m[k] = copysignf(powf(fabs(m[k]), .73f), m[k]);
    m.y += m.x * .21f * s(f) + m.z * .15f;
    V q=p+m*V{w,h,w*.83f}*g;
    if(N>=24 && !stoneMap.empty()){
      V normal=simd_normalize(m/V{w,h,w*.83f});
      q=fracture(q,normal,min(.68f,w));
    }
    return q;
  };
  int start = int(data3D.size());
  for (int i = 0; i < N; i++)
    for (int j = 0; j < N / 2; j++)
      quad(pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1), 1, t);
  if (N < 20)
    return;
  relief.resize(data3D.size());
  for (int i = start; i < int(data3D.size()); i++) {
    V d = (data3D[i].pos.xyz - p) / V{w, h, w * .83f};
    V n = simd_normalize(d * d * d / V{w, h, w * .83f});
    V face = data3D[i].normal.xyz;
    if (simd_dot(n, face) < 0)
      n = -n;
    n = simd_normalize(n * .59f + face * .41f);
    relief[i] = {n.x, n.y, n.z, 1};
  }
}
static void frond(V a, V b, float w, float color, float id) {
  V d = b - a, side = simd_normalize(simd_cross(d, V{0, 0, 1})) * w;
  V bow = V{0, w * .5f, w * .2f};
  auto leaf = [&](int i, float edge) {
    float u = i / 8.f,
          curve = powf(max(0.f, s(u * 3.14159f)), .94f) * (1.19f - .47f * u);
    V pos =
        a + d * u +
        (bow + side * edge + V{0, .33f * w, -.23f * w} * (1 - fabsf(edge))) *
            curve;
    V n = simd_normalize(simd_cross(d + bow * (3.14f * c(3.14f * u)),
                                    side + V{0, -.33f * w, .23f * w} * edge));
    data3D.push_back(
        {{pos.x, pos.y, pos.z, 4.f + .8f * u}, {n.x, n.y, n.z, edge}});
  };
  for (int i = 0; i < 8; i++)
    for (float e : {-1.f, 1.f}) {
      leaf(i, 0);
      leaf(i, e);
      leaf(i + 1, 0);
      leaf(i + 1, 0);
      leaf(i, e);
      leaf(i + 1, e);
    }
}
static void spray(V origin, float f, float scale) {
  V end = origin + V{c(f) * .42f, .5f + r() * .25f, s(f) * .4f} * scale;
  stick(origin, end, .007f * scale, .001f * scale, 4);
  for (int j = 0; j < 11; j++) {
    float t = .16f + .073f * j;
    V a = origin + (end - origin) * t;
    float angle = f + (j % 2 ? 1 : -1) * 1.19f;
    float length = (.28f - .11f * t) * scale * (.75f + r() * .5f);
    frond(a, a + (radial(angle) + V{0, .49f - r() * .9f, 0}) * length,
          length * .25f, .55f + r() * .7f, 4);
  }
}
#include "Forest.h"

#include "Alpine.h"
#include "Valley.h"
#include <cstring>
extern "C" const void *makeScene(int *count, int quality, const char *folder) {
  level = quality;
  root = folder;
  relief.assign(1, F{0, 0, 0, 0});
  if (level > 0) {
    stoneMap = loadData<unsigned char>("rock_01.raw");
    grassMap = loadData<unsigned char>("grass_path_2.raw");
  }
  rng.seed(120491);
  data3D.clear();
  if (level >= 3) {
    if (level == 3)
      legacy();
    else
      alpine();
    *count = int(data3D.size());
    return data3D.data();
  }
  data3D.reserve(10100000);
  auto ground = [](float x, float z) { return V{x, bed(x, z), z}; };
  for (float z = -7; z < 45;) {
    float step = level > 0 && z < 6 ? .042f
                 : z < 7            ? .075f
                 : z < 16           ? .19f
                                    : .52f;
    for (float x = -18; x < 18; x += step)
      quad(ground(x, z), ground(x + step, z), ground(x + step, z + step),
           ground(x, z + step), 0, 1);
    z += step;
  }
  int rockStart = int(data3D.size());
  if (level > 0)
    scannedBank();
  else {
    stone(V{-1.22f, -.1f, .1f}, .88f, .87f, 92);
    stone(V{-.65f, -.06f, -.69f}, .32f, .25f, 20);
    stone(V{1.54f, -.12f, 2.7f}, .58f, .47f, 22);
  }
  int rockEnd = int(data3D.size());
  for (int i = 0; i < 4900; i++) {
    float z = -4 + r() * 17, x = bend(z) + (r() - .5f) * 6;
    float w = .02f + .092f * r() * r();
    if (i < 155)
      w = .12f + .42f * r() * r();
    stone(ground(x, z), w, w * (.46f + .5f * r()), i < 155 ? 12 : 6);
  }
  opaqueEnd = int(data3D.size());
  for (int i = 0; i < 6200; i++) {
    float z = r() * 22 - 4,
          x = bend(z) + (r() > .5 ? 1 : -1) * (1.4f + r() * 5);
    V a = ground(x, z);
    if (a.y < -.045f)
      continue;
    float tint = .34f + .83f * r(), h = .12f + .39f * r() * r();
    if (i % 24 == 0)
      spray(a, r() * 6.28f, .34f + r() * .98f);
    for (int j = 0; j < 8; j++) {
      V dir = radial(r() * 6.28f),
        base = a + dir * (r() * .092f) - V{0, .04f, 0};
      V side = V{-dir.z, 0, dir.x} * (.005f + r() * .01f);
      float l = h * (.33f + .76f * r());
      V tip = base + dir * (l * r()) + V{0, l, 0};
      V mid = base + (tip - base) * .52f + V{0, .096f * l, 0} - dir * .053f;
      quad(base - side, base + side, mid + side * .6f, mid - side * .6f, 3,
           tint);
      tri(mid - side * .6f, mid + side * .6f, tip, 3, tint);
    }
  }
  if (level >= 2) {
    colonize(rockStart, rockEnd);
    grove();
  } else {
    for (int i = 0; i < 980; i++) {
      float x = (r() - .5f) * 35, z = r() * 36 - 1.5f;
      if (z > 3 && z < 18 && abs(x - .85 * z) < 2.2f)
        continue;
      if ((z < 17 && fabs(x - bend(z)) < 3.1f) || (z < 6 && fabs(x) < 4))
        continue;
      V base = ground(x, z) - V{0, .16f, 0};
      float h = 4 + r() * 10, w = .011f * h * (.5f + r()),
            t = .39f + r() * .72f;
      V rise = {r() - .5f, h, r() - .5f};
      stick(base, base + rise, w, w * .15f, 8);
      int branches = z < 12 ? 98 : 43;
      for (int j = 0; j < branches; j++) {
        float f = .23f + .77f * j / branches;
        V dir = radial(2.4f * j + r() * .48f), side = {dir.z, 0, -dir.x};
        float l = (1.14f - f) * h * (.067f + .115f * r());
        V a = base + rise * f,
          b = a + dir * l + V{0, (.18f - r() * .5f) * l, 0};
        tri(a - V{0, .018f, 0}, a + V{0, .018f, 0}, b, 2, .4);
        for (int k = 0; k < 5; k++) {
          V q = a + (b - a) * (.15f + .165f * k);
          V e = q + dir * (l * .36f) + side * (.33f * l * (k % 2 ? 1 : -1)) +
                V{0, .16f * l, 0};
          tri(q - V{0, .012f, 0}, q + V{0, .012f, 0}, e, 2, .4);
          int needles = z < 12 ? 9 : 4;
          for (int n = 0; n < needles; n++) {
            V u = q + (e - q) * r();
            V tip = u + dir * (.09f * r() * l) +
                    side * ((r() - .5f) * .18f * l) +
                    V{0, (r() - .65f) * .23f * l, 0};
            V spread = (side + V{0, r() * 2.f - 1.f, 0}) * l *
                       (z < 12 ? .018f : .037f);
            tri(u - spread, u + spread, tip, 5, t * (.6f + r() * .6f));
          }
        }
      }
    }
    for (int i = 0; i < 14; i++)
      spray(V{-1.97f + .26f * r(), .09f, -.6f + .78f * r()}, r() * 6.28f,
            .74f + r() * .68f);
    for (int i = 0; i < 7; i++)
      spray(V{1.48f + .24f * r(), .01f, -1.92f + .3f * r()}, 3.14f + .65f * r(),
            .78f + .29f * r());
  }
  *count = int(data3D.size());
  return data3D.data();
}

extern "C" void releaseScene() { vector<Vertex>().swap(data3D); }

extern "C" int opaqueCount() { return opaqueEnd; }
extern "C" void prepareBed(const char *dir){
 root=dir;grassMap=loadData<unsigned char>("grass_path_2.raw");
}
#include "Life.h"
