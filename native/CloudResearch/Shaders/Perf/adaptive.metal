// CloudResearch perf candidate: tile-adaptive spatial sample allocation.
// COMPILE UNVERIFIED. Self-contained (no engine headers) so it can be compiled
// standalone: xcrun -sdk macosx metal -c adaptive.metal -o /tmp/adaptive.air
// Not wired into the renderer; Shaders/Perf/README.md describes the glue.
//
// Scheme (CPU fixture: Evidence/perf-sampling-lupine-001, method "adaptive"):
//  1. Render n0 base samples with a progressive pattern, alternating the
//     resolve target between sumEven and sumOdd (rgba16F, same format as sum).
//  2. tileError: per 8x8 tile, the squared difference of the two half means in
//     display (x/(1+x)) luminance estimates the error of the n0-sample mean.
//  3. tileHistogram + host/levels: choose per-tile sample levels n0, 2n0, 4n0,
//     ... <= nmax so the average spend meets the budget (the fixture's greedy
//     doubling, quantized through a 64-bin log2 histogram).
//  4. tileStencil: one instanced quad per tile with level >= L writes stencil
//     value L (stencil op replace), so extra passes for samples in
//     [n0*2^(L-1), n0*2^L) run with stencil test GREATER_EQUAL L and skip the
//     fragment and resolve work of every other tile. Vertex work is NOT
//     skipped: the pass count is max(level), which the cost model charges.
//  5. normalizeAdaptive: the final grade divides each pixel's sum by its own
//     sample count instead of the fixed 1/spp blend weight.
#include <metal_stdlib>
using namespace metal;

constant uint TILE = 8;

inline float displayLuma(float3 c) {
  float y = dot(max(c, 0.f), float3(.2126f, .7152f, .0722f));
  return y / (1.f + y);
}

// One thread per tile. sumEven/sumOdd hold sums of n0/2 samples each.
kernel void tileError(texture2d<half, access::read> sumEven [[texture(0)]],
                      texture2d<half, access::read> sumOdd [[texture(1)]],
                      device float* error [[buffer(0)]],
                      constant uint& halfCount [[buffer(1)]],
                      uint2 tile [[thread_position_in_grid]]) {
  uint w = sumEven.get_width(), h = sumEven.get_height();
  uint tw = (w + TILE - 1) / TILE, th = (h + TILE - 1) / TILE;
  if (tile.x >= tw || tile.y >= th) return;
  float acc = 0.f, n = 0.f, inv = 1.f / float(max(halfCount, 1u));
  for (uint y = 0; y < TILE; y++)
    for (uint x = 0; x < TILE; x++) {
      uint2 p = tile * TILE + uint2(x, y);
      if (p.x >= w || p.y >= h) continue;
      float a = displayLuma(float3(sumEven.read(p).rgb) * inv);
      float b = displayLuma(float3(sumOdd.read(p).rgb) * inv);
      // Var(mean of n0) ~ (a-b)^2 / 4 for two independent halves.
      acc += .25f * (a - b) * (a - b);
      n += 1.f;
    }
  error[tile.y * tw + tile.x] = acc / max(n, 1.f);
}

// 64-bin histogram of log2(error), bins cover 2^-40 .. 2^0.
kernel void tileHistogram(device const float* error [[buffer(0)]],
                          device atomic_uint* bins [[buffer(1)]],
                          constant uint& tiles [[buffer(2)]],
                          uint id [[thread_position_in_grid]]) {
  if (id >= tiles) return;
  float e = max(error[id], 1e-12f);
  int bin = clamp(int((log2(e) + 40.f) * (64.f / 40.f)), 0, 63);
  atomic_fetch_add_explicit(bins + bin, 1u, memory_order_relaxed);
}

// thresholds[k] = smallest log2(error) that earns level k+1 (host fills from
// the histogram so the budget holds). level 0 means n0 samples.
kernel void tileLevels(device const float* error [[buffer(0)]],
                       constant float* thresholds [[buffer(1)]],
                       constant uint& maxLevel [[buffer(2)]],
                       device uchar* level [[buffer(3)]],
                       constant uint& tiles [[buffer(4)]],
                       uint id [[thread_position_in_grid]]) {
  if (id >= tiles) return;
  float e = log2(max(error[id], 1e-12f));
  uint l = 0;
  for (uint k = 0; k < maxLevel; k++)
    if (e >= thresholds[k]) l = k + 1;
  level[id] = uchar(l);
}

struct TileOut { float4 position [[position]]; };
// Instanced: instance = tile index; quads for tiles below `minimum` collapse.
vertex TileOut tileStencil(uint vid [[vertex_id]], uint tile [[instance_id]],
                           device const uchar* level [[buffer(0)]],
                           constant uint2& tilesWH [[buffer(1)]],
                           constant uint& minimum [[buffer(2)]]) {
  float2 corner = float2(vid & 1, (vid >> 1) & 1);  // triangle strip of 4
  uint2 t = uint2(tile % tilesWH.x, tile / tilesWH.x);
  float2 uv = (float2(t) + corner) / float2(tilesWH);
  TileOut o;
  o.position = level[tile] >= minimum ? float4(uv.x * 2 - 1, 1 - uv.y * 2, 0, 1) : float4(2, 2, 2, 1);
  return o;
}
fragment void tileStencilMark() {}

// Per-pixel sample count from the tile level, for the final normalization.
inline float adaptiveCount(device const uchar* level, uint2 pixel, uint tilesW, uint n0) {
  uint l = level[(pixel.y / TILE) * tilesW + pixel.x / TILE];
  return float(n0 << l);
}
kernel void normalizeAdaptive(texture2d<half, access::read> sum [[texture(0)]],
                              texture2d<half, access::write> mean [[texture(1)]],
                              device const uchar* level [[buffer(0)]],
                              constant uint2& tilesN0 [[buffer(1)]],
                              uint2 p [[thread_position_in_grid]]) {
  if (p.x >= sum.get_width() || p.y >= sum.get_height()) return;
  float n = adaptiveCount(level, p, tilesN0.x, tilesN0.y);
  float4 s = float4(sum.read(p));
  mean.write(half4(half3(s.rgb / n), half(s.a)), p);
}
