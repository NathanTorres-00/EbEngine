// Offline cliff builder. Store height + albedo with the same page key.
#include <algorithm>
#include <cmath>
#include <fstream>
#include <vector>
using namespace std;
struct Sample {
  unsigned char h, r, g, b;
};
static unsigned char heightMap[1024 * 1024], rgb[1024 * 1024 * 3];
static float tileHash(int a, int b) {
  unsigned x = unsigned(a) * 2654435761u ^ unsigned(b) * 14716323u;
  x ^= x >> 15;
  x *= 2246822519u;
  x ^= x >> 13;
  return float(x >> 8) / 16777216.f;
}
float noise(float x, float y) {
  int i = floor(x), j = floor(y);
  float u = x - i, v = y - j;
  u *= u * (3 - 2 * u);
  v *= v * (3 - 2 * v);
  return (tileHash(i, j) * (1 - u) + tileHash(i + 1, j) * u) * (1 - v) +
         (tileHash(i, j + 1) * (1 - u) + tileHash(i + 1, j + 1) * u) * v;
}
Sample sample(float x, float y) {
  float a = noise(.46f * x, .28f * y), b = noise(1.68f * x, 1.28f * y);
  float f = noise(x * 6, y * 8), g = noise(x * 16, y * 18),
        h2 = noise(x * 38, y * 43);
  float stratum =
      y * 1.25f + .19f * x + .59f * a + .27f * b + .052f * f + .016f * g;
  float shelf = fabs(sinf(stratum * 3.14159f));
  float fault =
      fabs(sinf(x * 1.85f - y * .27f + 2.8f * a + .55f * b + .09f * f));
  int i = (int(floor(x * 612 + y * 27)) & 1023) +
          ((int(floor(-y * 612 + x * 27)) & 1023) << 10);
  float h = .24f + a * .33f + b * .16f + .061f * f + .033f * g + .014f * h2 +
            .033f * (heightMap[i] / 255.f - .5f) + .065f * shelf -
            .13f * expf(-shelf * 7.f) - .16f * expf(-fault * 9.f);
  return {(unsigned char)clamp(lround(h * 255), 0l, 255l), rgb[i * 3],
          rgb[i * 3 + 1], rgb[i * 3 + 2]};
}
int main() {
  if (!ifstream("build/rock_01.raw", ios::binary)
           .read((char *)heightMap, sizeof heightMap))
    return 2;
  if (!ifstream("build/color.raw", ios::binary).read((char *)rgb, sizeof rgb))
    return 2;
  ofstream base("build/root.bin", ios::binary),
      fine("build/pages.bin", ios::binary);
  for (int j = 0; j < 16; j++)
    for (int i = 0; i < 96; i++) {
      Sample tile[129 * 129];
      for (int y = 0; y <= 128; y++)
        for (int x = 0; x <= 128; x++) {
          auto v = sample(i + x / 128.f - 48, j + y / 128.f - 8);
          tile[y * 129 + x] = v;
          if (y % 16 == 0 && x % 16 == 0)
            base.write((char *)&v, 4);
        }
      fine.write((char *)tile, sizeof tile);
    }
  return !(base && fine);
}
