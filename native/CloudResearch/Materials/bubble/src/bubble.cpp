// Air bubbles in water: exact optics versus CPU ports of the current shaders
// and of the corrected candidates.
//
//   exact      deterministic recursive splitting tracer (Fresnel-weighted
//              reflection and refraction, total internal reflection, up to 14
//              interface events, energy cut 1e-5) through oblate spheroids
//              with semi-axes (a, .89a, a) in the camera frame, matching the
//              billboard squash in River.metal attributes().
//   current    port of River.metal bubbleRay (EB_FEATURES & 1048576, lines
//              ~433-486): screen-space lens used by the isolated submerged camera.
//   valley     port of Valley.metal bubble material (131072 | 524288, lines
//              ~142-156 and ~453-471): open core r^2 < .55, glow ring.
//   candidate  corrected bubbleRay (Shaders/Look/bubble-lens.patch).
//   valleyfix  corrected bubble material ring (same patch).
//
// The fixture is a clear-water pool (no absorption; the engine applies the
// water medium after the lens in poolShade): a rock wall at z = .6 m, a floor at
// y = -.3 m and the water surface at y = +.4 m with a Snell window that uses the
// constants of River.metal poolShade. Film accumulation is emulated with 16
// jittered film samples exactly as the engine passes v.params.xy.
//
// Usage: bubble <scene|closeup> <outdir> [threads]
// Writes <view>-<variant>.pfm/.png and <view>-profiles.csv.
#include "ebref.h"
#include <map>

using namespace ebref;

static double saturate(double x) { return std::clamp(x, 0.0, 1.0); }
static double smoothstep(double a, double b, double x) {
  double t = saturate((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
static V3 mix(V3 a, V3 b, double t) { return a + (b - a) * t; }
static double mix(double a, double b, double t) { return a + (b - a) * t; }
// Metal refract(I, N, eta): N faces against I. Returns 0 on TIR.
static V3 mrefract(V3 I, V3 N, double eta) {
  double c = dot(N, I), k = 1 - eta * eta * (1 - c * c);
  if (k < 0) return V3(0);
  return I * eta - N * (eta * c + std::sqrt(k));
}
// Transmission.metal dielectric(ci, eta).
static double dielectric(double ci, double eta) {
  double ct2 = 1 - eta * eta * (1 - ci * ci);
  if (ct2 <= 0) return 1;
  double ct = std::sqrt(ct2);
  double rs = (eta * ci - ct) / (eta * ci + ct), rp = (ci - eta * ct) / (ci + eta * ct);
  return .5 * (rs * rs + rp * rp);
}

// ------------------------------------------------------------------ fixture
static const double ZW = 2.0, YF = -0.5, YS = 0.4;
// Test switches (tests/test_bubble.cpp): spheroid squash, water medium, pool geometry.
static double g_squash = .89;
static bool g_medium = true, g_geometry = true;
static const V3 SUN_W = normalize(V3(0.25, 0.9, 0.35));  // refracted sun inside the water
static V3 rock(V3 p, bool floor) {
  double u = floor ? p.x : p.x, v = floor ? p.z : p.y;
  double a = .5 + .5 * std::sin(37 * u + 3 * std::sin(11 * v)) * std::cos(29 * v + 2 * std::sin(17 * u));
  double b = .5 + .5 * std::sin(140 * u + 90 * v + 4 * a);
  double tone = .08 + .15 * a + .05 * b;
  return V3(.85, 1.0, .90) * tone * (floor ? 1.25 : 1.0);
}
// Water medium exactly as River.metal poolShade models it: riverWater with
// scatter*1.9 and absorb*1.35, single-scattering source "glow" that depends on
// the ray direction (default branch, mean shaft term .995), attenuated by the
// camera depth. Surface radiance stays pre-medium in the world texture.
static const V3 ABSORB = V3(.21, .062, .066) * 1.35, SCATTER = V3(.009, .018, .019) * 1.9;
static const double CAM_DEPTH = 0.4;  // camera depth below the surface (YS - eye.y)
static V3 transmittance(double d) { return vexp(-(ABSORB + SCATTER) * d); }
static V3 glowFor(V3 d) {
  V3 g = V3(.40, .49, .52) + V3(1.5, 1.2, .80) * (.12 + 1.5 * std::pow(saturate(dot(d, SUN_W)), 5.0));
  return g * .995 * transmittance(CAM_DEPTH);
}
static V3 inscatter(double d, V3 light) {
  V3 ext = ABSORB + SCATTER;
  return SCATTER / ext * light * (V3(1) - vexp(-ext * d));
}
static V3 mySky(V3 d) {  // stand-in for River.metal sky(): bright gradient sky above the pool
  return mix(V3(.98, 1.33, 1.56), V3(.14, .44, .84), saturate(d.y * 2)) * .7;
}
// Pre-medium radiance seen along d from o and the water path length s, using
// poolShade's conventions: no geometry -> hit = 14 m, the flat surface from
// below -> Fresnel mix of the refracted sky and the in-water colour.
static V3 surfaceRadiance(V3 o, V3 d, double& s, bool& geometry, bool withGeometry = true) {
  double best = kInf;
  int kind = -1;
  if (!g_geometry) o = V3(0);
  if (withGeometry && g_geometry) {
  if (d.z > 1e-12) { double t = (ZW - o.z) / d.z; if (t > 0 && t < best) best = t, kind = 0; }
  if (d.y < -1e-12) { double t = (YF - o.y) / d.y; if (t > 0 && t < best) best = t, kind = 1; }
  }
  geometry = kind >= 0;
  if (geometry) {
    s = best;
    return rock(o + d * best, kind == 1);
  }
  double top = d.y > .001 ? (YS - o.y) / d.y : 1e4;
  if (top < 14) {
    s = top;
    V3 N(0, -1, 0);
    V3 T = mrefract(d, N, 1.333);
    double F = dielectric(saturate(-dot(N, d)), 1.333);
    V3 inside = SCATTER / (SCATTER + ABSORB) * V3(.55, .62, .66);
    V3 sky0 = dot(T, T) > 0 ? mySky(normalize(V3(T.x, std::fabs(T.y), T.z))) : V3(0);
    for (int k = 0; k < 3; k++) sky0[k] = std::min(sky0[k], 5.0);
    return mix(sky0, inside * 1.2, F);
  }
  s = 14;
  return V3(.10, .24, .25);
}
static V3 mediumOver(V3 c, double s, V3 d) {
  return g_medium ? c * transmittance(s) + inscatter(s, glowFor(d)) : c;
}
// Radiance arriving at o along -d through the pool (post-medium).
static V3 segment(V3 o, V3 d) {
  double s;
  bool g;
  V3 c = surfaceRadiance(o, d, s, g);
  return mediumOver(c, s, d);
}
// What a shader knows without geometry: the pool surface seen from below
// (Snell window, TIR band) or 14 m of water haze, post-medium.
static V3 waterEnv(V3 o, V3 d) {
  double s;
  bool g;
  V3 c = surfaceRadiance(o, d, s, g, false);
  return mediumOver(c, s, d);
}

static const V3 BED(.15, .17, .14);  // valley-pass stand-in for the pool bed colour (pre-medium)
struct Bubble { V3 c; double a; };
struct View {
  V3 eye, fwd, right, up;
  double rightW, upW;  // NDC scale factors as in Renderer.swift uniforms
  int w, h;
};
static View makeView(V3 eye, V3 fwd, double tanHalfY, int w, int h) {
  View v;
  v.eye = eye;
  v.fwd = normalize(fwd);
  v.right = normalize(cross(V3(0, 1, 0), v.fwd));
  v.up = cross(v.fwd, v.right);
  v.upW = 1 / tanHalfY;
  v.rightW = v.upW / (double(w) / h);
  v.w = w;
  v.h = h;
  return v;
}

// ------------------------------------------------------------------ exact
// Spheroid (a, .89a, a) in the camera frame of view v.
static bool hitSpheroid(const View& v, const Bubble& b, V3 o, V3 d, double tmin, double& t, V3& n) {
  V3 q = o - b.c;
  double sx = 1 / b.a, sy = 1 / (g_squash * b.a), sz = 1 / b.a;
  V3 oq(dot(q, v.right) * sx, dot(q, v.up) * sy, dot(q, v.fwd) * sz);
  V3 dq(dot(d, v.right) * sx, dot(d, v.up) * sy, dot(d, v.fwd) * sz);
  double A = dot(dq, dq), B = dot(oq, dq), C = dot(oq, oq) - 1, D = B * B - A * C;
  if (D < 0) return false;
  double s = std::sqrt(D), t0 = (-B - s) / A, t1 = (-B + s) / A;
  t = t0 > tmin ? t0 : t1;
  if (t <= tmin) return false;
  V3 p = oq + dq * t;  // unit-sphere coordinates
  n = normalize(v.right * (p.x * sx) + v.up * (p.y * sy) + v.fwd * (p.z * sz));
  return true;
}
static V3 traceExact(const View& v, const std::vector<Bubble>& bs, V3 o, V3 d, int inside, int depth,
                     double weight) {
  double best = kInf;
  V3 bn;
  int which = -1;
  for (int i = 0; i < int(bs.size()); i++) {
    if (inside >= 0 && i != inside) continue;
    double t;
    V3 n;
    if (hitSpheroid(v, bs[i], o, d, 1e-9, t, n) && t < best) best = t, bn = n, which = i;
  }
  if (which < 0) return inside >= 0 ? V3(0) : segment(o, d);
  V3 p = o + d * best;
  auto medium = [&](V3 c) { return inside >= 0 ? c : mediumOver(c, best, d); };
  bool entering = dot(d, bn) < 0;
  V3 n = entering ? bn : -bn;
  double eta = entering ? 1.333 : 1 / 1.333;  // n_incident / n_transmitted (air inside)
  double F = fresnelDielectric(-dot(d, n), eta);
  if (depth >= 14 || weight < 1e-5) return medium(segment(p, d));  // energy-negligible tail
  V3 L = 0;
  V3 r = reflect(d, n);
  L += traceExact(v, bs, p + n * 1e-9, r, inside, depth + 1, weight * F) * F;
  V3 td;
  if (F < 1 && refractDir(d, n, eta, td))
    L += traceExact(v, bs, p - n * 1e-9, td, entering ? which : -1, depth + 1, weight * (1 - F)) * (1 - F);
  return medium(L);
}

// ------------------------------------------------------------------ world/mask
struct WorldTex {
  int w, h;
  std::vector<V3> rgb;
  std::vector<double> depth;  // along fwd, 0 = no geometry
  V3 read(int x, int y) const { return rgb[size_t(y) * w + x]; }
  // linearClamp sampler, texel centres at (i + .5) / w
  void sample(double u, double v, V3& c, double& a) const {
    double x = u * w - .5, y = v * h - .5;
    int x0 = int(std::floor(x)), y0 = int(std::floor(y));
    double fx = x - x0, fy = y - y0;
    auto at = [&](int i, int j, V3& cc, double& dd) {
      i = std::clamp(i, 0, w - 1);
      j = std::clamp(j, 0, h - 1);
      cc = rgb[size_t(j) * w + i];
      dd = depth[size_t(j) * w + i];
    };
    V3 c00, c10, c01, c11;
    double d00, d10, d01, d11;
    at(x0, y0, c00, d00); at(x0 + 1, y0, c10, d10); at(x0, y0 + 1, c01, d01); at(x0 + 1, y0 + 1, c11, d11);
    c = mix(mix(c00, c10, fx), mix(c01, c11, fx), fy);
    a = mix(mix(d00, d10, fx), mix(d01, d11, fx), fy);
  }
};
// Unnormalised view ray for a texel/pixel at uv, as resolve() builds it.
static V3 viewRay(const View& v, double u, double vv, double px, double py) {
  double qx = u * 2 - 1 - px, qy = -vv * 2 + 1 - py;
  return v.fwd + v.right * (qx / v.rightW) + v.up * (qy / v.upW);
}
static WorldTex makeWorld(const View& v, double px, double py) {
  WorldTex wt{v.w, v.h, std::vector<V3>(size_t(v.w) * v.h), std::vector<double>(size_t(v.w) * v.h)};
  for (int y = 0; y < v.h; y++)
    for (int x = 0; x < v.w; x++) {
      V3 ray = viewRay(v, (x + .5) / v.w, (y + .5) / v.h, px, py);
      double t;
      bool g;
      V3 c = surfaceRadiance(v.eye, normalize(ray), t, g);
      wt.rgb[size_t(y) * v.w + x] = g ? c : V3(0);  // engine world.rgb is unused when a == 0
      wt.depth[size_t(y) * v.w + x] = g ? t * dot(normalize(ray), v.fwd) : 0;
    }
  return wt;
}
struct Mask { V3 m; double w; bool hit; int which; };  // m = (q.x, q.y, a), w = centre depth
static Mask bubbleMask(const View& v, const std::vector<Bubble>& bs, V3 ray, double worldDepth) {
  Mask best{V3(0), kInf, false, -1};
  for (int i = 0; i < int(bs.size()); i++) {
    V3 c = bs[i].c - v.eye;
    double zc = dot(c, v.fwd);
    if (worldDepth > 0 && zc >= worldDepth) continue;  // depth test against opaque scene
    V3 P = ray * zc, d = P - c;
    double qx = dot(d, v.right) / bs[i].a, qy = dot(d, v.up) / (.89 * bs[i].a);
    if (qx * qx + qy * qy >= 1) continue;
    if (zc < best.w) best = {V3(qx, qy, bs[i].a), zc, true, i};
  }
  return best;
}

// ------------------------------------------------------------------ current bubbleRay port
static V3 bubbleRayCurrent(const Mask& mk, V3 bgc, double bga, V3 ray, const View& v, const WorldTex& world,
                           double px, double py, double& outDepth) {
  V3 m = mk.m;
  double mw = mk.w;
  V3 D = normalize(ray);
  V3 X = normalize(cross(v.up, D)), Y = cross(D, X);
  V3 n = normalize(X * m.x + Y * m.y - D * std::sqrt(std::max(0.0, 1 - (m.x * m.x + m.y * m.y))));
  V3 entry = ray * mw - D * (m.z * saturate(-dot(D, n)));
  if (bga > 0 && bga < dot(entry, v.fwd)) { outDepth = bga; return bgc; }
  double F = dielectric(saturate(-dot(n, D)), 1.333);
  V3 R = reflect(D, n);
  V3 refl = mix(V3(.021, .066, .075), V3(.31, .51, .55), smoothstep(-.45, .94, R.y)) +
            V3(3.2, 3., 2.6) * std::pow(saturate(dot(R, SUN_W)), 180.0);
  V3 T = mrefract(D, n, 1.333);
  V3 through = bga > 0 ? bgc : V3(.1, .24, .25);
  if (F < 1) {
    double chord = -2 * dot(T, n);
    V3 exitN = normalize(n + T * chord);
    V3 outDir = mrefract(T, -exitN, 1 / 1.333);
    V3 origin = entry + T * (m.z * chord);
    double footprint = std::clamp(.0025 / std::max(m.z, .002), .08, .65);
    double dist = bga > mw ? std::min(3.0, bga - mw) : .85;
    for (int j = 0; j < 2; j++) {
      V3 p = origin + outDir * dist;
      double z = dot(p, v.fwd);
      if (z < .04) break;
      double sx = .5 + .5 * (dot(p, v.right) * v.rightW / z + px), sy = .5 - .5 * (dot(p, v.up) * v.upW / z + py);
      if (sx < 0 || sy < 0 || sx > 1 || sy > 1) break;
      V3 hc;
      double hw;
      world.sample(sx, sy, hc, hw);
      if (hw <= mw) break;
      double spx = .56 * footprint * .035, spy = .83 * footprint * .035;
      V3 filtered = hc * .4;
      for (int k = 0; k < 4; k++) {
        V3 tc;
        double tw;
        world.sample(sx + spx, sy + spy, tc, tw);
        filtered += (tw > mw ? tc : hc) * .15;
        double nx = -spy, ny = spx;
        spx = nx, spy = ny;
      }
      double confidence = 1 - smoothstep(.30, .55, m.x * m.x + m.y * m.y);
      double edge = std::min(std::min(sx, sy), std::min(1 - sx, 1 - sy));
      through = mix(bga > 0 ? bgc : V3(.10, .24, .25), filtered, (.42 + .35 * confidence) * smoothstep(0, .08, edge));
      dist = std::clamp((hw - dot(origin, v.fwd)) / std::max(.1, dot(outDir, v.fwd)), .005, 4.0);
    }
    F = 2 * F / (1 + F);
  }
  V3 lens = mix(through, refl, F);
  double projected = m.z * v.upW * double(v.h) / (2 * mw);
  V3 original = bga > 0 ? bgc : V3(.10, .24, .25);
  double contrast = .32 + .50 * smoothstep(2, 15, projected);
  outDepth = dot(entry, v.fwd);
  return mix(original, lens, contrast);
}

// ------------------------------------------------------------------ candidate bubbleRay
// Changes (each motivated by the exact tracer):
//  1. Reflection reads the pool's own radiance model (Snell window + TIR band,
//     here waterEnv) instead of a fixed teal ramp: the TIR rim mirrors the
//     bright window above and the dark bed below.
//  2. Transmission uses the traced screen sample at full weight; rays that
//     leave the screen or hit nothing read the pool radiance along the true
//     exit direction, instead of the colour straight behind or a constant.
//  3. Two interfaces: (1-F)^2 transmitted, 2F/(1+F) total reflectance kept.
//  4. Blending with the unrefracted background only below 2 px radius.
// Downward reflections reach the bed over a short water path. The engine knows
// the pool floor height (about y = -.9 m under the falls; YF in this fixture)
// but not the bed colour off screen, so it reuses the pre-medium colour behind.
static V3 bedReflection(V3 bgc, double bga, V3 at, V3 R) {  // = River.metal bubbleMirror (candidate)
  V3 bed = bga > 0 ? bgc : BED;
  V3 low = waterEnv(at, R);
  if (R.y < -.02) low = mix(low, mediumOver(bed, std::min(14.0, (at.y - YF) / -R.y), R), smoothstep(.02, .2, -R.y));
  return mix(low, waterEnv(at, R), smoothstep(-.05, .45, R.y));
}
// Round two (candidate2, wide = true): an air bubble is a diverging ball lens
// (f = -1.5a), so its core is a minified wide-angle image. In a narrow view the
// principal exit ray of most core pixels leaves the screen (close-up: 91% of
// them) and round one fell back to the small patch straight behind, which is
// not the mean of the wide view (close-up core 0.887x exact). candidate2 keeps
// the exit direction, clamps its screen projection to the nearest on-screen
// point and averages a wide 5-tap stencil there: the best estimate of the
// minified view that the screen holds (the off-screen floor and surface stay
// unknown), carried through the exit water path.
static V3 wideSample(const WorldTex& world, double sx, double sy, double mw, double spread, V3 fallback, double& hw) {
  double cx = std::clamp(sx, spread, 1 - spread), cy = std::clamp(sy, spread, 1 - spread);
  V3 c, sum = 0;
  double w, wsum = 0;
  world.sample(cx, cy, c, hw);
  const double ox[5] = {0, 1, -1, 0, 0}, oy[5] = {0, 0, 0, 1, -1};
  for (int k = 0; k < 5; k++) {
    world.sample(cx + ox[k] * spread, cy + oy[k] * spread, c, w);
    if (w > mw) sum += c, wsum += 1;
  }
  return wsum > 0 ? sum / wsum : fallback;
}
static V3 bubbleRayCandidate(const Mask& mk, V3 bgc, double bga, V3 ray, const View& v, const WorldTex& world,
                             double px, double py, double& outDepth, bool wide = false) {
  V3 m = mk.m;
  double mw = mk.w;
  V3 D = normalize(ray);
  V3 X = normalize(cross(v.up, D)), Y = cross(D, X);
  V3 n = normalize(X * m.x + Y * m.y - D * std::sqrt(std::max(0.0, 1 - (m.x * m.x + m.y * m.y))));
  V3 entry = ray * mw - D * (m.z * saturate(-dot(D, n)));
  if (bga > 0 && bga < dot(entry, v.fwd)) { outDepth = bga; return bgc; }
  V3 at = v.eye + entry;
  // Scene straight behind, carried through its own water path. It is the
  // fallback for exit rays the screen cannot answer and the small-bubble blend.
  V3 original = bga > 0 ? mediumOver(bgc, std::max(0.0, (bga - dot(entry, v.fwd)) / dot(D, v.fwd)), D)
                        : waterEnv(at, D);
  double F = dielectric(saturate(-dot(n, D)), 1.333);
  V3 R = reflect(D, n);
  // Upward reflections see the underside of the surface (Snell window, TIR
  // band); lower ones see the bed, approximated by the scene behind.
  V3 refl = bedReflection(bgc, bga, at, R);
  V3 through = original;
  if (F < 1) {
    V3 T = mrefract(D, n, 1.333);
    double chord = -2 * dot(T, n);
    V3 exitN = normalize(n + T * chord);
    V3 outDir = normalize(mrefract(T, -exitN, 1 / 1.333));
    V3 origin = entry + T * (m.z * chord);
    if (outDir.y > .45) through = mix(original, waterEnv(v.eye + origin, outDir), smoothstep(.45, .65, outDir.y));
    double dist = bga > mw ? std::min(3.0, bga - mw) : .85;
    for (int j = 0; j < 3; j++) {
      V3 p = origin + outDir * dist;
      double z = dot(p, v.fwd);
      if (z < .04) break;
      double sx = .5 + .5 * (dot(p, v.right) * v.rightW / z + px), sy = .5 - .5 * (dot(p, v.up) * v.upW / z + py);
      if (sx < 0 || sy < 0 || sx > 1 || sy > 1) {
        if (wide && j == 0 && bga > 0) {  // off-screen exit: wide estimate at the nearest on-screen point
          double hw;
          static const double spread = std::getenv("EB_BUBBLE_SPREAD") ? std::atof(std::getenv("EB_BUBBLE_SPREAD")) : .18;
          V3 c = wideSample(world, sx, sy, mw, spread, bgc, hw);
          double s2 = std::max(0.0, ((hw > mw ? hw : bga) - dot(origin, v.fwd)) / std::max(.05, dot(outDir, v.fwd)));
          if (outDir.y <= .45) through = mediumOver(c, s2, outDir);
        }
        break;
      }
      V3 hc;
      double hw;
      world.sample(sx, sy, hc, hw);
      if (hw <= mw) break;
      // Same 4-tap footprint filter as the current shader (temporal stability).
      double footprint = std::clamp(.0025 / std::max(m.z, .002), .08, .65);
      double spx = .56 * footprint * .035, spy = .83 * footprint * .035;
      V3 filtered = hc * .4;
      for (int k = 0; k < 4; k++) {
        V3 tc;
        double tw;
        world.sample(sx + spx, sy + spy, tc, tw);
        filtered += (tw > mw ? tc : hc) * .15;
        double nx = -spy, ny = spx;
        spx = nx, spy = ny;
      }
      double s2 = std::max(0.0, (hw - dot(origin, v.fwd)) / std::max(.05, dot(outDir, v.fwd)));
      through = mediumOver(filtered, s2, outDir);  // the exit-to-background water path
      dist = std::clamp((hw - dot(origin, v.fwd)) / std::max(.1, dot(outDir, v.fwd)), .005, 4.0);
    }
    F = 2 * F / (1 + F);
  } else {
    F = 1;
  }
  V3 lens = mix(through, refl, F);
  double projected = m.z * v.upW * double(v.h) / (2 * mw);
  outDepth = dot(entry, v.fwd);
  return mix(original, lens, smoothstep(.5, 2.0, projected));
}

// ------------------------------------------------------------------ Valley material ports
static V3 valleyBubble(const Mask& mk, V3 bgc, const View& v, V3 ray, bool fixed, V3 behind = V3(0),
                       V3 bgcPre = V3(0)) {
  double r2 = mk.m.x * mk.m.x + mk.m.y * mk.m.y;
  if (r2 < .55) return bgc;  // open core: straight-through scene
  double front = std::sqrt(1 - r2);
  V3 N = normalize(v.right * mk.m.x + v.up * (mk.m.y / .89) - v.fwd * front);
  V3 p = v.eye + ray * mk.w - v.fwd * (front * mk.m.z);
  V3 V = normalize(v.eye - p);
  V3 R = reflect(-V, N);
  double t = .585;  // mean tint .22 + .73 * E[r]
  if (fixed) {
    // The valley pass has no image of the scene behind: a constant bed colour
    // (hypothesized, BED below) carried over the water path to the bed.
    (void)behind;
    (void)bgcPre;
    V3 low = waterEnv(p, R);  // 14 m of haze for near-horizontal rays
    if (R.y < -.02) low = mix(low, mediumOver(BED, std::min(14.0, (p.y - YF) / -R.y), R), smoothstep(.02, .2, -R.y));
    return mix(low, waterEnv(p, R), smoothstep(-.05, .45, R.y));
  }
  double upper = smoothstep(-.6, .85, R.y);
  double arc = std::pow(saturate(dot(R, normalize(V3(-.42, .87, .26)))), 14.0);
  return mix(V3(.012, .048, .05), V3(.29, .47, .48), upper * upper) * (.50 + .4 * t) + V3(.62, .78, .71) * arc +
         V3(2.2, 2.05, 1.6) * std::pow(saturate(dot(R, SUN_W)), 90.0);
}

// ------------------------------------------------------------------ driver
#ifndef BUBBLE_NO_MAIN
int main(int argc, char** argv) {
  if (argc < 3) {
    std::fprintf(stderr, "usage: bubble <scene|closeup> <outdir> [threads]\n");
    return 2;
  }
  std::string mode = argv[1], out = argv[2];
  int threads = argc > 3 ? std::atoi(argv[3]) : 2;
  if (mode == "ref") {  // reference set: exact tracer only, random pixel jitter from one seed
    // usage: bubble ref <scene|closeup> <out.pfm> <spp> <seed> [threads]
    if (argc < 6) return 2;
    std::string view_ = argv[2], path = argv[3];
    int spp = std::atoi(argv[4]);
    uint64_t seed = std::strtoull(argv[5], nullptr, 10);
    threads = argc > 6 ? std::atoi(argv[6]) : 2;
    View rv;
    std::vector<Bubble> rb;
    if (view_ == "closeup") {
      rv = makeView(V3(0), V3(0, .08, 1), .08, 256, 256);
      rb = {{V3(0, .008, .10), .006}};
    } else {
      rv = makeView(V3(0), V3(0, .08, 1), .25, 512, 288);
      rb = {{V3(-.075, .030, .26), .003}, {V3(-.040, .005, .24), .005}, {V3(0, .025, .25), .008},
            {V3(.045, .010, .23), .011}, {V3(.088, .040, .27), .014}};
    }
    Image im = parallelImage(rv.w, rv.h, threads, [&](int x, int y) {
      V3 s = 0;
      for (int k = 0; k < spp; k++) {
        Rng rng = pixelRng(seed, x, y, k);
        double jx = rng.uniform(), jy = rng.uniform();
        s += traceExact(rv, rb, rv.eye, normalize(viewRay(rv, (x + jx) / rv.w, (y + jy) / rv.h, 0, 0)), -1, 0, 1);
      }
      return s / double(spp);
    });
    writePFM(path, im);
    return 0;
  }
  View view;
  std::vector<Bubble> bs;
  if (mode == "closeup") {
    view = makeView(V3(0), V3(0, .08, 1), .08, 256, 256);
    bs = {{V3(0, .008, .10), .006}};
  } else {
    view = makeView(V3(0), V3(0, .08, 1), .25, 512, 288);
    bs = {{V3(-.075, .030, .26), .003}, {V3(-.040, .005, .24), .005}, {V3(0, .025, .25), .008},
          {V3(.045, .010, .23), .011}, {V3(.088, .040, .27), .014}};
  }
  const int filmSide = 4;  // 16 film samples
  std::vector<std::string> names = {"exact", "current", "candidate", "valley", "valleyfix", "nobubble", "candidate2"};
  std::map<std::string, Image> img;
  for (auto& nme : names) img[nme] = Image(view.w, view.h);
  std::vector<double> sumW(size_t(view.w) * view.h, 0);
  // Exact: 8x8 stratified per pixel, deterministic.
  img["exact"] = parallelImage(view.w, view.h, threads, [&](int x, int y) {
    V3 s = 0;
    for (int k = 0; k < 64; k++) {
      double jx = (k % 8 + .5) / 8, jy = (k / 8 + .5) / 8;
      V3 ray = viewRay(view, (x + jx) / view.w, (y + jy) / view.h, 0, 0);
      s += traceExact(view, bs, view.eye, normalize(ray), -1, 0, 1);
    }
    return s / 64.0;
  });
  // Shader ports: 16 film samples, each with its own jittered world and mask.
  for (int f = 0; f < filmSide * filmSide; f++) {
    double jx = (f % filmSide + .5) / filmSide, jy = (f / filmSide + .5) / filmSide;
    double px = 2 * (.5 - jx) / view.w, py = 2 * (jy - .5) / view.h;
    WorldTex world = makeWorld(view, px, py);
    for (int y = 0; y < view.h; y++)
      for (int x = 0; x < view.w; x++) {
        double u = (x + .5) / view.w, vv = (y + .5) / view.h;
        V3 ray = viewRay(view, u, vv, px, py);
        V3 bgc = world.read(x, y);
        double bga = world.depth[size_t(y) * view.w + x];
        V3 dir = normalize(ray);
        // poolShade (simplified to the default branch) applied to a resolved colour
        auto pool = [&](V3 c, double depth) {
          if (depth <= 0) return segment(view.eye, dir);
          return mediumOver(c, depth * length(ray), dir);
        };
        V3 visible = pool(bgc, bga);
        Mask mk = bubbleMask(view, bs, ray, bga);
        V3 cur = visible, cand = visible, val = visible, valf = visible, cand2 = visible;
        if (mk.hit) {
          double od = 0;
          V3 lc = bubbleRayCurrent(mk, bgc, bga, ray, view, world, px, py, od);
          cur = pool(lc, od);
          V3 lf = bubbleRayCandidate(mk, bgc, bga, ray, view, world, px, py, od);
          cand = pool(lf, od);
          V3 l2 = bubbleRayCandidate(mk, bgc, bga, ray, view, world, px, py, od, true);
          cand2 = pool(l2, od);
          double r2 = mk.m.x * mk.m.x + mk.m.y * mk.m.y;
          double ringDepth = mk.w - std::sqrt(std::max(0.0, 1 - r2)) * mk.m.z;
          val = r2 < .55 ? visible : pool(valleyBubble(mk, visible, view, ray, false), ringDepth);
          // Ring candidate: post-medium radiance at the bubble; the scene behind the
          // ring point stands in for the bed (same rule as the lens candidate).
          V3 behind = bga > 0 ? mediumOver(bgc, std::max(0.0, (bga - ringDepth) * length(ray)), dir)
                              : waterEnv(view.eye + ray * ringDepth, dir);
          valf = r2 < .55 ? visible : pool(valleyBubble(mk, visible, view, ray, true, behind, bga > 0 ? bgc : V3(0)), ringDepth);
        }
        auto acc = [&](const char* k, V3 c) { Image& im = img[k]; im.set(x, y, im.get(x, y) + c / 16.0); };
        acc("current", cur);
        acc("candidate", cand);
        acc("valley", val);
        acc("valleyfix", valf);
        acc("nobubble", visible);
        acc("candidate2", cand2);
      }
  }
  // Bubble index map (1-based, 0 = none) at pixel centres, for the analysis.
  Image maskImg(view.w, view.h);
  for (int y = 0; y < view.h; y++)
    for (int x = 0; x < view.w; x++) {
      V3 ray = viewRay(view, (x + .5) / view.w, (y + .5) / view.h, 0, 0);
      double t;
      bool g;
      surfaceRadiance(view.eye, normalize(ray), t, g);
      Mask mk = bubbleMask(view, bs, ray, g ? t * dot(normalize(ray), view.fwd) : 0);
      double r2 = mk.m.x * mk.m.x + mk.m.y * mk.m.y;
      maskImg.set(x, y, mk.hit ? V3(mk.which + 1, std::sqrt(r2), mk.m.y) : V3(0));
    }
  writePFM(out + "/" + mode + "-mask.pfm", maskImg);
  for (auto& nme : names) {
    writePFM(out + "/" + mode + "-" + nme + ".pfm", img[nme]);
    writePNG(out + "/" + mode + "-" + nme + ".png", img[nme], 1.6);
  }
  // Radial profiles (luminance) in normalised elliptical radius for each bubble,
  // and separately along the vertical diameter (top / bottom asymmetric).
  FILE* csv = std::fopen((out + "/" + mode + "-profiles.csv").c_str(), "w");
  std::fprintf(csv, "bubble,radius_px,kind,rho");
  for (auto& nme : names) std::fprintf(csv, ",%s", nme.c_str());
  std::fprintf(csv, "\n");
  for (int i = 0; i < int(bs.size()); i++) {
    V3 c = bs[i].c - view.eye;
    double zc = dot(c, view.fwd);
    double cx = (.5 + .5 * dot(c, view.right) * view.rightW / zc) * view.w;
    double cy = (.5 - .5 * dot(c, view.up) * view.upW / zc) * view.h;
    double rx = bs[i].a * view.rightW * view.w / (2 * zc), ry = .89 * bs[i].a * view.upW * view.h / (2 * zc);
    const int bins = 20;
    std::vector<std::vector<double>> acc(names.size(), std::vector<double>(bins, 0));
    std::vector<int> cnt(bins, 0);
    for (int y = int(cy - ry) - 1; y <= int(cy + ry) + 1; y++)
      for (int x = int(cx - rx) - 1; x <= int(cx + rx) + 1; x++) {
        if (x < 0 || y < 0 || x >= view.w || y >= view.h) continue;
        double dx = (x + .5 - cx) / rx, dy = (y + .5 - cy) / ry, rho = std::sqrt(dx * dx + dy * dy);
        int b = int(rho * bins);
        if (b >= bins) continue;
        for (size_t k = 0; k < names.size(); k++) acc[k][b] += luminance(img[names[k]].get(x, y));
        cnt[b]++;
      }
    for (int b = 0; b < bins; b++) {
      if (!cnt[b]) continue;
      std::fprintf(csv, "%d,%.2f,radial,%.3f", i, ry, (b + .5) / bins);
      for (size_t k = 0; k < names.size(); k++) std::fprintf(csv, ",%.6f", acc[k][b] / cnt[b]);
      std::fprintf(csv, "\n");
    }
    for (int yy = int(cy - ry); yy <= int(cy + ry); yy++) {  // vertical diameter, signed rho (+ = top)
      int x = int(cx);
      if (yy < 0 || yy >= view.h || x < 0 || x >= view.w) continue;
      double rho = -(yy + .5 - cy) / ry;
      if (std::fabs(rho) > 1) continue;
      std::fprintf(csv, "%d,%.2f,vertical,%.3f", i, ry, rho);
      for (auto& nme : names) std::fprintf(csv, ",%.6f", luminance(img[nme].get(x, yy)));
      std::fprintf(csv, "\n");
    }
  }
  std::fclose(csv);
  std::printf("%s: wrote %s/%s-*.pfm\n", mode.c_str(), out.c_str(), mode.c_str());
  return 0;
}
#endif
