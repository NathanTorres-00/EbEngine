// The exporter samples the original Three.js geometry and film curves.
static void legacy() {
  auto bytes = loadData<float>("legacy.bin");
  constexpr int skip = 384 * 6, n = 561 * 373;
  if (bytes.size() != skip + 3 * n + 560 * 372 * 6)
    throw runtime_error("Legacy bundle size");
  auto point = [&](int k) {
    const float *v = &bytes[skip + 3 * k];
    return V{v[0], v[1], -v[2]};
  };
  for (int i = skip + 3 * n; i < int(bytes.size()); i += 3) {
    unsigned v[3];
    memcpy(v, &bytes[i], 12);
    tri(point(v[0]), point(v[1]), point(v[2]), .25f, 1);
  }

  // Restrict scatter to the real grid. Keep paths clear around all four shots.
  for (int j = 0; j < 18000; j++) {
    V p = point(int(r() * 560) + 561 * int(r() * 210));
    if (p.y < -.14f || p.y > .19f)
      continue;
    float w = .04f + .27f * r() * r();
    stone(p, w, w * .7f, 6);
  }
  opaqueEnd = int(data3D.size());
  int trees = 0;
  for (int j = 0; j < 6000 && trees < 620; j++) {
    V p = point(int(r() * 560) + 561 * int(95 + r() * 190));
    if (p.y < .45f || p.y > 24 || fabs(p.x) > 91 ||
        (fabs(p.x) < 16 && p.z < 54))
      continue;
    float h = 3 + r() * 8;
    conifer(p - V{0, .21f, 0}, h, .011f * h, V{0, h, 0}, .55f + r() * .74f, 0);
    trees++;
  }
  Asset wood("ash-body"), twigs("ash-branch");
  auto leaves = loadData<float>("ash-leaves.bin");
  for (V loc : {V{-8, 1, 31}, V{-2, 1.27f, 44}, V{12, 1.4f, 38}, V{8, 1, 15}}) {
    V best = point(0);
    float dist = 10000;
    for (int i = 0; i < n; i++) {
      V p = point(i);
      float d = hypotf(p.x - loc.x, p.z - loc.z);
      if (d < dist && p.y > .35f) {
        dist = d;
        best = p;
      }
    }
    ash(wood, twigs, leaves, best - V{0, .08f, 0}, V{loc.y, loc.y, loc.y}, .7f);
  }
  for (int j = 0; j < 119000; j++) {
    int i = 561 * int(r() * 200) + int(150 + r() * 250);
    V p = point(i);
    p += (point(i + 1) - p) * r() + (point(i + 561) - p) * r();
    if (p.y < .06f || fabs(p.x) > 19)
      continue;
    bool close = false;
    for (int k = 0; k < 384; k += 12)
      if (hypotf(bytes[k * 6] - p.x, bytes[k * 6 + 2] - p.z) < .72f)
        close = true;
    if (close)
      continue;
    float h = .05f + .18f * r();
    for (int k = 0; k < 6; k++) {
      V d = radial(r() * 6.283f),
        side = V{d.z, 0, -d.x} * (.002f + .004f * r());
      V b = p + d * .064f * r() - V{0, .018f, 0},
        tip = b + (V{0, .66f + .43f * r(), 0} + d * .42f) * h;
      V mid = (b + tip) * .5f + V{0, .024f, 0};
      float t = .47f + .64f * r();
      quad(b - side, b + side, mid + side * .6f, mid - side * .6f, 6, t);
      tri(mid - side * .6f, mid + side * .6f, tip, 6, t * 1.17f);
    }
  }
}
