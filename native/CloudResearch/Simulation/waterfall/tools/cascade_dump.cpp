// Prints Cascade::discharge, lip, speed and the EB_CREST crest height from the
// unmodified production header, for checking the Python port (ridge.py).
#include <cmath>
#include <cstdio>
#include <math.h>
#include "../../../../Phase6731/Core/Cascade.h"
static float ease(float a, float b, float x) {  // copy of Core/Alpine.h ease
  float t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t;
  return t * t * (3 - 2 * t);
}
int main() {
  for (int i = 0; i <= 40; i++) for (int k = 0; k < 3; k++) {
    float x = 5.0f + i * 0.1f, t = 0.37f * k, u = 0.0f;
    float flow = Cascade::discharge(x, t - u);
    float crest = 3.54f + .056f * sinf(3.8f * x) + .016f * cosf(13 * x);
    float y = crest + (Cascade::lip(x) - crest) * ease(.0f, .20f, 0.f) + .012f * sinf(19 * x + 11 * t) + .021f * flow;
    std::printf("%.4f %.4f %.9g %.9g %.9g %.9g\n", x, t, flow, Cascade::lip(x), Cascade::speed(x, t), y);
  }
}
