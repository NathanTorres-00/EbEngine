// Phase 3 data stays in the original metre coordinate system (+z into the
// valley).
#include <fstream>
#include <string>
static int level;
static string root;
static int opaqueEnd;
static vector<unsigned char> stoneMap, grassMap;
template <class T> vector<T> loadData(string name) {
  ifstream in(root + "/" + name, ios::binary | ios::ate);
  if (!in)
    throw runtime_error(name);
  vector<T> result(size_t(in.tellg()) / sizeof(T));
  in.seekg(0);
  in.read(reinterpret_cast<char *>(result.data()), result.size() * sizeof(T));
  return result;
}
static float disp(const vector<unsigned char> &image, float u, float v) {
  int i = int(floorf(u * 1024)) & 1023, j = int(floorf(v * 1024)) & 1023;
  return image[j * 1024 + i] / 255.f - .5f;
}
static float bed(float x, float z) {
  float base = height(x, z);
  if (level == 0)
    return base;
  float gain = .026f + .046f * min(1.f, fabs(base));
  if (level == 5 && base > .06f)
    base += .76f * min(1.f, (base - .06f) * 5) *
            expf(-2 * ((x - 2.15f) * (x - 2.15f) + (z + .15f) * (z + .15f)));
  return base + gain * disp(grassMap, x * .48f, z * .48f);
}
static V fracture(V q, V n, float scale) {
  V weights = n * n;
  weights /= simd_reduce_add(weights);
  float h = disp(stoneMap, q.x * .92f, q.z * .92f) * weights.y +
            disp(stoneMap, q.y * .92f, q.z * .92f) * weights.x +
            disp(stoneMap, q.x * .92f, q.y * .92f) * weights.z;
  float seam = abs(s(q.y * 13 + q.x * 3.8f + q.z * 2.8f + .32 * s(7 * q.x) +
                     .13f * s(11 * q.z)));
  return q + n * (scale * (.13f * h - .026f * expf(-seam * 11)));
}
struct Asset {
  struct Packed {
    float p[3], n[3], uv[2];
  };
  vector<Packed> vertices;
  vector<unsigned> indices;
  Asset(string name) {
    ifstream in(root + "/" + name + ".bin", ios::binary | ios::ate);
    auto bytes = in.tellg();
    in.seekg(0);
    unsigned n = 0;
    in.read((char *)&n, 4);
    if (!in || n > 100000)
      throw runtime_error(name);
    vertices.resize(n);
    in.read((char *)vertices.data(), n * 32);
    indices.resize((size_t(bytes) - 4 - n * 32) / 4);
    in.read((char *)indices.data(), indices.size() * 4);
  }
  void place(V p, V scale, float theta, float mat, float tint,
             int subdiv = 0) const {
    auto rotate = [&](V a) {
      return V{a.x * c(theta) + a.z * s(theta), a.y,
               a.z * c(theta) - a.x * s(theta)};
    };
    auto mid = [](Vertex a, Vertex b) {
      return Vertex{(a.pos + b.pos) * .5f, (a.normal + b.normal) * .5f};
    };
    auto put = [&](Vertex a) {
      V q = a.pos.xyz, n = simd_normalize(a.normal.xyz);
      if (subdiv)
        q = fracture(q, n, .78f);
      data3D.push_back({{q.x, q.y, q.z, mat}, {n.x, n.y, n.z, tint}});
    };
    auto patch = [&](auto &&self, Vertex a, Vertex b, Vertex d, int k) -> void {
      if (!k) {
        put(a);
        put(b);
        put(d);
        return;
      }
      Vertex x = mid(a, b), y = mid(b, d), z = mid(d, a);
      self(self, a, x, z, k - 1);
      self(self, x, b, y, k - 1);
      self(self, z, y, d, k - 1);
      self(self, x, y, z, k - 1);
    };
    auto node = [&](int i) {
      const Packed &v = vertices[indices[i]];
      V q = p + rotate(V{v.p[0], v.p[1], v.p[2]} * scale);
      V n = rotate(V{v.n[0], v.n[1], v.n[2]} / scale);
      return Vertex{{q.x, q.y, q.z, mat}, {n.x, n.y, n.z, tint}};
    };
    for (int i = 0; i < int(indices.size()); i += 3)
      patch(patch, node(i), node(i + 1), node(i + 2), subdiv);
  }
};
static void scannedBank() {
  Asset boulder("stone-body");
  boulder.place(V{-1.23f, .17f, .09f}, V{1.39f, .93f, 1.12f}, -.58f, 1, .87f,
                3);
  boulder.place(V{-.7f, .03f, -.7f}, V{.53f, .33f, .46f}, 1.08f, 1, .73f, 1);
  boulder.place(V{1.54f, -.02f, 2.7f}, V{1.08f, .68f, .95f}, 2.2f, 1, .8f, 1);
  for (int i = 0; i < 3; i++) {
    r();
    r();
  }
}
