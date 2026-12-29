// Animated geometry uses the same world coordinates for both camera passes.
static void oval(V p, V x, V y, V z, float material, float tint, int n = 10) {
  auto at = [&](int i, int j) {
    float a = i * 6.283185f / n, b = j * 3.141593f / (n / 2) - 1.570796f;
    return p + (x * c(a) + z * s(a)) * c(b) + y * s(b);
  };
  // Ellipsoid gradients keep the breast and eye highlights smooth in motion.
  auto vertex = [&](int i,int j) {
    V q=at(i,j), d=q-p;
    V g=x*(simd_dot(d,x)/powf(simd_dot(x,x),2))+
        y*(simd_dot(d,y)/powf(simd_dot(y,y),2))+
        z*(simd_dot(d,z)/powf(simd_dot(z,z),2));
    V h=simd_normalize(g);
    data3D.push_back({F{q.x,q.y,q.z,material},F{h.x,h.y,h.z,tint}});
  };
  for(int i=0;i<n;i++) for(int j=0;j<n/2;j++){
    vertex(i,j);vertex(i+1,j);vertex(i+1,j+1);
    vertex(i,j);vertex(i+1,j+1);vertex(i,j+1);
  }
}
static void bird(V p, V f, float phase, float size, float bank) {
  V right = simd_normalize(simd_cross(V{0, 1, 0}, f));
  V up = simd_cross(f, right);
  right = (right * c(bank) + up * s(bank)) * size;
  up = simd_normalize(simd_cross(f, right)) * size;
  f *= size;
  oval(p, right * .105f, up * .114f, f * .34f, 16, .83f, 18);
  oval(p + f * .28f + up * .08f, right * .084f, up * .09f, f * .118f, 17, 1, 16);
  for (float sign : {-1.f, 1.f}) {
    V eye = p + f * .319f + up * .099f + right * (sign * .073f);
    oval(eye, right * .010f, up * .010f, f * .010f, 18, 1, 10);
    tri(p + f * .35f + up * .13f,
        p + right * (sign * .056f) + f * .33f + up * .06f,
        p + f * .49f + up * .065f, 19, 1);
    V shoulder = p + right * (sign * .074f) + up * .035f;
    float flap = .16f + .61f * s(phase);
    V elbow = shoulder + right * (sign * .42f * c(flap)) +
              up * (.42f * s(flap)) + f * .06f;
    float wrist = .69f * s(phase - .67f) - .09f;
    V tip = elbow + right * (sign * .55f * c(wrist)) + up * (.55f * s(wrist)) -
            f * (.21f + .083f * c(phase));
    auto wing = [&](float u) {
      V b = u < .46f ? shoulder + (elbow - shoulder) * (u / .46f)
                     : elbow + (tip - elbow) * ((u - .46f) / .54f);
      return b + up * (.06f * s(3.14f * u));
    };
    auto edge = [&](float u) {
      return wing(u) - f * ((.24f + .075f * s(u * 4)) * (1 - u * u * .92f));
    };
    for (int j = 0; j < 15; j++) {
      float u = j / 15.f, v = (j + 1) / 15.f;
      V root = wing(u), next = wing(v), a = edge(u), b = edge(v);
      quad(root, next, b, a, 17, .7f + .25f * u);
      V feather = (a + b) * .5f - f * (.09f + .035f * s(u * 7)) +
                  right * (sign * .12f * u);
      // Tapered overlapping vanes with a raised rachis.
      V mid=(a+b)*.5f+up*.006f;
      V barb=feather+right*(sign*.023f);
      quad(a,mid,feather,feather-right*(sign*.015f),16,.48f+u*.35f);
      quad(mid,b,barb,feather,16,.64f+u*.31f);
      tri(mid,mid+right*(sign*.003f),feather+up*.002f,17,.51f);
    }
    tri(p - f * .2f, p - f * .58f + right * (.16f * sign), p - f * .45f, 16,
        .65f);
  }
}
static void school(float t, bool fine) {
  for (int i = 0; i < 11; i++) {
    V p = {7.99f + .5f * s(i * 4.f) + .24f * s(t * 2 + i),
           -.42f - .185f * s(i * 2.3f + t), 10.42f + .27f * i + .78f * s(.62f*t)};
    V f = simd_normalize(
          V{.48f * c(t * 2 + i), -.185f * c(i * 2.3f + t), .4836f*c(.62f*t)}),
      right = simd_normalize(simd_cross(V{0, 1, 0}, f)),
      up = simd_cross(f, right);
    auto spine = [&](float u) {
      return p + f * (.24f - u * .56f) +
             right * (.082f * u * u * s(13 * t - 5 * u + i));
    };
    if (fine) {
      // Longitudinal and dorsoventral coordinates travel with the fish.
      auto vertex = [&](int j, int k) {
        float u = j / 36.f, a = k * 6.2831853f / 24.f;
        float w =
            powf(max(.0001f, s(u * 3.1415926f)), .62f) * (1.26f - .75f * u);
        V offset = (right * (.057f * c(a)) + up * (.084f * s(a))) * w;
        V at = spine(u) + offset;
        V tangent = spine(u + .002f) - spine(u - .002f);
        V lateral = simd_normalize(simd_cross(up, tangent));
        V normal = simd_normalize(-lateral * c(a) + up * (.7f * s(a)) +
                                  f * (.31f * c(u * 3.14f)));
        data3D.push_back({F{at.x, at.y, at.z, 20.f + .4f * u},
                          F{normal.x, normal.y, normal.z, .9f - .5f * s(a)}});
      };
      for (int j = 0; j < 36; j++)
        for (int k = 0; k < 24; k++) {
          vertex(j, k);
          vertex(j, k + 1);
          vertex(j + 1, k + 1);
          vertex(j, k);
          vertex(j + 1, k + 1);
          vertex(j + 1, k);
        }
      for (float side : {-1.f, 1.f}) {
        V eye = spine(.14f) + right * (side * .036f) + up * .016f;
        oval(eye, right * .011f, up * .012f, f * .012f, 19, .87f, 10);
        oval(eye + right * (side * .007f), right * .008f, up * .008f, f * .008f,
             18, 1, 10);
        oval(eye + right * (side * .014f) + up * .005f + f * .003f,
             right * .003f, up * .003f, f * .003f, 17, 1.4f, 6);
        for (int j = 0; j < 14; j++) {
          auto tail = [&](float v) {
            return spine(1.07f + .107f * s(2.22f * v)) +
                   up * (side * .091f * v) + right * (.006f * s(v * 4 + t * 9));
          };
          float a = j / 14.f, b = (j + 1) / 14.f;
          float color = .67f + .095f * (j % 2) + .15f * s(j*1.3f);
          quad(spine(.85f) + up * (.034f * a * side), tail(a), tail(b),
               spine(.85f) + up * (.034f * b * side), 21, color);
          auto fin = [&](float u) {
            return spine(.35f + .22f * u) +
                   right * (side * (.037f + .052f * s(2.84f * u))) -
                   up * (.026f + .034f * u);
          };
          tri(spine(.3f) - up * .016f, fin(a), fin(b), 21, color);
          if (side > 0) {
            auto dorsal = [&](float u) {
              return spine(.31f + .31f * u) +
                     up * (.057f + .068f * powf(s(3.14f * u), .64f));
            };
            tri(spine(.48f), dorsal(a), dorsal(b), 21, color);
          }
        }
      }
      continue;
    }
    auto point = [&](int j, int k) {
      float u = j / 14.f, a = k * .523599f;
      return spine(u) + (right * (.057f * c(a)) + up * (.088f * s(a))) *
                            powf(max(0.f, s(u * 3.14159f)), .55f) *
                            (1.23f - u * .7f);
    };
    for (int j = 0; j < 14; j++)
      for (int k = 0; k < 12; k++)
        quad(point(j, k), point(j, k + 1), point(j + 1, k + 1), point(j + 1, k),
             20, .9f - .5f * s(k * .523599f));
    for (float sign : {-1.f, 1.f}) {
      tri(spine(.79f), spine(1.17f) + up * (sign * .092f), spine(1.06f), 21,
          .89f);
      tri(spine(.32f), spine(.59f) + right * (sign * .103f) - up * .032f,
          spine(.5f), 21, .75f);
      oval(spine(.153f) + right * (sign * .042f) + up * .016f, right * .017f,
           up * .015f, f * .015f, 18, 1, 6);
    }
    tri(spine(.26f) + up * .053f, spine(.49f) + up * .14f,
        spine(.57f) + up * .061f, 21, 1);
  }
}
static void flock(float t) {
  for (int i = 0; i < 31; i++) {
    int row = (i + 1) / 2;
    float side = i % 2 ? -1.f : 1.f, offset = side * row;
    float phase = t * 1.7f + i * .62f;
    V p = {-5 + 5 * t + offset * .82f + .69f * s(phase),
           12.4f + t * 2.3f + .58f * s(phase) + .27f * row,
           5 + t * 1.4f + row * 1.12f + 1.05f * c(i * 2.41f)};
    V dir =
        simd_normalize(V{5 + 1.17f * c(phase), 2.3f + .99f * c(phase), 1.4f});
    bird(p, dir, t / .286f * (13.7f + i * .061f) + i * 2.27f,
         .74f + .15f * s(i * 7.81f), .27f * s(phase));
  }
}
static float wrap(float a) { return a - floorf(a); }
static void falls(float t, bool fine) {
  for (int i = 0; i < 128; i++) {
    float x = 5.16f + i * .0288f;
    auto drop = [&](int j, float offset) {
      float age = j * .0205f, launch = t - age;
      float force =
          1.64f + .27f * s(x * 6 + launch * 4) + .09f * s(x * 35 + launch * 12);
      return V{x + offset + age*(.074f*s(6*x+launch*7)+.045f*s(18*x+launch*19)),
               3.65f + .11f * s(x * 4) + .073f * c(x * 11) - age * .44f -
                   4.905f * age * age,
               14.05f + .26f * s(x * 4) - force * age +
                   .036f * s(31*x+launch*16)+age*.074f*s(37*x+launch*28)};
    };
    float width = .038f + .012f * r();
    for (int j = 0; j < 42; j++) {
      float k = wrap(t * 1.1f - j * .025f + i * .173f);
      float value = .73f + .02f*r() + .052f*s(12*x+t) + .05f*s(k*6.283f);
      quad(drop(j, -width), drop(j, width), drop(j + 1, width),
           drop(j + 1, -width), 12, value);
    }
  }
  for (int i = 0; i < 3600; i++) {
    float age = wrap(r() + t * .75f);
    V p = {5.15f + r() * 3.7f, -.86f * (1 - age) * r(),
           12.81f - r() * 1.03f - .71f * age};
    float a = .002f + .012f * r();
    if (fine) {
      float tint = .22f + .73f * r();
      // Three latitude rings avoid the four straight edges of the old bubbles.
      const int sides=a<.007f ? 6 : 10;
      auto emit=[&](int k,int j){
        float angle=.78539816f*j;
        V n=radial(k*6.2831853f/sides)*c(angle)+V{0,s(angle),0};
        V q=p+n*a*V{1,.89f,1};
        data3D.push_back({F{q.x,q.y,q.z,23},F{n.x,n.y,n.z,tint}});
      };
      for(int k=0;k<sides;k++)for(int j=-2;j<2;j++){
        if(j!=-2){emit(k,j);emit(k+1,j);emit(k+1,j+1);}
        if(j!=1){emit(k,j);emit(k+1,j+1);emit(k,j+1);}
      }
      continue;
    }
    tri(p - V{a, 0, 0}, p + V{a, 0, 0}, p + V{0, a * 1.7f, a}, 13,
        .22f + .73f * r());
  }
  for (int i = 0; i < 12000; i++) {
    float speed = 1.25f + 3.75f * r() * r(), life = 2 * speed / 9.81f,
          age = wrap(t / life + r()) * life;
    V p = {5.24f + r() * 3.56f, .08f, 12.62f + .25f * r()},
      v = {(r() - .5f) * 3, speed, -r() * 3};
    p += v * age - V{0, 4.905f * age * age, 0};
    float w = .0009f + .006f * r() * r();
    tri(p - V{w, 0, 0}, p + V{w, 0, 0}, p + V{0, w * 2, w}, 13,
        .56f + .65f * r());
  }
}
extern "C" const void *life(int frame, int stage, int route, int *count) {
  data3D.clear();
  rng.seed(2017);
  float t = frame / 24.f;
  if (stage >= 9)
    falls(t, stage >= 12);
  if (stage >= 10 && route == 2) {
    for (int i = 0; i < 18000; i++) {
      float x = -5 + r() * 20, z = -4 + r() * 21, speed = 9 + r() * 4;
      float y = 9 * wrap(r() - speed * t / 9);
      if (r() < ease(.2f, 1.72f, t))
        continue;
      V p = {x - y * .16f, y, z};
      tri(p - V{.002f, 0, 0}, p + V{.002f, 0, 0}, p + V{-.021f, .13f, 0}, 14,
          .32f + .6f * r());
    }
  }
  if (stage >= 11) {
    school(t, stage >= 12);
    if (t >= 44 && t < 55) flock((t-48)*.286f);
    for (int i = 0; i < 260; i++) {
      V p = {2 + 8 * r() + .26f * s(t + i),
             .27f + 1.6f * r() + .2f * c(2 * t + i), 1 + 10 * r() + t * .21f};
      if (i % 15 == 0) {
        for (float side : {-1.f, 1.f}) {
          float a = 1.24f * s(t * 38 + i);
          V edge = {.052f * c(a) * side, .052f * s(a), 0};
          for (int j = 0; j < 10; j++) {
            auto wing = [&](float a) {
              return p + edge * (.53f + .48f * c(a)) +
                     V{0, 0, .028f * s(a) + .008f * c(a)};
            };
            tri(p + edge * .49f, wing(j * .6283f), wing((j + 1) * .6283f), 22,
                .52f + .48f * r());
          }
        }
      } else
        tri(p, p + V{.004f, 0, 0}, p + V{0, .005f, 0}, 13, 1);
    }
  }
  *count = int(data3D.size());
  return data3D.data();
}
