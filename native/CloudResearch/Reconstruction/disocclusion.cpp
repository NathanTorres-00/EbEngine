// Disocclusion-aware indirect ray budgeting model (CPU, deterministic).
//
// The film's indirect light (Metal/Transport.metal valleyPaths, history mode 2)
// traces one probe ray per 12x12-pixel cell (320x180 at 4K) and spends 3x the
// rays on a cell when its reprojection into the previous frame fails. The test
// looks at ONE previous cell (floor of the reprojected position) and requires
// matching sign, facing > 0.90 and |depth error| < 0.02 + 0.022 z.
//
// Hypothesis: in thin foliage most "fresh" cells are not disoccluded at all;
// the probe ray through a cell centre simply lands on a different blade from
// frame to frame. This fixture renders the probe grid for two consecutive
// frames of a moving camera over the lupine fixture's foliage field and counts
// for every cell:
//   engine   : fresh by the engine rule (single nearest previous cell)
//   nbhd3    : fresh only if none of the 3x3 previous cells passes the rule
//   truth    : the current hit point is hidden from the previous eye
//              (genuine disocclusion; shadow ray from the previous camera)
// and reports false-fresh (fresh but visible before) and missed (reused but
// disoccluded) rates, with the ray cost 4 x (1 + 2 x fresh) per cell.
//
// Usage: disocclusion [--frames N]   (prints one JSON object)
#define FIXTURE_NO_MAIN
#include "../Sampling/lupine_fixture.cpp"

namespace dis {
const int GW = 320, GH = 180;
struct Cell { bool valid; double z; V3 n, p; int prim; };

struct Pose { V3 eye, fwd, right, up; };
static Pose pose(V3 eye, V3 look) {
  Pose c;
  c.eye = eye;
  c.fwd = norm(look - eye);
  c.right = norm(cross(V3{0, 1, 0}, c.fwd));
  c.up = cross(c.fwd, c.right);
  return c;
}
static V3 cellDir(const Pose &c, int i, int j) {
  double aspect = double(FW) / FH;
  double qx = ((i + 0.5) / GW) * 2 - 1, qy = 1 - ((j + 0.5) / GH) * 2;
  return norm(c.fwd + c.right * (qx * aspect / SCALE) + c.up * (qy / SCALE));
}
static std::vector<Cell> grid(const Scene &s, const Pose &c) {
  std::vector<Cell> g(size_t(GW) * GH);
  for (int j = 0; j < GH; j++)
    for (int i = 0; i < GW; i++) {
      V3 d = cellDir(c, i, j);
      Hit h = s.trace(c.eye, d, false);
      Cell &k = g[size_t(j) * GW + i];
      k.valid = h.t < 46 && (h.prim >= 0 || h.ground);
      if (!k.valid) continue;
      k.p = c.eye + d * h.t;
      k.z = dot(k.p - c.eye, c.fwd);
      V3 n = h.n;
      // Blades and stems are flat triangles in the real mesh: one face normal per
      // primitive. Model each cylinder as a flat ribbon with a fixed random facing.
      if (h.prim >= 0 && s.prims[h.prim].kind == 0) {
        double a = 6.283185307 * std::fmod(h.prim * 0.6180339887, 1.0);
        n = V3{std::cos(a), 0.15, std::sin(a)};
        n = norm(n);
      }
      if (dot(n, d) > 0) n = n * -1;
      // Transport.metal: foliage normals are bent towards +y by 0.55 before use;
      // the guide stores the unbent hit normal, which is what the test compares.
      k.n = n;
      k.prim = h.ground ? -2 : h.prim;
    }
  return g;
}
static bool rule(const Cell &now, const Cell &prev, double zz) {
  if (!prev.valid) return false;
  double facing = dot(now.n, prev.n), error = std::fabs(prev.z - zz);
  return facing > 0.90 && error < 0.02 + 0.022 * zz;
}
struct Counts { long valid = 0, freshEngine = 0, freshNbhd = 0, disoccluded = 0, falseEngine = 0, falseNbhd = 0, missedEngine = 0, missedNbhd = 0; };
static Counts compare(const Scene &s, const Pose &was, const std::vector<Cell> &before, const Pose &now, const std::vector<Cell> &after) {
  Counts c;
  double aspect = double(FW) / FH;
  for (int j = 0; j < GH; j++)
    for (int i = 0; i < GW; i++) {
      const Cell &k = after[size_t(j) * GW + i];
      if (!k.valid) continue;
      c.valid++;
      V3 delta = k.p - was.eye;
      double zz = dot(delta, was.fwd);
      bool engineReuse = false, nbhdReuse = false;
      if (zz > 0) {
        double px = dot(delta, was.right) * (SCALE / aspect) / zz, py = dot(delta, was.up) * SCALE / zz;
        int ci = int(std::floor((0.5 + 0.5 * px) * GW)), cj = int(std::floor((0.5 - 0.5 * py) * GH));
        if (ci >= 0 && cj >= 0 && ci < GW && cj < GH) engineReuse = rule(k, before[size_t(cj) * GW + ci], zz);
        for (int dj = -1; dj <= 1 && !nbhdReuse; dj++)
          for (int di = -1; di <= 1 && !nbhdReuse; di++) {
            int a = ci + di, b = cj + dj;
            if (a >= 0 && b >= 0 && a < GW && b < GH) nbhdReuse = rule(k, before[size_t(b) * GW + a], zz);
          }
      }
      // Genuine disocclusion: the point is outside the previous view, or a
      // nearer surface blocks it from the previous eye.
      bool hidden = zz <= 0;
      if (!hidden) {
        V3 d = norm(k.p - was.eye);
        double dist = std::sqrt(dot(k.p - was.eye, k.p - was.eye));
        Hit h = s.trace(was.eye, d, false);
        hidden = h.t < dist * (1 - 2e-3) - 1e-3;
      }
      c.freshEngine += !engineReuse;
      c.freshNbhd += !nbhdReuse;
      c.disoccluded += hidden;
      c.falseEngine += !engineReuse && !hidden;
      c.falseNbhd += !nbhdReuse && !hidden;
      c.missedEngine += engineReuse && hidden;
      c.missedNbhd += nbhdReuse && hidden;
    }
  return c;
}
}  // namespace dis

int main(int argc, char **argv) {
  int frames = 6;
  for (int i = 1; i < argc; i++)
    if (!strcmp(argv[i], "--frames") && i + 1 < argc) frames = atoi(argv[++i]);
  Scene scene(20261230u);
  struct Path { const char *name; V3 eye0, step, look0, lookStep; };
  // Per-frame motion of the film shots (Lab/Expedition.swift), applied in the fixture field.
  std::vector<Path> paths = {
      {"lupine-like (1.5 mm/frame lateral)", {0, 0, 0}, {0.28 / 191, 0.09 / 191, 0.08 / 191}, {0.02, 0.07, 1}, {0.06 / 191, 0, 0}},
      {"forest-like (3.7 cm/frame forward)", {0, 0.1, 0}, {0.0023, 0.0034, 0.0366}, {0.2, 0.05, 6}, {0, 0, 0.026}},
      {"river-like (3.0 cm/frame diagonal)", {-0.2, 0.2, 0}, {0.0225, -0.0025, 0.02}, {1.5, -0.1, 6}, {0.0083, 0, 0.018}},
  };
  printf("{\"grid\":[%d,%d],\"paths\":[", dis::GW, dis::GH);
  for (size_t pi = 0; pi < paths.size(); pi++) {
    const Path &p = paths[pi];
    dis::Counts tot;
    for (int f = 0; f < frames; f++) {
      dis::Pose a = dis::pose(p.eye0 + p.step * f, p.look0 + p.lookStep * f);
      dis::Pose b = dis::pose(p.eye0 + p.step * (f + 1), p.look0 + p.lookStep * (f + 1));
      auto ga = dis::grid(scene, a), gb = dis::grid(scene, b);
      dis::Counts c = dis::compare(scene, a, ga, b, gb);
      tot.valid += c.valid; tot.freshEngine += c.freshEngine; tot.freshNbhd += c.freshNbhd; tot.disoccluded += c.disoccluded;
      tot.falseEngine += c.falseEngine; tot.falseNbhd += c.falseNbhd; tot.missedEngine += c.missedEngine; tot.missedNbhd += c.missedNbhd;
    }
    double v = double(tot.valid);
    double fe = tot.freshEngine / v, fn = tot.freshNbhd / v;
    printf("%s{\"path\":\"%s\",\"frames\":%d,\"valid_cells\":%ld,\"fresh_engine\":%.4f,\"fresh_nbhd3\":%.4f,\"disoccluded\":%.4f,"
           "\"false_fresh_engine\":%.4f,\"false_fresh_nbhd3\":%.4f,\"missed_engine\":%.4f,\"missed_nbhd3\":%.4f,"
           "\"rays_per_cell_engine\":%.3f,\"rays_per_cell_nbhd3\":%.3f,\"rays_per_cell_truth\":%.3f}",
           pi ? "," : "", p.name, frames, tot.valid, fe, fn, tot.disoccluded / v, tot.falseEngine / v, tot.falseNbhd / v,
           tot.missedEngine / v, tot.missedNbhd / v, 4 * (1 + 2 * fe), 4 * (1 + 2 * fn), 4 * (1 + 2 * tot.disoccluded / v));
  }
  printf("]}\n");
  return 0;
}
