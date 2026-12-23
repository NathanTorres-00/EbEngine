// Plant coordinates are in metres. Different species use independent random
// streams.
static float cell(int x, int z);
// Material 6 carries height along the blade in its fraction, 6 at the root to 6.9 at the tip.
static void blade(V b, V side, V dir, V up, float l, float w, float lean, float tint, bool fine) {
  auto at = [&](float u) { return b + up * (l * u * (1 - .16f * lean * u)) + dir * (l * lean * u * u); };
  auto put = [&](V q, V n, float u) {
    data3D.push_back({{q.x, q.y, q.z, 6.f + .9f * u}, {n.x, n.y, n.z, tint}});
  };
  V n = simd_normalize(simd_cross(side, up + dir * lean));
  V left = simd_normalize(n - side * .45f), right = simd_normalize(n + side * .45f);
  V tip = at(1);
  if (!fine) {
    put(b - side * w, left, 0); put(b + side * w, right, 0); put(tip, n, 1);
    return;
  }
  V mid = at(.52f);
  float m = w * .74f;
  put(b - side * w, left, 0); put(b + side * w, right, 0); put(mid + side * m, right, .52f);
  put(b - side * w, left, 0); put(mid + side * m, right, .52f); put(mid - side * m, left, .52f);
  put(mid - side * m, left, .52f); put(mid + side * m, right, .52f); put(tip, n, 1);
}
// Distance to the nearest film camera that sees the sward at close range.
static float nearLens(V p) {
  float d = 1e9f;
  for (V c : {V{-12, 0, 6}, V{-12, 0, 10}, V{-6.1f, 0, -.7f}, V{0, 0, .3f}, V{2, 0, 2}, V{4, 0, 4}, V{7, 0, 8}})
    d = min(d, hypotf(p.x - c.x, p.z - c.z));
  return d;
}
static void tuft(V p, V up, float radius, int n, float tint) {
  // The scatter stream advances exactly as before, so every later plant stays in place.
  mt19937 keep = rng;
  float close = nearLens(p);
  int count = close < 5 ? n * 2 : close < 9 ? n + 3 : n;
  for (int j = 0; j < count; j++) {
    float a = j * 2.39996f + r() * .9f;
    V dir = radial(a), side = {-dir.z, 0, dir.x};
    V b = p + dir * radius * r() * .72f;
    float l = radius * (.42f + 1.05f * r());
    float w = radius * (close < 5 ? .026f + .022f * r() : .050f + .040f * r());
    blade(b, side, dir, up, l, min(w, .0085f), .18f + .75f * r() * r(), tint * (.6f + .46f * r()), close < 5);
  }
  rng = keep;
  rng.discard(4 * n);
}
static void colonize(int start, int end) {
  rng.seed(2112);
  for (int i = start; i < end; i += 3) {
    V p = data3D[i].pos.xyz, n = data3D[i].normal.xyz;
    if (p.y < .09f || n.y < .03f || p.z > .64f)
      continue;
    float m = disp(grassMap, p.x * .96f + p.z * .25f, p.y * .77f) + .34f * n.y +
              .08f * s(17 * p.x + 9 * p.z);
    if (m < .26f || r() > .26f)
      continue;
    tuft(p, n, .012f + .025f * r(), 7, .34f + r() * .8f);
  }
}
static void fern(V base, float radius, float f) {
  for (int i = 0; i < 9; i++) {
    float a = f + i * 2.39996f;
    V dir = radial(a), side = {-dir.z, 0, dir.x};
    float l = radius * (.53f + r() * .61f), e = .48f + r() * .5f;
    auto pt = [&](float t) {
      return base + dir * (t * l) + V{0, l * (t * e + .26f * s(t * 3.14f)), 0};
    };
    float tint = .51f + .46f * r();
    for (int j = 0; j < 19; j++) {
      float u = float(j) / 19, w = .0032f * l;
      V b = pt(u);
      quad(b - w * side, b + w * side, pt(u + .053f) + w * side,
           pt(u + .053f) - w * side, 3, tint);
      if (j < 3)
        continue;
      for (float sign : {-1.f, 1.f}) {
        V q = pt(u + (sign + 1) * .012f);
        float L = (.07f + .14f * s(u * 4.f)) * (.85f + .25f * r()) * l;
        L = max(L, .02f * l);
        V tip = q + (sign * side + .48f * dir + V{0, r() * .5f - .1f, 0}) * L;
        V mid = (tip + q) * .5f + V{0, L * .09f, 0};
        V edge = dir * min(.022f * l, L * .22f);
        quad(q, mid + edge, tip, mid - edge, 7, tint * (.74f + u * .4f));
      }
    }
  }
}
static void conifer(V base, float h, float w, V rise, float tint, int detail) {
  stick(base, base + rise, w, .012f, detail ? 12 : 6);
  float lift = .11f + r() * .23f;
  float broad = .14f + .15f * r();
  int tiers = detail ? 17 : 12;
  for (int j = 0; j < tiers; j++) {
    float u = lift + (.99f - lift) * float(j) / tiers;
    float reach = h * broad * powf(1 - u, .72f) * (.77f + r() * .36f);
    int spoke = detail ? 10 : 7;
    for (int i = 0; i < spoke; i++) {
      float a = i * 6.28318f / spoke + 2.4f * j + .28f * r();
      V dir = radial(a), side = {dir.z, 0, -dir.x};
      float l = reach * (.76f + .39f * r()), shade = tint * (.46f + .78f * r());
      V start = base + rise * (u + .03f * r());
      auto tip = [&](float k) {
        return start + dir * (k * l) +
               V{0, l * k * (.36f * k - .58f + .27f * u), 0};
      };
      V end = tip(1);
      tri(start + V{0, w * .24f, 0}, start - V{0, w * .24f, 0}, end, 2, .10f);
      int segments = detail ? 10 : 5;
      for (int k = 0; k < segments; k++) {
        float t = float(k) / segments;
        V center = tip(t);
        float span = (1.05f - t) * l * (.14f + .12f * r());
        for (float sign : {-1.f, 1.f}) {
          V q = center + side * (span * sign) + dir * l * .28f -
                V{0, span * (.1f + .7f * r()), 0};
          V ridge = center + dir * l * .11f + V{0, .068f * l, 0};
          if (detail || h < 1) {
            tri(center, ridge, q, 5, shade);
            tri(q, ridge, tip(t + .22f), 5, shade * .73f);
          } else {
            // A drooping branchlet built from tapered needle sprays, open to the light.
            V twig = q - center, out = simd_normalize(twig + dir * l * .10f);
            for (int b = 0; b < 6; b++) {
              float f = b / 6.f, g = cell(b * 31 + k * 7 + int(sign), int(data3D.size() % 9973));
              V root = center + twig * f + V{0, (.05f - .05f * f) * l, 0};
              V aim = simd_normalize(out * (.55f + .7f * f) + dir * (.95f - .5f * f + .3f * g) -
                                     V{0, .06f + .42f * g, 0});
              float size = (.80f - .30f * f) * span + .075f * l;
              V across = simd_normalize(simd_cross(aim, V{0, 1, 0}) + V{0, g - .5f, 0}) *
                         (.026f * l + .085f * span);
              tri(root - across * .55f, root + aim * size * .38f + across, root + aim * size, 5,
                  shade * (.68f + .5f * g));
            }
          }
          if (detail)
            for (int b = 0; b < 2; b++) {
              V p = ridge + (q - ridge) * (.35f + .55f * r());
              V grow = p + dir * l * .11f + side * l * (r() - .5f) * .21f +
                       V{0, l * (.14f - r() * .27f), 0};
              tri(p - side * .036f * l, p + side * .036f * l, grow, 5,
                  shade * 1.25f);
            }
        }
      }
    }
  }
}
static void ash(Asset &wood, Asset &twigs, const vector<float> &leaves, V p,
                V sc, float a) {
  wood.place(p, sc, a, 2, .88f);
  twigs.place(p, sc, a, 2, .67f);
  bool close = nearLens(p) < 14;
  for (int i = 0; i < int(leaves.size()); i += 3) {
    float x = leaves[i], y = leaves[i + 1], z = leaves[i + 2];
    V b = p + sc * V{x * c(a) + z * s(a), y, z * c(a) - x * s(a)};
    for (int k = 0; k < 5; k++) {
      V d = radial(r() * 6.283f), side = {d.z, 0, -d.x};
      float l = (.066f + .078f * r()) * sc.y;
      b += V{r() - .5f, r() - .5f, r() - .5f} * (.085f * sc.y);
      V tip = b + d * l + V{0, l * (r() - .52f), 0};
      V mid = (b + tip) * .5f + V{0, l * .22f, 0};
      V w = side * l * .25f + V{0, l * .07f, 0};
      V other = side * l * -.25f + V{0, l * .07f, 0};
      float shade = .45f + r() * .83f;
      if (!close) {
        tri(b, mid + w, tip, 7, shade);
        tri(b, tip, mid + other, 7, shade * .94f);
        continue;
      }
      // Pairs of narrower ovate leaflets, folded along the midrib, fill the same crown.
      for (int pair = 0; pair < 2; pair++) {
        float g = cell(i + k * 13 + pair * 7, k * 57 + pair), h = cell(k * 91 + pair, i * 3 + 11);
        float turn = pair ? 1.2f + 1.5f * g : -.25f * g, L = l * (pair ? .70f : .92f);
        V aim = d * c(turn) + side * s(turn), across = {aim.z, 0, -aim.x};
        V root = b + (pair ? d * (l * .2f * h) - V{0, l * .22f, 0} : V{0, 0, 0});
        V end = root + aim * L + V{0, tip.y - b.y - .12f * L, 0};
        float light = shade * (.86f + .28f * h);
        for (float e : {-1.f, 1.f}) {
          V low = root + (end - root) * .30f + across * (e * L * .185f) + V{0, L * .10f, 0};
          V high = root + (end - root) * .66f + across * (e * L * .150f) + V{0, L * .09f, 0};
          float half = light * (e > 0 ? 1.f : .93f);
          tri(root, low, high, 7, half);
          tri(root, high, end, 7, half);
        }
      }
    }
  }
}
static void grove() {
  rng.seed(93471);
  for (int i = 0; i < 605; i++) {
    float x = r() * 37 - 18.5f, z = r() * 41 - 2;
    if (z < 19 && fabs(x - bend(z)) < 3.5f)
      continue;
    if (z < 6 && fabs(x) < 4.8f)
      continue;
    if (z < 17 && fabs(x - .85f * z) < 2.8f)
      continue;
    float h = 3.2f + 11.f * r(), w = h * (.006f + .008f * r());
    conifer(V{x, bed(x, z) - .18f, z}, h, w, V{r() - .5f, h, r() - .5f},
            .42f + r() * .84f, z < 11 && fabs(x) < 11);
  }
  rng.seed(419);
  Asset wood("ash-body"), twigs("ash-branch");
  auto leaves = loadData<float>("ash-leaves.bin");
  for (V q : {V{-3.2f, 1.14f, 3.1f}, V{3.35f, .94f, 6.5f},
              V{-5.8f, 1.42f, 11.7f}, V{3.9f, 1.65f, 14.5f}}) {
    float a = q.x < 0 ? 1.1f : -1.3f;
    V p = {q.x, bed(q.x, q.z) - .09f, q.z}, sc = {q.y, q.y, q.y};
    ash(wood, twigs, leaves, p, sc, a);
  }
  rng.seed(38430);
  for (int i = 0; i < 210; i++) {
    float z = 12 * r() - 3,
          x = bend(z) + (r() > .5f ? 1 : -1) * (1.86f + 2.3f * r());
    float y = bed(x, z);
    if (y < .015f || (x < 0 && abs(z) < 1.2f))
      continue;
    fern(V{x, y - .028f, z}, .24f + .43f * r(), r() * 6);
  }
  fern(V{-2.08f, .08f, -1.07f}, .65f, .47f);
  fern(V{1.57f, .07f, -1.78f}, .63f, 1.4f);
}
