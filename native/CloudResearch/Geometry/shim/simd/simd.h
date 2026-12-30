// Minimal portable stand-in for Apple's <simd/simd.h>, covering only what
// native/Phase6731/Core uses. Clang's ext_vector_type gives the same layout
// as Apple simd (float3 is 16 bytes, 16-byte aligned), swizzles (.xyz) and
// subscripting. Used only to compile Core/Scene.cpp unmodified on Linux for
// geometry statistics. Never part of a production build.
#pragma once
#include <cmath>
// Apple libc++ pulls these in transitively; Scene.cpp relies on it (memcpy in
// Valley.h, runtime_error in Field.h). Supplying them here keeps Core unmodified.
#include <cstring>
#include <stdexcept>
#if !defined(__clang__)
#error "The simd shim needs clang (ext_vector_type)."
#endif
typedef float simd_float2 __attribute__((ext_vector_type(2)));
typedef float simd_float3 __attribute__((ext_vector_type(3)));
typedef float simd_float4 __attribute__((ext_vector_type(4)));
static_assert(sizeof(simd_float3) == 16, "Apple layout: float3 occupies 16 bytes");
static_assert(sizeof(simd_float4) == 16, "float4 is 16 bytes");

static inline float simd_dot(simd_float2 a, simd_float2 b) { return a.x * b.x + a.y * b.y; }
static inline float simd_dot(simd_float3 a, simd_float3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline float simd_dot(simd_float4 a, simd_float4 b) { return a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w; }
static inline float simd_reduce_add(simd_float2 a) { return a.x + a.y; }
static inline float simd_reduce_add(simd_float3 a) { return a.x + a.y + a.z; }
static inline float simd_reduce_add(simd_float4 a) { return a.x + a.y + a.z + a.w; }
template <class T> static inline float simd_length_squared(T a) { return simd_dot(a, a); }
template <class T> static inline float simd_length(T a) { return std::sqrt(simd_dot(a, a)); }
// Apple's precise simd_normalize: x * (1/sqrt(dot)). A zero vector yields NaN,
// which Scene.cpp's tri() relies on to drop degenerate triangles (isfinite check).
template <class T> static inline T simd_normalize(T a) { return a * (1.0f / std::sqrt(simd_dot(a, a))); }
static inline simd_float3 simd_cross(simd_float3 a, simd_float3 b) {
  return simd_float3{a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x};
}
