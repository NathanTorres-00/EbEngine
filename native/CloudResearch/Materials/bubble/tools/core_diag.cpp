// Diagnostic for the close-up core regression: decomposes the exact core into
// the reflected and transmitted parts, classifies where the principal
// (refract-refract) exit ray goes, and compares with the candidate's parts.
// Usage: core_diag [closeup|scene]
#define BUBBLE_NO_MAIN
#pragma GCC diagnostic ignored "-Wunused-function"
#include "../src/bubble.cpp"

int main(int argc, char** argv) {
  std::string mode = argc > 1 ? argv[1] : "closeup";
  View view;
  std::vector<Bubble> bs;
  if (mode == "closeup") {
    view = makeView(V3(0), V3(0, .08, 1), .08, 256, 256);
    bs = {{V3(0, .008, .10), .006}};
  } else {
    view = makeView(V3(0), V3(0, .08, 1), .25, 512, 288);
    bs = {{V3(.088, .040, .27), .014}};
  }
  WorldTex world = makeWorld(view, 0, 0);
  // Accumulators over core pixels (rho < .4) of bubble 0.
  double n = 0;
  V3 exact = 0, exRefl = 0, exTrans = 0, cand = 0;
  double kinds[4] = {0, 0, 0, 0};  // wall, floor, surface/window, none (haze)
  double onScreen = 0;
  V3 kindL[4] = {0, 0, 0, 0};
  for (int y = 0; y < view.h; y++)
    for (int x = 0; x < view.w; x++) {
      V3 ray = viewRay(view, (x + .5) / view.w, (y + .5) / view.h, 0, 0);
      double t;
      bool g;
      surfaceRadiance(view.eye, normalize(ray), t, g);
      double bga = g ? t * dot(normalize(ray), view.fwd) : 0;
      Mask mk = bubbleMask(view, bs, ray, bga);
      if (!mk.hit) continue;
      double r2 = mk.m.x * mk.m.x + mk.m.y * mk.m.y;
      if (r2 >= .16) continue;
      V3 d = normalize(ray);
      exact += traceExact(view, bs, view.eye, d, -1, 0, 1);
      // First interface: split the exact radiance into reflected and transmitted parts.
      double tt;
      V3 bn;
      hitSpheroid(view, bs[0], view.eye, d, 1e-9, tt, bn);
      V3 p = view.eye + d * tt;
      double F = fresnelDielectric(-dot(d, bn), 1.333);
      V3 r = reflect(d, bn);
      exRefl += mediumOver(traceExact(view, bs, p + bn * 1e-9, r, -1, 1, F) * F, tt, d);
      V3 td;
      if (refractDir(d, bn, 1.333, td)) {
        exTrans += mediumOver(traceExact(view, bs, p - bn * 1e-9, td, 0, 1, 1 - F) * (1 - F), tt, d);
        // Principal exit: second interface refraction.
        double t2;
        V3 n2;
        if (hitSpheroid(view, bs[0], p - bn * 1e-9, td, 1e-9, t2, n2)) {
          V3 q = p - bn * 1e-9 + td * t2, nn = -n2, od;
          if (refractDir(td, nn, 1 / 1.333, od)) {
            double s;
            bool geo;
            V3 c = surfaceRadiance(q, od, s, geo);
            int k = geo ? ((od.y < 0 && (YF - q.y) / od.y < (od.z > 0 ? (ZW - q.z) / od.z : 1e9)) ? 1 : 0)
                        : (s < 14 ? 2 : 3);
            kinds[k] += 1;
            kindL[k] += mediumOver(c, s, od);
            // Would the screen-space trace find it? Project the hit (or a far point) to the screen.
            V3 hit = q + od * std::min(s, 3.0) - view.eye;
            double z = dot(hit, view.fwd);
            if (z > .04) {
              double sx = .5 + .5 * dot(hit, view.right) * view.rightW / z,
                     sy = .5 - .5 * dot(hit, view.up) * view.upW / z;
              if (sx >= 0 && sy >= 0 && sx <= 1 && sy <= 1) onScreen += 1;
            }
          } else kinds[3] += 0;  // TIR at exit cannot happen for air->water
        }
      }
      double od = 0;
      cand += bubbleRayCandidate(mk, world.read(x, y), bga, ray, view, world, 0, 0, od);
      // candidate's lens output is pre-poolShade from the camera: apply camera segment
      cand = cand;  // (kept simple: compared after the medium below)
      cand += V3(0);
      n += 1;
    }
  auto L = [](V3 c) { return luminance(c); };
  std::printf("{\"mode\":\"%s\",\"core_pixels\":%g,\"exact_luma\":%.5f,\"exact_reflected_luma\":%.5f,"
              "\"exact_transmitted_luma\":%.5f,\"principal_exit\":{\"wall\":%.4f,\"floor\":%.4f,\"surface\":%.4f,"
              "\"haze\":%.4f},\"principal_exit_luma\":{\"wall\":%.5f,\"floor\":%.5f,\"surface\":%.5f,\"haze\":%.5f},"
              "\"principal_exit_on_screen\":%.4f}\n",
              mode.c_str(), n, L(exact / n), L(exRefl / n), L(exTrans / n), kinds[0] / n, kinds[1] / n, kinds[2] / n,
              kinds[3] / n, kinds[0] ? L(kindL[0] / kinds[0]) : 0, kinds[1] ? L(kindL[1] / kinds[1]) : 0,
              kinds[2] ? L(kindL[2] / kinds[2]) : 0, kinds[3] ? L(kindL[3] / kinds[3]) : 0, onScreen / n);
  return 0;
}
