// Plant coordinates are in metres. Different species use independent random
// streams.
static void tuft(V p, V up, float radius, int n, float tint) {
  for (int j = 0; j < n; j++) {
    float a = j * 2.39996f + r() * .34f;
    V dir = radial(a), side = {-dir.z, 0, dir.x};
    V b = p + dir * radius * r() * .66f;
    V w = side * (radius * .13f);
    tri(b - w, b + w, b + (up + dir * .52f) * radius * (.34f + .97f * r()), 6,
        tint * (.6f + .46f * r()));
  }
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
      tri(start + V{0, w * .36f, 0}, start - V{0, w * .36f, 0}, end, 2, .48f);
      int segments = detail ? 10 : 5;
      for (int k = 0; k < segments; k++) {
        float t = float(k) / segments;
        V center = tip(t);
        float span = (1.05f - t) * l * (.14f + .12f * r());
        for (float sign : {-1.f, 1.f}) {
          V q = center + side * (span * sign) + dir * l * .28f -
                V{0, span * (.1f + .7f * r()), 0};
          V ridge = center + dir * l * .11f + V{0, .068f * l, 0};
          tri(center, ridge, q, 5, shade);
          tri(q, ridge, tip(t + .22f), 5, shade * .73f);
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
  for (int i = 0; i < int(leaves.size()); i += 3) {
    float x = leaves[i], y = leaves[i + 1], z = leaves[i + 2];
    V b = p + sc * V{x * c(a) + z * s(a), y, z * c(a) - x * s(a)};
    for (int k = 0; k < 3; k++) {
      V d = radial(r() * 6.283f), side = {d.z, 0, -d.x};
      float l = (.089f + .108f * r()) * sc.y;
      V tip = b + d * l + V{0, l * (r() - .52f), 0};
      V mid = (b + tip) * .5f + V{0, l * .22f, 0};
      V w = side * l * .29f;
      quad(b, mid + w, tip, mid - w, 7, .45f + r() * .83f);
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
