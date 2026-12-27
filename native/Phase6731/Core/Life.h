#include "Cascade.h"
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
    float feather=tint;
    if(material==16 || material==17){
      float latitude=simd_dot(q-p,y)/simd_dot(y,y);
      feather*=1.f+.09f*s(i*18.f+j*3.21f)+.14f*c(j*.88f);
      if(material==16)feather+=1.3f*(1.f-ease(-.62f,.02f,latitude));
    }
    data3D.push_back({F{q.x,q.y,q.z,material},F{h.x,h.y,h.z,feather}});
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
  oval(p+f*.191f+up*.041f,right*.091f,up*.091f,f*.142f,17,.76f,14);
  oval(p + f * .28f + up * .08f, right * .084f, up * .09f, f * .118f, 17, 1, 16);
  for (float sign : {-1.f, 1.f}) {
    V eye = p + f * .319f + up * .099f + right * (sign * .073f);
    oval(eye, right * .010f, up * .010f, f * .010f, 18, 1, 10);
    tri(p + f * .35f + up * .13f,
        p + right * (sign * .056f) + f * .33f + up * .06f,
        p + f * .49f + up * .065f, 19, 1);
    for(int j=0;j<5;j++){
      float spread=sign*(.03f+.035f*j)*(.93f+.2f*c(phase));
      V rear=p-f*(.52f+.034f*s(j*.74f))+right*spread-up*(.03f*c(phase-.3f));
      tri(p-f*.19f+right*(sign*.058f),rear,rear-right*sign*.046f,16,.63f+.03f*j);
    }
    V shoulder = p + right * (sign * .074f) + up * .035f;
    float glide=.5f+.5f*c(phase*.092f+size*13.f);
    float flap=.105f+(.68f-.53f*glide)*s(phase);
    V elbow = shoulder + right * (sign * .42f * c(flap)) +
              up * (.42f * s(flap)) + f * .06f;
    float wrist=(.79f-.65f*glide)*s(phase-.83f)-.10f-.13f*c(phase*2.f);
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
      // Rounded leading edge and a second overlapping row of coverts.
      V ridge=(root+next)*.5f+up*.024f;
      tri(root,ridge,a,17,.74f);
      tri(next,b,ridge,17,.89f);
      V cover=(a+b)*.5f+up*.011f+f*.041f;
      tri(root+up*.006f,next+up*.006f,cover,17,.82f+.17f*s(j*19.f));
      V feather = (a + b) * .5f - f * (.071f+.084f*u+.024f*s(7*u+phase*.17f)) +
                  right * (sign * .19f * u*u);
      // Tapered overlapping vanes with a raised rachis.
      V mid=(a+b)*.5f+up*.006f;
      V barb=feather+right*(sign*.036f);
      V vane=(feather+barb)*.5f-f*.013f;
      tri(feather,vane,barb,16,.67f);
      quad(a,mid,feather,feather-right*(sign*.028f),16,.48f+u*.35f);
      quad(mid,b,barb,feather,16,.64f+u*.31f);
      tri(mid,mid+right*(sign*.003f),feather+up*.002f,17,.51f);
    }
    tri(p - f * .2f, p - f * .58f + right * (.16f * sign), p - f * .45f, 16,
        .65f);
  }
}
static void school(float t, bool fine) {
  for (int i = 0; i < 11; i++) {
    V p = {8.11f + .5f * s(i * 4.f) + .24f * s(t * 2 + i),
           -.42f - .185f * s(i * 2.3f + t), 10.58f+.275f*i+.6f*s(.62f*t+i*.23f)};
    V f = simd_normalize(
          V{.48f * c(t * 2 + i), -.185f * c(i * 2.3f + t), .372f*c(.62f*t+i*.23f)}),
      right = simd_normalize(simd_cross(V{0, 1, 0}, f)),
      up = simd_cross(f, right);
    auto spine = [&](float u) {
      return p + f * (.24f - u * .56f) +
             right*((.049f+.032f*s(t*2.f+i))*u*u*s(12*t-6*u+i)) + up*(.011f*u*s(6*t-3*u+i));
    };
    if (fine) {
      // Longitudinal and dorsoventral coordinates travel with the fish.
      auto vertex = [&](int j, int k) {
        float u = j / 36.f, a = k * 6.2831853f / 24.f;
        float w =
            powf(max(.0001f, s(u * 3.1415926f)), .62f) * (1.26f - .75f * u);
        float gill=1+.045f*expf(-920*(u-.22f)*(u-.22f))*s(7*t+i);
        V offset=(right*(.054f*c(a)*gill)+up*(.075f*s(a)))*w;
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
        tri(spine(.015f),spine(.17f)+right*(side*.045f)-up*.007f,
            spine(.055f)+right*(side*.024f)-up*.006f,18,1);
        V eye = spine(.14f) + right * (side * .036f) + up * .016f;
        oval(eye, right * .011f, up * .012f, f * .012f, 19, .87f, 10);
        oval(eye + right * (side * .007f), right * .008f, up * .008f, f * .008f,
             18, 1, 10);
        oval(eye + right * (side * .014f) + up * .005f + f * .003f,
             right * .003f, up * .003f, f * .003f, 17, 1.4f, 6);
        if(getenv("EB_BOTANY")){
          // Flexible paired pelvic fins, short adipose and ventral anal fins.
          V base=spine(.51f)+right*(side*.019f)-up*.048f;
          for(int j=0;j<10;j++){
            auto tip=[&](float u){
              return spine(.54f+.14f*u)+right*(side*(.025f+.016f*s(2.85f*u)))-
                     up*(.044f+(.019f+.006f*c(t*8+i))*s(2.92f*u));
            };
            tri(base,tip(j*.1f),tip((j+1)*.1f),21,.68f+.12f*(j%2));
            if(side>0){
              auto ridge=[&](float u){return spine(.69f+.12f*u)+up*(.026f+.023f*s(3.14f*u));};
              auto vent=[&](float u){return spine(.68f+.15f*u)-up*(.026f+.026f*s(2.9f*u));};
              tri(spine(.74f),ridge(j*.1f),ridge((j+1)*.1f),21,.72f);
              tri(spine(.70f),vent(j*.1f),vent((j+1)*.1f),21,.78f);
            }
          }
        }
        for (int j = 0; j < 14; j++) {
          auto tail = [&](float v) {
            return spine(1.07f + .107f * s(2.22f * v)) +
                   up * (side * .091f * v) + right * (.006f * s(v * 4 + t * 9));
          };
          float a = j / 14.f, b = (j + 1) / 14.f;
          float color=.71f+.078f*(j%2)+.09f*s(j*1.3f);
          quad(spine(.85f) + up * (.034f * a * side), tail(a), tail(b),
               spine(.85f) + up * (.034f * b * side), 21, color);
          auto fin = [&](float u) {
            return spine(.35f + .22f * u) +
                   right * (side * (.037f + (.044f+.016f*s(t*9+i))*s(2.84f*u))) -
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
    float turn=.5f*t*t*side*(.42f+.28f*s(i*2.71f));
    V p = {-5 + 5 * t+turn + offset * .82f + .69f * s(phase),
           12.4f + t * 2.3f + .58f * s(phase) + .27f * row,
           5 + t * 1.4f + row * 1.12f + 1.05f * c(i * 2.41f)};
    V dir =
        simd_normalize(V{5 + side*t*(.42f+.28f*s(i*2.71f))+1.17f * c(phase), 2.3f + .99f * c(phase), 1.4f});
    bird(p, dir, t / .286f * (13.7f + i * .061f) + i * 2.27f,
         .74f + .15f * s(i * 7.81f), .27f * s(phase));
  }
}
static float wrap(float a) { return a - floorf(a); }
static void falls(float t, bool fine) {
#ifdef EB_CREST
  // Connected overflow. Match the ballistic velocity and height at the lip
  // and overlap the independently advected threads for the first 0.16 s.
  if(fine){
    auto node=[&](int i,int j){
      float x=5.095f+3.84f*i/256.f;
      float u=j*.014f, fall=std::max(u,0.f), birth=t-u;
      float flow=Cascade::discharge(x,birth);
      float crest=3.54f+.056f*s(3.8f*x)+.016f*c(13*x);
      float y=crest+(Cascade::lip(x)-crest)*ease(.0f,.20f,fall)-fall*(.44f+4.905f*fall)
              +.012f*s(19*x+11*birth)+.021f*flow-.022f*std::min(0.f,u);
      float z=Cascade::launchZ(x)-u*Cascade::speed(x,birth);
      float tilt=std::min(1.f,fall*4.6f);
      data3D.push_back({F{x,y,z,12.f},F{0,1.f-tilt,-.17f-tilt,.56f+.18f*flow}});
    };
    for(int i=0;i<256;i++)for(int j=-46;j<12;j++){
      node(i,j);node(i+1,j);node(i+1,j+1);
      node(i,j);node(i+1,j+1);node(i,j+1);
    }
  }
#endif
#ifdef EB_OPTICS
  // A continuous inner sheet advects launch flux down the fall. The original
  // two filament layers remain in front, breaking into spray at the edges.
  if(fine && getenv("EB_VEIL")){
    auto vertex=[](float x,float age,float clock){
      float birth=clock-age,flux=Cascade::discharge(x,birth);
      float vz=Cascade::speed(x,birth);
      float y=Cascade::lip(x)-age*(.44f+4.905f*age);
      float z=Cascade::launchZ(x)-age*vz+.045f;
      float thickness=flux/sqrtf(vz*vz+powf(.44f+9.81f*age,2));
      float tint=.45f+.23f*flux+.08f*s(x*17.f+birth*8.f);
      data3D.push_back({F{x,y,z,12.44f},F{.05f*s(x*9.f),thickness,-1.f,tint}});
    };
    for(int i=0;i<144;i++)for(int j=0;j<38;j++){
      float x=5.16f+.0256f*i,u=.126f+.020f*j;
      vertex(x,u,t);vertex(x+.0256f,u,t);vertex(x+.0256f,u+.020f,t);
      vertex(x,u,t);vertex(x+.0256f,u+.020f,t);vertex(x,u+.020f,t);
    }
  }
#endif
  // Separate cores and entrained surface filaments. Material coordinates follow launch time.
  for(int i=0;i<210;i++){
    float x=5.10f+i*.0182f+.006f*s(78.21f*i);
    for(int layer=0;layer<2;layer++){
      auto emit=[&](int j,float edge){
        float age=j*.0178f;
#ifdef EB_CREST
        if(fine)age+=.118f+.010f*s(5*x+float(layer));
#endif
        float birth=t-age;
        float flux=Cascade::discharge(x,birth);
        float pulse=s(13*x+9*birth)+.41f*c(67*x+22*birth);
        float breakup=age*age*(.45f+.8f*layer);
        float width=(layer?.011f:.032f)*(.78f+.48f*flux)*(.96f+.19f*pulse);
        width*=1.f+.13f*s(83.24f*i+birth*8.f);
        float side=age*.095f*s(x*9+birth*8)+age*.019f*s(i*58.7f+birth*14.f)+breakup*.092f*pulse;
        float y=Cascade::lip(x)-age*(.44f+.12f*layer)-4.905f*age*age;
#ifdef EB_CREST
        if(fine){
          float crest=3.54f+.056f*s(3.8f*x)+.016f*c(13*x);
          y+=(crest-Cascade::lip(x))*(1-ease(.0f,.23f,age));
        }
#endif
        float z=Cascade::launchZ(x)-age*Cascade::speed(x,birth)-layer*(.08f+.19f*age)
            +breakup*.16f*c(24*x+18*birth);
        float tint=.54f+.15f*age+.12f*flux+.12f*layer+.05f*pulse;
        data3D.push_back({F{x+side+width*edge,y,z,12.f+.2f*layer},
                          F{edge*.43f,.22f,-1.f,tint}});
      };
      for(int j=0;j<49;j++){
        emit(j,-1);emit(j,1);emit(j+1,1);
        emit(j,-1);emit(j+1,1);emit(j+1,-1);
      }
    }
  }
  for (int i = 0; i < 3600; i++) {
    float age = wrap(r() + t * .75f);
    V p = {5.15f + r() * 3.7f, -.86f * (1 - age) * r(),
           12.81f - r() * 1.03f - .71f * age};
    float a = .002f + .012f * r();
    if (fine) {
      float tint = .22f + .73f * r();
#ifdef EB_CREST
      // Two triangles bound an analytic curved bubble in camera space.
      auto corner=[&](float x,float y){
        data3D.push_back({F{p.x,p.y,p.z,23},F{x,y,a,tint}});
      };
      corner(-1,-1);corner(1,-1);corner(1,1);
      corner(-1,-1);corner(1,1);corner(-1,1);
#else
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
#endif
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
    p.z=Cascade::impactZ(p.x,t-age)+.16f*s(i*7.f);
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
#ifdef EB_OPTICS
  if(stage>=12 && getenv("EB_LENS")){
    // Bubbles directly precede the 12,000 spray triangles in falls().
    // Identify them by material so changes to the other layers cannot offset the draw.
    auto first=std::find_if(data3D.begin(),data3D.end(),[](const Vertex& v){return v.pos.w==23.f;});
    if(first!=data3D.end() && data3D.end()-first>=21600)
      std::rotate(first,first+21600,data3D.end());
  }
#endif
  *count = int(data3D.size());
  return data3D.data();
}
