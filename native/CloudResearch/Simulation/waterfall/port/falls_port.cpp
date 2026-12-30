// CPU port of the River Valley waterfall look, rasterised from the production
// geometry generator (native/Phase6731/Core/Scene.cpp life(), compiled
// unmodified against Geometry/shim with -DEB_CREST -DEB_OPTICS and EB_VEIL=1).
//
// Shading "current" ports Valley.metal's cutout waterfall branch (ids 12-14.5,
// lines ~364-410, with EB_FEATURES & 2097152 for the inner sheet) and the shared
// lighting tail (surfaceDirect * sun + surfaceAmbient with the projected sky,
// shadow visibility 1, no aerial fog). Shading "candidate" is the aerated-sheet
// model of sheet_model.h as a cutout shader (Shaders/Look/waterfall-sheet.patch).
//
// Film accumulation: 16 jittered film samples; each sample rasterises every
// triangle with a depth test, and the hashed discard uses the engine's
// per-pixel order and per-sample turn (v.params.x * target.x + 1) / 2.
//
// Usage: falls_port <current|candidate> <out-prefix> [frame] [threads]
// Writes <prefix>.pfm/.png and <prefix>-coverage.pfm (fraction of film samples
// that hit falls geometry).
#include <atomic>
#include <cstdlib>
#include <mutex>
#include "../src/sheet_model.h"
#include "../src/valley_port.h"
#include "../src/falls_common.h"

extern "C" const void* life(int frame, int stage, int route, int* count);

using namespace ebref;
using namespace vport;

struct Vtx { float p[4], n[4]; };
struct Tri { V3 p[3]; double nrm[3][4]; double id; };

struct Frag {  // interpolated attributes
  V3 world;
  double n[4];
  double id;
  int px, py;
};

static bool shadeCurrent(const Frag& a, const FallsView& v, double turn, Surface& s, double& shelter) {
  V3 p = a.world;
  V3 Vd = normalize(v.eye - p);
  V3 N = normalize(V3(a.n[0], a.n[1], a.n[2]));
  if (dot(N, Vd) < 0) N = -N;
  double t = a.n[3], id = a.id, time = v.time;
  s = Surface();
  s.n = N;
  shelter = 1;
  if (id < 12.5) {
    if (p.y < 0.) return false;
    double a0 = noise({p.x * 5., p.y * 1.4 + time * 5.});
    double age = (std::sqrt(.1936 + 19.62 * std::max(0., 3.72 - p.y)) - .44) / 9.81;
    V2 sheetc{p.x * 18. + p.z * 2., (age - time) * 21.};
    sheetc.x += 1.4 * noise(sheetc * .49) + .41 * noise(sheetc * 1.5);
    double strands = noise(V2{sheetc.x * 4., sheetc.y * .63} + V2{a0, a0});
    double air0 = billows(sheetc * .74 + V2{0., strands * .31});
    double aerated = saturate(.19 * strands + .84 * air0 + .30 * smoothstep(.12, .72, age));
    double froth = noise(sheetc * 4.2 + V2{strands * 2., strands * 2.});
    double fibre = noise({p.x * 150. + p.z * 31. + 2.4 * strands, (age - time) * 17. + froth * 1.5});
    double fine = noise({p.x * 390. + p.z * 90., (age - time) * 29.});
    double edge = saturate(std::fabs(a.n[0]) / .43);
    double cover = smoothstep(.26, .80, .52 * fibre + .22 * fine + .34 * froth + .22 * aerated - (id > 12.1 ? .10 : .0));
    cover = saturate(cover + .9 * (1. - smoothstep(.16, .52, age)));
    cover *= 1. - smoothstep(.35, 1., edge) * .85;
    if (id > 12.35) {  // EB_FEATURES & 2097152 inner sheet
      double thickness = a.n[1];
      double mass = smoothstep(.008, .08, thickness);
      double ripple = noise({p.x * 7. + age * 1.5, (age - time) * 4.});
      double cloud = noise({p.x * 16. + 2 * ripple, (age - time) * 7.});
      cover = mass;
      aerated = saturate(.36 + .19 * cloud + .14 * ripple + .09 * age + .07 * froth);
      fibre = mix(.5, .66 * ripple + .34 * fibre, .5);
      froth = mix(.5, froth, .35);
    }
    double order = fract(52.9829189 * fract(a.px * .06711056 + a.py * .00583715));
    if (cover < fract(order + turn)) return false;
    double white = smoothstep(.36, .92, aerated);
    s.base = mix(V3(.10, .165, .165), V3(.80, .835, .85), white) * (.60 + .40 * t);
    s.through = s.base * .55;
    s.rough = .30;
    s.n = normalize(N + V3((fibre - .5) * 1.9, (froth - .5) * .9, 0));
    s.ao = .40 + .60 * smoothstep(.15, .75, fibre * .55 + froth * .45);
    shelter = .85;
    return true;
  }
  if (id < 14.5) {  // spray specks
    s.base = V3(.72, .78, .82);
    s.through = .35;
    s.rough = .5;
    shelter = .9;
    return true;
  }
  return false;
}

// Candidate: one physical model (sheet_model.h) for crest, filaments and inner
// sheet. Connected sheet (crest mesh, inner sheet 12.44): opacity
// C (1 - e^-tau) with C the breakup coverage. Filament ribbons (12, 12.2): the
// detached packets, tau_p = .25 sigma (1-C) * 2.5 envelope * 2/3, shared over
// the ~3.5 overlapping ribbons. Shading: two-stream conservative slab with
// s = .75 (1-g), g = .85: R = s tau/(1+s tau), T = 1/(1+s tau) - e^-tau, both
// divided by the per-fragment opacity because surviving fragments carry the
// whole scattered radiance. Gentle ripple normals, no fibre kick.
struct SlabShade { double opacity, R, T; };
static SlabShade slab(double tau, double cover) {
  double s = .75 * (1 - .85) * tau, scatter = 1 - std::exp(-tau);
  SlabShade r;
  r.opacity = cover * scatter;
  double inv = 1 / std::max(scatter, 1e-4);
  r.R = s / (1 + s) * inv;
  r.T = std::max(0.0, 1 / (1 + s) - std::exp(-tau)) * inv;
  return r;
}
static bool shadeCandidate(const Frag& a, const FallsView& v, double turn, Surface& s, double& shelter) {
  V3 p = a.world;
  V3 Vd = normalize(v.eye - p);
  V3 N = normalize(V3(a.n[0], a.n[1], a.n[2]));
  if (dot(N, Vd) < 0) N = -N;
  double id = a.id, time = v.time;
  s = Surface();
  s.n = N;
  shelter = 1;
  if (id < 12.5) {
    if (p.y < 0.) return false;
    double age = sheet::ageAt(p.x, p.y), birth = time - age;
    double alpha = sheet::voids(p.x, age);
    double sigma = sheet::sigmaBubbles(alpha);
    double conn = sheet::coverage(p.x, birth, age);
    bool ribbon = (id > 12.1 && id < 12.35) ||
                  (id < 12.1 && std::fabs(a.n[1] - .22) < 1e-4 && std::fabs(a.n[2] + 1) < 1e-4);
    SlabShade sh;
    if (ribbon) {
      double env = sheet::envelope(p.x, birth, age);
      double tauP = .25 * sigma * (1 - conn) * 2.5 * env * (2. / 3.) * sheet::ss(.2, .45, age);
      sh = slab(tauP, 1.0);
      sh.opacity = 1 - std::exp(-tauP / 3.5);  // per ribbon; ~3.5 ribbons overlap
      double edge = saturate(std::fabs(a.n[0]) / .43);
      sh.opacity *= 1. - smoothstep(.35, 1., edge) * .85;
    } else {
      double tau = sigma * sheet::waterThickness(p.x, birth, age) / (1 - alpha);
      sh = slab(tau, conn);
    }
    double order = fract(52.9829189 * fract(a.px * .06711056 + a.py * .00583715));
    if (sh.opacity < fract(order + turn)) return false;
    V3 white(.93, .97, .97);  // bubbly water: conservative with a faint water tint
    s.base = white * sh.R;
    s.through = white * sh.T;
    s.f0 = .02;
    s.rough = mix(.08, .35, smoothstep(.03, .2, alpha));
    double ripple = noise({p.x * 7. + age * 1.5, (age - time) * 4.}) - .5;
    s.n = normalize(N + V3(.25 * ripple, .10 * ripple, 0));
    shelter = .85;
    return true;
  }
  if (id < 14.5) {
    s.base = V3(.72, .78, .82);
    s.through = .35;
    s.rough = .5;
    shelter = .9;
    return true;
  }
  return false;
}

int main(int argc, char** argv) {
  if (argc < 3) {
    std::fprintf(stderr, "usage: falls_port <current|candidate> <out-prefix> [frame] [threads]\n");
    return 2;
  }
  std::string variant = argv[1], out = argv[2];
  int frame = argc > 3 ? std::atoi(argv[3]) : kFrame;
  int threads = argc > 4 ? std::atoi(argv[4]) : 2;
  setenv("EB_VEIL", "1", 1);
  int count = 0;
  const Vtx* vs = (const Vtx*)life(frame, 12, 15, &count);
  FallsView v = fallsView(frame / 24.0);
  SkyField air = SkyField::project(v.L);      // backdrop shading (engine convention)
  SkyField around = fallsSurroundings(v);     // ambient light on the falls
  std::vector<Tri> tris;
  for (int i = 0; i + 2 < count; i += 3) {
    double id = vs[i].p[3];
    if (id < 11.9 || id > 14.5) continue;  // falls cutouts (12, 12.2, 12.44) and spray (13)
    Tri t;
    for (int k = 0; k < 3; k++) {
      t.p[k] = V3(vs[i + k].p[0], vs[i + k].p[1], vs[i + k].p[2]);
      for (int c = 0; c < 4; c++) t.nrm[k][c] = vs[i + k].n[c];
    }
    t.id = id;
    tris.push_back(t);
  }
  std::fprintf(stderr, "%zu falls triangles\n", tris.size());
  auto shade = variant == "candidate" ? shadeCandidate : shadeCurrent;
  const int W = kW, H = kH, side = 4;
  Image acc(W, H), cov(W, H);
  for (int f = 0; f < side * side; f++) {
    double jx = (f % side + .5) / side, jy = (f / side + .5) / side;
    double turn = 1 - jx;  // (params.x * width + 1) / 2 with params.x = 2 (.5 - jx) / width
    std::vector<double> zbuf(size_t(W) * H, kInf);
    std::vector<V3> col(size_t(W) * H, V3(0));
    std::vector<std::mutex> rowLock(H);
    std::atomic<size_t> next{0};
    auto work = [&]() {
      for (size_t ti; (ti = next.fetch_add(1)) < tris.size();) {
        const Tri& t = tris[ti];
        double sx[3], sy[3], iz[3];
        bool ok = true;
        for (int k = 0; k < 3; k++) {
          V3 q = t.p[k] - v.eye;
          double z = dot(q, v.fwd);
          if (z < .05) { ok = false; break; }
          sx[k] = (.5 + .5 * dot(q, v.right) * v.rightW / z) * W;
          sy[k] = (.5 - .5 * dot(q, v.up) * v.upW / z) * H;
          iz[k] = 1 / z;
        }
        if (!ok) continue;
        double area = (sx[1] - sx[0]) * (sy[2] - sy[0]) - (sx[2] - sx[0]) * (sy[1] - sy[0]);
        if (std::fabs(area) < 1e-12) continue;
        int x0 = std::max(0, int(std::floor(std::min({sx[0], sx[1], sx[2]}) - jx)));
        int x1 = std::min(W - 1, int(std::ceil(std::max({sx[0], sx[1], sx[2]}) - jx)));
        int y0 = std::max(0, int(std::floor(std::min({sy[0], sy[1], sy[2]}) - jy)));
        int y1 = std::min(H - 1, int(std::ceil(std::max({sy[0], sy[1], sy[2]}) - jy)));
        for (int y = y0; y <= y1; y++)
          for (int x = x0; x <= x1; x++) {
            double px = x + jx, py = y + jy;
            double w0 = ((sx[1] - px) * (sy[2] - py) - (sx[2] - px) * (sy[1] - py)) / area;
            double w1 = ((sx[2] - px) * (sy[0] - py) - (sx[0] - px) * (sy[2] - py)) / area;
            double w2 = 1 - w0 - w1;
            if (w0 < 0 || w1 < 0 || w2 < 0) continue;
            double pz = w0 * iz[0] + w1 * iz[1] + w2 * iz[2];
            double z = 1 / pz;
            double b0 = w0 * iz[0] * z, b1 = w1 * iz[1] * z, b2 = w2 * iz[2] * z;  // perspective-correct
            size_t pi = size_t(y) * W + x;
            {
              std::lock_guard<std::mutex> lk(rowLock[y]);
              if (z >= zbuf[pi]) continue;
            }
            Frag fr;
            fr.world = t.p[0] * b0 + t.p[1] * b1 + t.p[2] * b2;
            for (int c = 0; c < 4; c++) fr.n[c] = t.nrm[0][c] * b0 + t.nrm[1][c] * b1 + t.nrm[2][c] * b2;
            fr.id = t.id;
            fr.px = x;
            fr.py = y;
            Surface s;
            double shelter;
            if (!shade(fr, v, turn, s, shelter)) continue;
            V3 Vd = normalize(v.eye - fr.world);
            V3 sun = kSun * sunVisible(fr.world, v.L);  // shadow map stand-in: the cliff
            V3 open = around.mean(s.n), light = open * shelter;
            V3 back = around.mean(-s.n) * shelter;
            V3 R = reflect(-Vd, s.n);
            V3 mirror = around.mean(R) * shelter;
            V3 c = surfaceDirect(s, v.L, Vd) * sun + surfaceAmbient(s, Vd, light, back, mirror);
            c = vmin(c, 24.);
            std::lock_guard<std::mutex> lk(rowLock[y]);
            if (z < zbuf[pi]) {
              zbuf[pi] = z;
              col[pi] = c;
            }
          }
      }
    };
    std::vector<std::thread> pool;
    for (int i = 1; i < threads; i++) pool.emplace_back(work);
    work();
    for (auto& th : pool) th.join();
    for (int y = 0; y < H; y++)
      for (int x = 0; x < W; x++) {
        size_t pi = size_t(y) * W + x;
        V3 bg;
        double bz = backdrop(v, x + jx, y + jy, W, H, bg, air);
        bool hit = zbuf[pi] < bz;
        acc.set(x, y, acc.get(x, y) + (hit ? col[pi] : bg) / double(side * side));
        cov.set(x, y, cov.get(x, y) + V3(hit ? 1.0 : 0.0) / double(side * side));
      }
    std::fprintf(stderr, "film sample %d/%d\r", f + 1, side * side);
  }
  std::fprintf(stderr, "\n");
  writePFM(out + ".pfm", acc);
  writePNG(out + ".png", acc, kExposure);
  writePFM(out + "-coverage.pfm", cov);
  return 0;
}
