// Lupine sample-pattern study v2 (CPU, deterministic). Reuses the v1 scene,
// camera model and metrics (lupine_fixture.cpp, compiled with FIXTURE_NO_MAIN)
// and adds: several scene seeds, the Forest lens, isolated jitter/lens pattern
// variants, and a moving-camera sequence with converged per-frame references
// and a centre-ray G-buffer for reprojection (Reconstruction/temporal.py).
//
// Patterns (one camera sample per full pass, shared by every pixel, as in the
// engine, Lab/Renderer.swift:586-601):
//   engine       engine jitter + engine sunflower lens          (current)
//   prog         Halton(2,3) jitter + progressive lens (vdC 5/7) (variants.py "halton", multi-line)
//   engine-r2    R2 jitter + engine lens                         (variants.py "r2", one expression)
//   engine-perm  permuted stratified jitter + engine lens
//   engine-halton Halton(2,3) jitter + engine lens               (isolates the jitter change)
//   prog-r2      R2 jitter + progressive lens                    (isolates the lens change)
// Usage:
//   lupine_v2 still --config lupine|forest --seed S --ref-spp R --spps 8,16 --out DIR [--threads 2]
//   lupine_v2 sequence --seed S --frames 24 --first 84 --ref-spp 512 --variants engine:44,prog:32 --out DIR
// A sequence variant "name:n@rot" offsets the sample index by frame*n (a
// progressive pattern that advances every frame; for temporal accumulation).
#define FIXTURE_NO_MAIN
#include "lupine_fixture.cpp"

#include <map>
#include <sstream>

static CamSample patternSample(const std::string &p, int i, int n) {
  if (p == "engine") return engineSample(i, n);
  if (p == "prog") return progSample(i);
  if (p == "engine-r2") return engineDecorrelated(i, n, true);
  if (p == "engine-perm") return engineDecorrelated(i, n, false);
  CamSample e = engineSample(i, n), q = progSample(i);
  if (p == "engine-halton") return {q.jx, q.jy, e.lx, e.ly};
  if (p == "prog-r2") {
    double j = i + 0.5;
    return {std::fmod(0.5 + j * 0.7548776662466927, 1.0) - 0.5, std::fmod(0.5 + j * 0.5698402909980532, 1.0) - 0.5, q.lx, q.ly};
  }
  fprintf(stderr, "unknown pattern %s\n", p.c_str());
  exit(2);
}

static bool SKIP_NEAR = false;

static Image render(const std::string &p, int n, int offset) {
  Image im;
  parallelRows(CH, [&](int y) {
    for (int x = 0; x < CW; x++) {
      V3 sum{0, 0, 0};
      for (int i = 0; i < n; i++) {
        // Patterns that depend on n (engine family) use n; progressive ones use the global index.
        CamSample s = patternSample(p, offset + i, n);
        sum = sum + radiance(CX0 + x, CY0 + y, s, SKIP_NEAR);
      }
      V3 m = sum * (1.0 / n);
      double *px = im.at(x, y);
      px[0] = m.x; px[1] = m.y; px[2] = m.z;
    }
  });
  return im;
}

// Same estimator as v1 reference(): stratified lens and random pixel jitter,
// independent per pixel; two halves kept to measure the reference's own noise.
static Image referenceV2(int spp, uint32_t seed, Image &halfA, Image &halfB) {
  Image im, a, b;
  int side = std::max(1, int(std::sqrt(double(spp))));
  parallelRows(CH, [&](int y) {
    std::mt19937 rng(seed * 7919u + uint32_t(y));
    std::uniform_real_distribution<double> U(0, 1);
    for (int x = 0; x < CW; x++) {
      V3 sa{0, 0, 0}, sb{0, 0, 0};
      for (int k = 0; k < spp; k++) {
        int sxk = k % side, syk = (k / side) % side;
        double r = APERTURE * std::sqrt((sxk + U(rng)) / side), th = 6.283185307 * (syk + U(rng)) / side;
        CamSample s{U(rng) - 0.5, U(rng) - 0.5, r * std::cos(th), r * std::sin(th)};
        V3 v = radiance(CX0 + x, CY0 + y, s, SKIP_NEAR);
        if (k & 1) sb = sb + v; else sa = sa + v;
      }
      V3 m = (sa + sb) * (1.0 / spp), ma = sa * (2.0 / spp), mb = sb * (2.0 / spp);
      double *p = im.at(x, y), *pa = a.at(x, y), *pb = b.at(x, y);
      p[0] = m.x; p[1] = m.y; p[2] = m.z;
      pa[0] = ma.x; pa[1] = ma.y; pa[2] = ma.z;
      pb[0] = mb.x; pb[1] = mb.y; pb[2] = mb.z;
    }
  });
  halfA = a;
  halfB = b;
  return im;
}

// Centre-ray G-buffer: world hit position and an id (prim index, -1 ground, -2 sky).
static void gbuffer(Image &pos, Image &id) {
  parallelRows(CH, [&](int y) {
    for (int x = 0; x < CW; x++) {
      V3 o, d;
      primaryRay(CAM, CX0 + x, CY0 + y, CamSample{0, 0, 0, 0}, 1, o, d);
      Hit h = SCENE->trace(o, d, SKIP_NEAR);
      double *p = pos.at(x, y), *q = id.at(x, y);
      if (h.t >= 1e29) {
        p[0] = p[1] = p[2] = 0;
        q[0] = -2;
      } else {
        V3 w = o + d * h.t;
        p[0] = w.x; p[1] = w.y; p[2] = w.z;
        q[0] = h.ground ? -1 : h.prim;
      }
      q[1] = h.t >= 1e29 ? 0 : h.t;
      q[2] = 0;
    }
  });
}

static bool readPFM(const std::string &path, Image &im) {
  FILE *f = fopen(path.c_str(), "rb");
  if (!f) return false;
  char tag[3] = {0};
  int w = 0, h = 0;
  double scale = 0;
  if (fscanf(f, "%2s %d %d %lf", tag, &w, &h, &scale) != 4 || std::string(tag) != "PF" || w != im.w || h != im.h) { fclose(f); return false; }
  fgetc(f);
  std::vector<float> row(size_t(w) * 3);
  for (int y = h - 1; y >= 0; y--) {
    if (fread(row.data(), 4, row.size(), f) != row.size()) { fclose(f); return false; }
    for (int x = 0; x < w * 3; x++) im.rgb[size_t(y) * w * 3 + x] = row[x];
  }
  fclose(f);
  return true;
}

static std::vector<std::string> split(const std::string &s, char c) {
  std::vector<std::string> out;
  std::stringstream ss(s);
  for (std::string t; std::getline(ss, t, c);)
    if (!t.empty()) out.push_back(t);
  return out;
}

static void emitResult(const char *mode, const std::string &cfg, uint32_t seed, int frame, const std::string &p, int n,
                       bool rot, const Image &im, const Image &ref, double secs) {
  Err e = compare(im, ref);
  printf("{\"kind\":\"result\",\"mode\":\"%s\",\"config\":\"%s\",\"seed\":%u,\"frame\":%d,\"pattern\":\"%s\",\"spp\":%d,\"rot\":%d,"
         "\"rmse\":%.6g,\"relmse\":%.6g,\"psnr_tm\":%.3f,\"max_tm\":%.5f,\"p999_tm\":%.5f,\"cpu_s\":%.2f}\n",
         mode, cfg.c_str(), seed, frame, p.c_str(), n, rot ? 1 : 0, e.rmse, e.rel, e.psnrTm, e.maxTm, e.p999Tm, secs);
  fflush(stdout);
}

int main(int argc, char **argv) {
  if (argc < 2) { fprintf(stderr, "usage: lupine_v2 still|sequence ...\n"); return 2; }
  std::string mode = argv[1], out = "out", config = "lupine", spps = "8,16,22,32,44,64", variants = "engine:44,prog:32";
  std::string patterns = "engine,prog,engine-r2,engine-perm,engine-halton,prog-r2";
  uint32_t seed = 20261230u;
  int refSpp = 2048, frames = 24, first = 84;
  bool reuseRef = false;
  for (int i = 2; i < argc; i++) {
    std::string a = argv[i];
    auto next = [&]() { if (i + 1 >= argc) { fprintf(stderr, "missing value for %s\n", a.c_str()); exit(2); } return std::string(argv[++i]); };
    if (a == "--out") out = next();
    else if (a == "--config") config = next();
    else if (a == "--seed") seed = uint32_t(std::stoul(next()));
    else if (a == "--ref-spp") refSpp = std::stoi(next());
    else if (a == "--spps") spps = next();
    else if (a == "--patterns") patterns = next();
    else if (a == "--variants") variants = next();
    else if (a == "--frames") frames = std::stoi(next());
    else if (a == "--first") first = std::stoi(next());
    else if (a == "--reuse-ref") reuseRef = true;
    else if (a == "--threads") THREADS = std::max(1, std::stoi(next()));
    else { fprintf(stderr, "unknown option %s\n", a.c_str()); return 2; }
  }
  if (config == "forest") {
    // Forest shot lens (Lab/Expedition.swift shot 2): aperture 9 mm, focus 11 m,
    // lens 2.18. The fixture keeps its own field (not the forest scene) and
    // removes the near lupine layer, which would otherwise be a 0.6 m blur disc.
    APERTURE = 0.009; FOCUS = 11.0; SCALE = 2.18; SKIP_NEAR = true;
  } else if (config != "lupine") { fprintf(stderr, "unknown config\n"); return 2; }
  Scene scene(seed);
  SCENE = &scene;
  CAM = camera();
  if (mode == "still" && reuseRef) {
    // Extra spp points against an existing reference (float32 PFM, as written below).
    Image ref;
    if (!readPFM(out + "/reference.pfm", ref)) { fprintf(stderr, "cannot read %s/reference.pfm\n", out.c_str()); return 2; }
    for (auto &p : split(patterns, ','))
      for (auto &ns : split(spps, ',')) {
        int n = std::stoi(ns);
        double t = now();
        Image im = render(p, n, 0);
        emitResult("still", config, seed, -1, p, n, false, im, ref, now() - t);
        writePFM(out + "/" + p + "-" + ns + ".pfm", im);
      }
    return 0;
  }
  if (mode == "still") {
    double t0 = now();
    Image ha, hb;
    Image ref = referenceV2(refSpp, seed, ha, hb);
    Err self = compare(ha, hb);
    writePFM(out + "/reference.pfm", ref);
    writePFM(out + "/reference-halfA.pfm", ha);
    writePFM(out + "/reference-halfB.pfm", hb);
    printf("{\"kind\":\"reference\",\"mode\":\"still\",\"config\":\"%s\",\"seed\":%u,\"spp\":%d,\"seconds\":%.2f,\"halves_rmse\":%.6g,\"halves_psnr_tm\":%.3f,\"prims\":%zu}\n",
           config.c_str(), seed, refSpp, now() - t0, self.rmse, self.psnrTm, scene.prims.size());
    fflush(stdout);
    for (auto &p : split(patterns, ','))
      for (auto &ns : split(spps, ',')) {
        int n = std::stoi(ns);
        double t = now();
        Image im = render(p, n, 0);
        emitResult("still", config, seed, -1, p, n, false, im, ref, now() - t);
        writePFM(out + "/" + p + "-" + ns + ".pfm", im);
      }
    return 0;
  }
  if (mode == "sequence") {
    // Lupine shot motion (Expedition.swift shot 3, 192 frames): origin moves
    // (0.28, 0.09, 0.08) m and the look point 0.06 m over the shot; focus pulls
    // 0.57 -> 0.91 m with smoothstep. Frames `first`.. use the same per-frame
    // deltas in the fixture's coordinates (fixture camera looks along +z),
    // relative to frame 84 so that the composition of shot frame 84 is the v1 crop.
    Camera base = camera();
    V3 look0 = base.eye + base.fwd * 0.81;
    struct V { std::string p; int n; bool rot; };
    std::vector<V> vs;
    for (auto &s : split(variants, ',')) {
      auto c = s.find(':');
      std::string p = s.substr(0, c), rest = s.substr(c + 1);
      bool rot = rest.find("@rot") != std::string::npos;
      vs.push_back({p, std::stoi(rest), rot});
    }
    for (int f = 0; f < frames; f++) {
      int k = first + f;
      double t = k / 191.0, sm = t * t * (3 - 2 * t), dt0 = t - 84 / 191.0;
      Camera c;
      c.eye = base.eye + V3{0.28, 0.09, 0.08} * dt0;
      V3 look = look0 + V3{0.06, 0, 0} * dt0;
      c.fwd = norm(look - c.eye);
      c.right = norm(cross(V3{0, 1, 0}, c.fwd));
      c.up = cross(c.fwd, c.right);
      CAM = c;
      FOCUS = 0.57 + 0.34 * sm;
      char tag[32];
      snprintf(tag, sizeof tag, "%03d", k);  // shot frame number
      double t0 = now();
      Image ha, hb, ref;
      Err self{0, 0, 0, 0, 0};
      if (reuseRef) {   // extra variants against the references already in --out
        if (!readPFM(out + "/ref-" + tag + ".pfm", ref)) { fprintf(stderr, "missing ref-%s.pfm\n", tag); return 2; }
      } else {
        ref = referenceV2(refSpp, seed * 131u + uint32_t(k), ha, hb);
        self = compare(ha, hb);
        writePFM(out + "/ref-" + tag + ".pfm", ref);
        writePFM(out + "/refA-" + tag + ".pfm", ha);
        writePFM(out + "/refB-" + tag + ".pfm", hb);
        Image pos, id;
        gbuffer(pos, id);
        writePFM(out + "/pos-" + tag + ".pfm", pos);
        writePFM(out + "/id-" + tag + ".pfm", id);
      }
      printf("{\"kind\":\"frame\",\"frame\":%d,\"shot_frame\":%d,\"focus\":%.6f,\"eye\":[%.9f,%.9f,%.9f],\"fwd\":[%.9f,%.9f,%.9f],"
             "\"right\":[%.9f,%.9f,%.9f],\"up\":[%.9f,%.9f,%.9f],\"scale\":%.4f,\"full\":[%d,%d],\"crop\":[%d,%d,%d,%d],"
             "\"ref_spp\":%d,\"ref_seconds\":%.2f,\"halves_psnr_tm\":%.3f}\n",
             f, k, FOCUS, c.eye.x, c.eye.y, c.eye.z, c.fwd.x, c.fwd.y, c.fwd.z, c.right.x, c.right.y, c.right.z,
             c.up.x, c.up.y, c.up.z, SCALE, FW, FH, CX0, CY0, CW, CH, refSpp, now() - t0, self.psnrTm);
      fflush(stdout);
      for (auto &v : vs) {
        double t1 = now();
        Image im = render(v.p, v.n, v.rot ? f * v.n : 0);
        emitResult("sequence", config, seed, f, v.p, v.n, v.rot, im, ref, now() - t1);
        writePFM(out + "/" + v.p + "-" + std::to_string(v.n) + (v.rot ? "rot" : "") + "-" + tag + ".pfm", im);
      }
    }
    return 0;
  }
  fprintf(stderr, "unknown mode %s\n", mode.c_str());
  return 2;
}
