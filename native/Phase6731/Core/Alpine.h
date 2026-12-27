// One continuous grid. Spacing increases beyond the camera corridor.
static float ease(float a, float b, float x) {
  float t = clamp((x - a) / (b - a), 0.f, 1.f);
  return t * t * (3 - 2 * t);
}
static float cell(int x, int z) {
  unsigned h = unsigned(x) * 1597334677u + unsigned(z) * 3812015801u;
  h = (h ^ (h >> 16)) * 2246822519u;
  h ^= h >> 13;
  return float(h >> 8) / 16777216.f;
}
static float field(float x, float z) {
  int a = floorf(x), b = floorf(z);
  float u = ease(0, 1, x - a), v = ease(0, 1, z - b);
  return (1 - v) * ((1 - u) * cell(a, b) + u * cell(a + 1, b)) +
         v * ((1 - u) * cell(a, b + 1) + u * cell(a + 1, b + 1));
}
static float stream(float z) {
  return 6 * s(z * .102f) + 2.5f * s(z * .19f) + .06f * z;
}
static float bankWidth(float z) { return 4.3f + 1.15f * c(z * .23f); }
static float land(float x, float z) {
  float d = fabs(x - stream(z)) - bankWidth(z);
  float rolling =
      field(x * .055f, z * .055f) * 3.8f + field(x * .16f, z * .16f);
  float h = min(d * .32f, 1.3f) + ease(0, 16, d) * rolling +
            .28f * (field(x, z) - .5f) +
            .08f * disp(grassMap, x * .43f, z * .43f);
  float far = ease(24, 110, d) + ease(95, 193, z);
  if (far > 0) {
    float a = x * .019f + field(.035f * x, .02f * z) * .65f, b = z * .019f;
    float sum = 0, w = 1;
    for (int i = 0; i < 8; i++) {
      float ridge = 1 - fabs(field(a, b) * 2 - 1);
      sum += w * ridge * ridge;
      float q = a;
      a = 1.66f * a - 1.23f * b + 13;
      b = 1.23f * q + 1.66f * b + 3;
      w *= .51f;
    }
    // Incised drainage channels follow a warped downslope coordinate.
    float warp=field(.027f*x,.017f*z)*12.f+field(.073f*x,.04f*z)*2.f;
    float gully=fabsf(field((x+warp)*.105f,z*.041f)*2.f-1.f);
    float mass = 11 + (.28f + field(x * .009f, z * .009f)) * sum * 26;
    mass*=1.f-.18f*expf(-gully*5.f);
    h += mass * min(1.f, far) * (.52f + .48f * ease(60, 210, hypotf(x, z)));
  }
  return h;
}
static V floorAt(float x, float z) { return {x, land(x, z), z}; }
extern "C" float groundY(float x, float z) { return land(x, z); }
static void spire(V p, float h, float tint) {
  // Mid-distance crowns get more, narrower whorls. The scatter stream is unaffected.
  mt19937 keep = rng;
  keep.discard(2 + 74 * 4);
  bool mid = p.z < 85 && fabsf(p.x) < 55;
  int whorls = mid ? 150 : 74;
  float slim = mid ? .60f : 1.f;
  stick(p, p + V{0, h * .88f, 0}, .012f * h, .002f * h, 3);
  float width = .135f + .15f * r();
  float start = .08f + .2f * r();
  for (int j = 0; j < whorls; j++) {
    float u = start + (1 - start) * j / float(whorls);
    float w = h * width * powf(1 - u, .74f) * (.5f + .6f * r());
    V base = p + V{0, h * u, 0}, d = radial(2.4f * j + r() * .5f),
      side = {d.z, 0, -d.x};
    V tip = base + d * w + V{0, w * (r() * .48f - .29f), 0};
    V spine = base + V{0, (.042f+.024f*s(j*4.27f))*h, 0};
    float shade = tint * (.32f + .74f * u) * (.67f + .83f * r());
    float spread=(.24f+.13f*c(8.1f*j))*slim;
    for(float sign:{-1.f,1.f}){
      V fan=side*(sign*w*spread);
      V droop=V{0,-w*.095f,0};
      tri(spine,base+fan,tip+droop,5,shade*(.85f+sign*.13f));
      if(j%4==0){
        V fork=base+(tip-base)*.64f+fan*1.35f+droop;
        tri(base,tip,fork,5,shade*.69f);
      }
    }
  }
  rng = keep;
}
static void drop(V p, float size) {
  auto point = [&](int i, int j) {
    float b = j * .314159f - 1.570796f;
    return p + (radial(i * .314159f) * c(b) + V{0, s(b), 0}) * size;
  };
  for (int i = 0; i < 20; i++)
    for (int j = 0; j < 10; j++)
      quad(point(i, j), point(i + 1, j), point(i + 1, j + 1), point(i, j + 1),
           10, 1);
}
static void bloom(V p, float h, bool hero) {
  V top = p + V{h * .075f, h, 0};
  stick(p, top, .008f * h, .002f * h, 5);
  int count = hero ? 76 : 27;
  bool botanical=hero && getenv("EB_BOTANY");
  for (int i = 0; i < count; i++) {
    float u = float(i) / count, a = i * 2.4f;
    V d = radial(a), side = {d.z, 0, -d.x};
    V q = p + (top - p) * (.52f + .48f * u);
    float w=h*(.056f-.032f*u)*(.96f+.13f*s(i*17.21f));
    V edge = q + d * w, up = {0, w, 0};
    float tint = .62f + .61f * u + .18f * r();
    if (!hero) {
      tri(q, edge + side * .52f * w, edge + up * .54f, 8, tint);
      tri(q, edge + up * .54f, edge - side * .52f * w, 8, tint);
      continue;
    }
    V mid = edge + up * .16f - d * w * .22f;
    for (int part = -1; part <= 1; part++) {
      V center =
          mid + side * w * (part * .25f) + (part ? d * w * .08f : up * .36f);
      // Fold the standard and curl both wings around the keel.
      auto petal = [&](float angle,float radius){
        float x=s(angle)*radius,y=c(angle)*radius;
        float notch=.19f*expf(-x*x*24.f)*max(0.f,y);
        float fold=.28f*x*x-.24f*y+.12f*s(5.f*x+a)*radius;
        float spread=(part?.235f:.52f)*x*(1.f+.22f*y);
        V at=center+side*w*spread+up*((part?.38f:.53f)*(y-notch))+d*w*fold;
        float stain=expf(-14.f*x*x-12.f*(y+.25f)*(y+.25f));
        if(botanical && !part){
          stain=expf(-6.f*x*x-8.f*(y+.21f)*(y+.21f));
          at+=d*w*(.11f*cosf(4*x)*y-.10f*stain);
        }
        float value=tint*(part?.74f:1.08f)*(.83f+.22f*radius+.08f*s(15*angle));
        V n=simd_normalize(d-side*(1.3f*x+.16f*c(5*x+a))+V{0,.42f,0});
        data3D.push_back({F{at.x,at.y,at.z,8.f+(part?0.f:.4f*stain)},F{n.x,n.y,n.z,value}});
      };
      if(botanical){
        for(int j=0;j<24;j++){
          float a0=j*.26179939f,a1=a0+.26179939f;
          petal(a0,0);petal(a0,.25f);petal(a1,.25f);
          for(float radius:{.25f,.50f,.75f}){
            petal(a0,radius);petal(a0,radius+.25f);petal(a1,radius+.25f);
            petal(a0,radius);petal(a1,radius+.25f);petal(a1,radius);
          }
        }
        continue;
      }
      for(int j=0;j<16;j++){
        float a0=j*.39269908f,a1=a0+.39269908f;
        petal(a0,0);petal(a0,.55f);petal(a1,.55f);
        petal(a0,.55f);petal(a0,1);petal(a1,1);
        petal(a0,.55f);petal(a1,1);petal(a1,.55f);
      }
    }
    if(botanical){
      // Joined lower wings fold into a keel beneath the standard.
      for(float sign:{-1.f,1.f})for(int j=0;j<10;j++){
        auto emit=[&](float u,float v){
          float bow=.19f*s(3.14159f*u);
          V at=mid+d*w*(.44f*u-.16f)+side*(w*sign*v*bow)
               +up*(.34f*u*u-.26f+v*.16f);
          V n=simd_normalize(d*.35f+side*sign+V{0,.35f-v,0});
          data3D.push_back({F{at.x,at.y,at.z,8.f},F{n.x,n.y,n.z,tint*(.55f+.29f*u)}});
        };
        float u=j*.1f;
        emit(u,0);emit(u,1);emit(u+.1f,1);
        emit(u,0);emit(u+.1f,1);emit(u+.1f,0);
      }
    }
    if (i % 5 == 0)
      drop(mid+d*w*.31f+up*.28f,.0017f+.0019f*(.5f+.5f*c(i*3.1f)));
  }
  if (hero)
    for (int i = 0; i < 11; i++) {
      V base = p + (top - p) * (.14f + .025f * i);
      V dir = radial(i * 2.4f), q = base + (dir + V{0, .6f, 0}) * h * .21f;
      stick(base, q, .002f, .001f, 4);
      for (int j = -3; j <= 3; j++)
        frond(q,
              q + (radial(i * 2.4f + j * .46f) + V{0, .25f + r() * .45f, 0}) *
                      h * .16f,
              .014f, .8f, 4);
    }
}
static void alpine() {
  data3D.reserve(14400000);
  vector<float> xs, zs;
  for (float x = -340; x < 340; x += abs(x) < 22   ? .125f
                                     : abs(x) < 75 ? .65f
                                                   : 1.25f)
    xs.push_back(x);
  for (float z = -42; z < 390; z += z < 52 ? .135f : z < 125 ? .57f : 1.2f)
    zs.push_back(z);
  vector<V> last, prevN;
  for (float z : zs) {
    vector<V> row;
    for (float x : xs)
      row.push_back(floorAt(x, z));
    vector<V> normals;
    normals.reserve(row.size());
    for (V q:row){
      float e=.75f;
      V slope={land(q.x-e,q.z)-land(q.x+e,q.z),2*e,land(q.x,q.z-e)-land(q.x,q.z+e)};
      normals.push_back(simd_normalize(slope));
    }
    if (!last.empty()) for(int i=1;i<int(xs.size());i++){
      quad(last[i-1],row[i-1],row[i],last[i],.25f,1);
      if(z>58 || abs(xs[i])>30){
        size_t k=data3D.size()-6;
        for(V n:{prevN[i-1],normals[i-1],normals[i],prevN[i-1],normals[i],prevN[i]})
          data3D[k++].normal=F{n.x,n.y,n.z,1};
      }
    }
    swap(prevN,normals);
    swap(last, row);
  }
  for (int i = 0; i < 4200; i++) {
    float z = r() * 101 - 10,
          x = stream(z) +
              (i % 2 ? 1 : -1) * (bankWidth(z) + (r() - .5f) * 2.4f);
    float w = .037f + .16f * r() * r() + (i % 21 == 0 ? .54f * r() : 0);
    stone(floorAt(x, z), w, w * (.44f + .56f * r()),
          (abs(x + 6) < 1.4f && abs(z) < 2) ? 18 : (i % 21 ? (w > .09f ? 10 : 6) : (w > .28f ? 26 : 14)));
  }
  if (level >= 8) {
    for (V b : {V{2.9f, .64f, 4.2f}, V{4.7f, .55f, 6}, V{6.4f, .92f, 8.7f},
                V{8.1f, .44f, 7.6f}})
      stone(V{b.x, -.20f, b.z}, b.y, .67f, 86);
  }
  if (level >= 9) {
    for (int j = 0; j < 4; j++)
      for (int i = 0; i < 11; i++) {
        float x = .7f + 1.27f * i;
        float edge = abs(x - 7);
        float y = j * .95f - .24f + (edge > 2 ? .84f * r() : .0f);
        stone(V{x, y, 15.73f + 1.13f * r()}, 1.38f + .57f * r(), 1.07f, 30);
      }
    for (int i = 0; i < 53; i++) {
      float x = 1 + 11 * r();
      if (abs(x - 7) < 2)
        continue;
      stone(V{x, .21f, 12.8f + 1.8f * r()}, .48f + .93f * r(),
            .46f + 1.1f * r(), 32);
    }
  }
#ifdef EB_CREST
  if(getenv("EB_SCAN")){
    Asset rock("stone-body");
    if(getenv("EB_SETTLE"))
      rock.place(V{3.89f,.018f,5.36f}, V{.53f,.45f,.50f},-.71f,1.27f,.87f,1);
    else rock.place(V{3.98f,.16f,5.25f}, V{.82f,.80f,.78f},-.48f,1.27f,.91f,1);
  }
#endif
  opaqueEnd = int(data3D.size());
  if (level < 5)
    return;
  rng.seed(29312);
  for (int i = 0; i < 15700; i++) {
    float x = r() * 180 - 90, z = r() * 166 - 17;
    V p = floorAt(x, z);
    if (p.y < .68f || p.y > 27 || field(x * .077f, z * .077f) < .31f ||
        (fabs(x + 12) < 3 && z < 29) || (fabs(x) < 14 && z < 15))
      continue;
    float h = (3 + 8 * r()) * (.55f + .7f * field(x * .11f, z * .11f));
    float tint = .44f + .91f * r();
    if (z < 45 && z > -10 && fabs(x) < 19) {
      conifer(p - V{0, .16f, 0}, h, h * .012f, V{.3f * r(), h, .35f * r()},
              tint, 0);
    } else
      spire(p - V{0, .1f, 0}, h, tint);
  }
  Asset wood("ash-body"), twigs("ash-branch");
  auto leaves = loadData<float>("ash-leaves.bin");
  for (V spot :
       {V{-9, 1, 14}, V{-15, 1.2f, 19}, V{-7, 1.4f, 25}, V{14, 1.35f, 16},
        V{11, 1, 4}, V{-10, 1.1f, 3}, V{14, 1.2f, 38}}) {
    ash(wood, twigs, leaves, floorAt(spot.x, spot.z) - V{0, .08f, 0},
        V{spot.y, spot.y, spot.y}, spot.z);
  }
  rng.seed(4295);
  for (int i = 0; i < 70000; i++) {
    float x = r() * 36 - 18, z = r() * 43 - 9;
    V p = floorAt(x, z);
    if ((fabs(x + 6) < .4f && abs(z) < .8f) || p.y < .017f)
      continue;
    float h = .11f + .31f * r();
    tuft(p - V{0, .028f, 0}, V{0, 1, 0}, h, 8, .5f + r() * .66f);
    if (i % 72 == 0)
      bloom(p, .24f + .48f * r(), false);
    if (i % 383 == 0)
      fern(p, .26f + .39f * r(), r() * 6);
  }
  if (level < 7)
    return;
  // Understory debris and exposed roots along the woodland corridor.
  rng.seed(626);
  for (int i = 0; i < 500; i++) {
    float x = -16 + r() * 9, z = r() * 22;
    V p = floorAt(x, z), dir = radial(r() * 6.28f);
    float l = .16f + .94f * r();
    V end = floorAt(x + l * dir.x, z + l * dir.z);
    V mid = (p + end) * .5f + V{0, .075f, 0};
    stick(p, mid, .022f, .014f, 5);
    stick(mid, end, .014f, .006f, 5);
  }
  for (int i = 0; i < 1600; i++) {
    V p = floorAt(-15 + 8 * r(), r() * 20) + V{0, .035f, 0},
      d = radial(r() * 6.28f);
    V side = V{d.z, 0, -d.x} * .034f;
    quad(p, p + d * .055f + side, p + d * .135f + V{0, .018f, 0},
         p + d * .055f - side, 11, .5f + r());
  }

  if(getenv("EB_BOTANY")){
    rng.seed(747);
    for(int i=0;i<24;i++){
      float x=-9.72f+(i%2?1:-1)*(.48f+1.6f*r()),z=13.1f+6.5f*r();
      fern(floorAt(x,z)-V{0,.016f,0},.30f+.38f*r(),r()*6.28f);
    }
  }
  rng.seed(7941);
  for (int i = 0; i < 1600; i++) {
    V p = floorAt(-7 + 2 * r(), -1 + 2 * r());
    tuft(p - V{0, .025f, 0}, V{0, 1, 0}, .05f + .14f * r(), 8,
         .65f + r() * .42f);
  }
  for (V p : {V{-6, .65f, 0}, V{-5.8f, .48f, .18f}, V{-6.32f, .55f, .35f},
              V{-5.71f, .63f, .62f}})
    bloom(floorAt(p.x, p.z), p.y, true);
}
