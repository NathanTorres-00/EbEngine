// BVH refit vs rebuild for wind-animated foliage (CPU benchmark, deterministic).
//
// Question: if animated foliage (and later water sheets) were added to the
// ray-traced acceleration structure, is a per-frame refit good enough, or does
// the tree degrade so that a rebuild is needed?
//
// Geometry: the real Study C foliage (material ids 3..10.5, the ones River.metal
// attributes() sways with wind) from Core/Scene.cpp via the simd shim, or a
// synthetic blade field (--synthetic N) for fast tests. Animation: the exact
// wind displacement of River.metal attributes() (STAGE >= 7, WEATHER 0).
//
// Measures (Linux CPU, single thread): binned-SAH build time, wind update
// time, refit time, SAH cost, and traversal statistics (node visits, triangle
// tests, ns per ray) for indirect-like rays, refit vs fresh rebuild at the
// same animation time. Verifies both trees return identical closest hits.
//
// Usage: bvh_refit [--assets DIR | --synthetic N] [--rays N] [--times a,b,c]
#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <random>
#include <string>
#include <vector>

#ifdef WITH_SCENE
#include <simd/simd.h>
extern "C" const void *makeScene(int *count, int quality, const char *folder);
extern "C" void releaseScene();
#endif

struct P3 { float x, y, z; };
static P3 operator-(P3 a, P3 b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static P3 operator+(P3 a, P3 b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static P3 operator*(P3 a, float s) { return {a.x * s, a.y * s, a.z * s}; }
static float dot(P3 a, P3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static P3 cross(P3 a, P3 b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }

struct Box {
  P3 lo{1e30f, 1e30f, 1e30f}, hi{-1e30f, -1e30f, -1e30f};
  void grow(P3 p) {
    lo = {std::min(lo.x, p.x), std::min(lo.y, p.y), std::min(lo.z, p.z)};
    hi = {std::max(hi.x, p.x), std::max(hi.y, p.y), std::max(hi.z, p.z)};
  }
  void grow(const Box &b) { grow(b.lo); grow(b.hi); }
  float area() const {
    P3 d = hi - lo;
    return d.x < 0 ? 0 : 2 * (d.x * d.y + d.y * d.z + d.z * d.x);
  }
};
struct Node { Box box; int left, count; };  // count > 0: leaf with prims [left, left+count)

struct Mesh {
  std::vector<P3> rest, pos;   // 3 vertices per triangle
  std::vector<float> id;       // material id per triangle
  size_t tris() const { return rest.size() / 3; }
};

// River.metal attributes(), STAGE >= 7, WEATHER 0, fwd.w = time.
static void wind(const Mesh &m, Mesh &out, float t) {
  out.pos.resize(m.rest.size());
  for (size_t i = 0; i < m.rest.size(); i++) {
    P3 p = m.rest[i];
    float w = m.id[i / 3];
    float phase = p.x * .68f + p.z * .47f + t * 1.9f;
    float wv = std::sin(phase) + .38f * std::sin(2.8f * phase + p.y * 3.f);
    float rise = std::clamp((w - 6.f) * 1.12f, 0.f, 1.f);
    float flex = w == 5.f ? .026f : w == 7.f ? .019f : (w > 5.9f && w < 6.95f) ? .034f * rise * rise : .009f;
    p.x += flex * wv;
    p.z += .45f * flex * wv;
    out.pos[i] = p;
  }
}

struct BVH {
  std::vector<Node> nodes;
  std::vector<int> order;  // triangle indices
  const Mesh *mesh = nullptr;
  Box triBox(int t) const {
    Box b;
    for (int k = 0; k < 3; k++) b.grow(mesh->pos[size_t(t) * 3 + k]);
    return b;
  }
  void build(const Mesh &m) {
    mesh = &m;
    size_t n = m.tris();
    order.resize(n);
    for (size_t i = 0; i < n; i++) order[i] = int(i);
    std::vector<Box> boxes(n);
    std::vector<P3> cent(n);
    for (size_t i = 0; i < n; i++) {
      boxes[i] = triBox(int(i));
      cent[i] = (boxes[i].lo + boxes[i].hi) * .5f;
    }
    nodes.clear();
    nodes.reserve(2 * n / 2 + 1);
    nodes.push_back({});
    struct Item { int node, first, count; };
    std::vector<Item> stack{{0, 0, int(n)}};
    const int BINS = 12;
    while (!stack.empty()) {
      Item it = stack.back();
      stack.pop_back();
      Box b, cb;
      for (int i = it.first; i < it.first + it.count; i++) { b.grow(boxes[order[i]]); cb.grow(cent[order[i]]); }
      nodes[it.node].box = b;
      if (it.count <= 4) { nodes[it.node].left = it.first; nodes[it.node].count = it.count; continue; }
      int axis = 0;
      P3 ext = cb.hi - cb.lo;
      if (ext.y > ext.x && ext.y >= ext.z) axis = 1; else if (ext.z > ext.x && ext.z > ext.y) axis = 2;
      float lo = axis == 0 ? cb.lo.x : axis == 1 ? cb.lo.y : cb.lo.z;
      float span = axis == 0 ? ext.x : axis == 1 ? ext.y : ext.z;
      auto key = [&](int t) { const P3 &c = cent[t]; return axis == 0 ? c.x : axis == 1 ? c.y : c.z; };
      int split = -1;
      float bestCost = 1e30f;
      if (span > 1e-9f) {
        Box bin[BINS]; int cnt[BINS] = {0};
        for (int i = it.first; i < it.first + it.count; i++) {
          int k = std::min(BINS - 1, int(BINS * (key(order[i]) - lo) / span));
          bin[k].grow(boxes[order[i]]); cnt[k]++;
        }
        for (int s = 1; s < BINS; s++) {
          Box l, r; int nl = 0, nr = 0;
          for (int k = 0; k < s; k++) { if (cnt[k]) l.grow(bin[k]); nl += cnt[k]; }
          for (int k = s; k < BINS; k++) { if (cnt[k]) r.grow(bin[k]); nr += cnt[k]; }
          if (!nl || !nr) continue;
          float c = l.area() * nl + r.area() * nr;
          if (c < bestCost) { bestCost = c; split = s; }
        }
      }
      int mid;
      if (split < 0) {
        mid = it.first + it.count / 2;
        std::nth_element(order.begin() + it.first, order.begin() + mid, order.begin() + it.first + it.count,
                         [&](int a, int b2) { return key(a) < key(b2); });
      } else {
        float cut = lo + span * split / BINS;
        mid = int(std::partition(order.begin() + it.first, order.begin() + it.first + it.count,
                                 [&](int t) { return std::min(BINS - 1, int(BINS * (key(t) - lo) / span)) < split; }) - order.begin());
        (void)cut;
        if (mid == it.first || mid == it.first + it.count) mid = it.first + it.count / 2;
      }
      int l = int(nodes.size());
      nodes.push_back({}); nodes.push_back({});
      nodes[it.node].left = l; nodes[it.node].count = 0;
      stack.push_back({l + 1, mid, it.first + it.count - mid});
      stack.push_back({l, it.first, mid - it.first});
    }
  }
  // Children always have larger indices than their parent, so a reverse sweep refits bottom-up.
  void refit() {
    for (int i = int(nodes.size()) - 1; i >= 0; i--) {
      Node &nd = nodes[i];
      if (nd.count > 0) {
        Box b;
        for (int k = nd.left; k < nd.left + nd.count; k++) b.grow(triBox(order[k]));
        nd.box = b;
      } else {
        Box b = nodes[nd.left].box;
        b.grow(nodes[nd.left + 1].box);
        nd.box = b;
      }
    }
  }
  double sah() const {
    double root = nodes[0].box.area(), c = 0;
    for (const Node &n : nodes) c += n.box.area() / root * (n.count > 0 ? 1.0 * n.count : 1.2);
    return c;
  }
  struct Stats { long nodes = 0, tris = 0; };
  float intersect(P3 o, P3 d, float tmax, int &hitTri, Stats &st) const {
    P3 inv = {1 / d.x, 1 / d.y, 1 / d.z};
    int stack[128], sp = 0;
    stack[sp++] = 0;
    float best = tmax;
    hitTri = -1;
    while (sp) {
      const Node &n = nodes[stack[--sp]];
      st.nodes++;
      float tx0 = (n.box.lo.x - o.x) * inv.x, tx1 = (n.box.hi.x - o.x) * inv.x;
      float ty0 = (n.box.lo.y - o.y) * inv.y, ty1 = (n.box.hi.y - o.y) * inv.y;
      float tz0 = (n.box.lo.z - o.z) * inv.z, tz1 = (n.box.hi.z - o.z) * inv.z;
      float tn = std::max({std::min(tx0, tx1), std::min(ty0, ty1), std::min(tz0, tz1), 0.f});
      float tf = std::min({std::max(tx0, tx1), std::max(ty0, ty1), std::max(tz0, tz1), best});
      if (tn > tf) continue;
      if (n.count > 0) {
        for (int k = n.left; k < n.left + n.count; k++) {
          int t = order[k];
          st.tris++;
          const P3 &a = mesh->pos[size_t(t) * 3], &b = mesh->pos[size_t(t) * 3 + 1], &c = mesh->pos[size_t(t) * 3 + 2];
          P3 e1 = b - a, e2 = c - a, pv = cross(d, e2);
          float det = dot(e1, pv);
          if (std::fabs(det) < 1e-12f) continue;
          float id = 1 / det;
          P3 tv = o - a;
          float u = dot(tv, pv) * id;
          if (u < 0 || u > 1) continue;
          P3 qv = cross(tv, e1);
          float v = dot(d, qv) * id;
          if (v < 0 || u + v > 1) continue;
          float th = dot(e2, qv) * id;
          if (th > 1e-5f && th < best) { best = th; hitTri = t; }
        }
      } else if (sp < 126) {
        stack[sp++] = n.left + 1;
        stack[sp++] = n.left;
      }
    }
    return best;
  }
};

static double now() { return std::chrono::duration<double>(std::chrono::steady_clock::now().time_since_epoch()).count(); }

static void synthetic(Mesh &m, int blades) {
  std::mt19937 rng(7);
  std::uniform_real_distribution<float> U(0, 1);
  for (int i = 0; i < blades; i++) {
    float x = (U(rng) - .5f) * 20, z = (U(rng) - .5f) * 20, h = .1f + .5f * U(rng), w = .004f + .01f * U(rng);
    float a = 6.2832f * U(rng);
    P3 side = {std::cos(a) * w, 0, std::sin(a) * w}, base = {x, 0, z}, tip = {x + .05f * U(rng), h, z};
    float id = (i % 3 == 0) ? 5.f : (i % 3 == 1) ? 6.5f : 7.f;
    m.rest.insert(m.rest.end(), {base - side, base + side, tip});
    m.id.push_back(id);
  }
}

int main(int argc, char **argv) {
  std::string assets;
  int synth = 0, rays = 200000;
  std::vector<float> times = {0.5f, 4.f, 30.f};
  for (int i = 1; i < argc; i++) {
    if (!strcmp(argv[i], "--assets") && i + 1 < argc) assets = argv[++i];
    else if (!strcmp(argv[i], "--synthetic") && i + 1 < argc) synth = atoi(argv[++i]);
    else if (!strcmp(argv[i], "--rays") && i + 1 < argc) rays = atoi(argv[++i]);
    else if (!strcmp(argv[i], "--times") && i + 1 < argc) {
      times.clear();
      for (char *s = strtok(argv[++i], ","); s; s = strtok(nullptr, ",")) times.push_back(float(atof(s)));
    }
  }
  Mesh m;
  const char *source = "synthetic";
  if (synth > 0) synthetic(m, synth);
  else {
#ifdef WITH_SCENE
    int n = 0;
    struct Vtx { simd_float4 pos, normal; };
    const Vtx *v = static_cast<const Vtx *>(makeScene(&n, 12, assets.c_str()));
    for (int t = 0; t < n / 3; t++) {
      float id = v[3 * t].pos.w;
      if (!(id >= 3.f && id < 10.5f)) continue;
      for (int k = 0; k < 3; k++) m.rest.push_back({v[3 * t + k].pos.x, v[3 * t + k].pos.y, v[3 * t + k].pos.z});
      m.id.push_back(id);
    }
    releaseScene();
    source = "studyC-foliage";
#else
    fprintf(stderr, "built without WITH_SCENE; use --synthetic N\n");
    return 2;
#endif
  }
  Mesh anim = m;
  wind(m, anim, 0.f);
  BVH built;
  double t0 = now();
  built.build(anim);
  double buildS = now() - t0;
  printf("{\"source\":\"%s\",\"triangles\":%zu,\"nodes\":%zu,\"build_s\":%.4f,\"sah_t0\":%.3f,\"frames\":[", source, m.tris(), built.nodes.size(), buildS, built.sah());
  std::mt19937 rng(11);
  std::uniform_real_distribution<float> U(0, 1);
  // Indirect-like rays: start just above a random foliage triangle, cosine-ish hemisphere about +y.
  std::vector<std::pair<P3, P3>> rs(rays);
  for (auto &r : rs) {
    size_t t = size_t(U(rng) * (m.tris() - 1));
    P3 c = (m.rest[3 * t] + m.rest[3 * t + 1] + m.rest[3 * t + 2]) * (1.f / 3);
    float phi = 6.2832f * U(rng), cz = std::sqrt(U(rng)), sz = std::sqrt(1 - cz * cz);
    P3 d = {std::cos(phi) * sz, cz, std::sin(phi) * sz};
    r = {c + P3{0, .01f, 0}, d};
  }
  bool first = true;
  long mismatches = 0;
  for (float t : times) {
    Mesh moved = m;
    double a = now();
    wind(m, moved, t);
    double windS = now() - a;
    BVH refit = built;
    refit.mesh = &moved;
    a = now();
    refit.refit();
    double refitS = now() - a;
    BVH fresh;
    a = now();
    fresh.build(moved);
    double rebuildS = now() - a;
    BVH::Stats sr, sf;
    double tr = 0, tf = 0;
    long frameMismatch = 0;
    a = now();
    std::vector<float> hr(rays), hf(rays);
    for (int i = 0; i < rays; i++) { int h; hr[i] = refit.intersect(rs[i].first, rs[i].second, 4.f, h, sr); }
    tr = now() - a;
    a = now();
    for (int i = 0; i < rays; i++) { int h; hf[i] = fresh.intersect(rs[i].first, rs[i].second, 4.f, h, sf); }
    tf = now() - a;
    for (int i = 0; i < rays; i++) if (std::fabs(hr[i] - hf[i]) > 1e-4f * std::max(1.f, hf[i])) frameMismatch++;
    mismatches += frameMismatch;
    printf("%s{\"time_s\":%.2f,\"wind_update_s\":%.4f,\"refit_s\":%.4f,\"rebuild_s\":%.4f,\"sah_refit\":%.3f,\"sah_rebuild\":%.3f,"
           "\"refit_nodes_per_ray\":%.2f,\"rebuild_nodes_per_ray\":%.2f,\"refit_tris_per_ray\":%.2f,\"rebuild_tris_per_ray\":%.2f,"
           "\"refit_ns_per_ray\":%.1f,\"rebuild_ns_per_ray\":%.1f,\"hit_mismatches\":%ld}",
           first ? "" : ",", t, windS, refitS, rebuildS, refit.sah(), fresh.sah(), double(sr.nodes) / rays, double(sf.nodes) / rays,
           double(sr.tris) / rays, double(sf.tris) / rays, 1e9 * tr / rays, 1e9 * tf / rays, frameMismatch);
    first = false;
  }
  printf("],\"rays\":%d,\"total_mismatches\":%ld}\n", rays, mismatches);
  return mismatches == 0 ? 0 : 1;
}
