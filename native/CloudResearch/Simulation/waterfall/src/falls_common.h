// Shared camera, light and backdrop for the waterfall look fixtures.
// Camera: the waterfall shot (Lab/Expedition.swift shot 5, origin x 7.09..7.43,
// look z 14) moved 1.5 m closer with a narrower lens so the 3.8 m fall spans
// most of the 512x288 frame. Sun: suns[0] (EB_WEATHER 0) and the Valley.metal
// sun colour. Backdrop: a wet cliff face behind the falls (z = 14.45 m, facing
// the camera, lit by the sky only: the sun is behind it) and the plunge pool at
// y = 0. Identical for the port and the reference.
#pragma once
#include "sheet_model.h"
#include "valley_port.h"

using ebref::V3;
constexpr int kW = 512, kH = 288;
constexpr int kFrame = 1048;  // shot 5, frame 88 (t = 43.67 s)
constexpr double kExposure = 0.9;
static const V3 kSun = V3(7.4, 5.57, 3.44) * 0.83;  // sunlight term evaluated near the falls

struct FallsView {
  V3 eye, fwd, right, up, L;
  double rightW, upW, time;
};
inline FallsView fallsView(double time) {
  FallsView v;
  v.eye = V3(7.05, 1.65, 8.4);
  V3 look(7.05, 1.75, 14.0);
  v.fwd = ebref::normalize(look - v.eye);
  v.right = ebref::normalize(ebref::cross(V3(0, 1, 0), v.fwd));
  v.up = ebref::cross(v.fwd, v.right);
  v.upW = 1 / 0.37;
  v.rightW = v.upW / (double(kW) / kH);
  v.L = ebref::normalize(V3(-0.65, 0.36, 0.61));
  v.time = time;
  return v;
}
inline V3 viewDir(const FallsView& v, double sx, double sy, int W, int H) {
  double nx = (2 * sx / W - 1) / v.rightW, ny = (1 - 2 * sy / H) / v.upW;
  return ebref::normalize(v.fwd + v.right * nx + v.up * ny);
}
constexpr double kCliffZ = 14.45, kCliffTop = 3.6;  // the cliff ends at lip height
inline V3 rockAlbedo(V3 p) {
  double strata = sheet::vnoise(p.x * 1.3, p.y * 6.0) * .6 + sheet::vnoise(p.x * 7.0, p.y * 9.0) * .4;
  return V3(.060, .062, .058) + V3(.05, .048, .042) * strata;
}
// Radiance of the backdrop at point p (on the cliff or the pool) seen from eye.
inline V3 backdropRadiance(V3 p, V3 eye, const vport::SkyField& air, V3 L) {
  if (p.y > 1e-6) return rockAlbedo(p) * air.mean(V3(0, 0, -1)) * 0.7;  // overhang occludes half the sky
  V3 d = ebref::normalize(p - eye);
  V3 R = ebref::reflect(d, V3(0, 1, 0));
  double F = .02 + .98 * vport::schlick5(std::fabs(d.y));
  return V3(.015, .045, .050) + vport::vmin(vport::sky(R, L), 4.) * (F * .5);
}
// Sun visibility from p: the cliff (z = kCliffZ, 0 < y < kCliffTop) is the only occluder.
inline double sunVisible(V3 p, V3 L) {
  if (L.z <= 0 || p.z >= kCliffZ) return 1;
  double y = p.y + (kCliffZ - p.z) / L.z * L.y;
  return (y > 0 && y < kCliffTop) ? 0 : 1;
}
// Returns the view depth (along fwd) of the backdrop for pixel position (sx, sy);
// rays over the cliff top see the sky.
inline double backdrop(const FallsView& v, double sx, double sy, int W, int H, V3& c, const vport::SkyField& air) {
  V3 d = viewDir(v, sx, sy, W, H);
  double t = ebref::kInf;
  if (d.z > 1e-9) {
    double tc = (kCliffZ - v.eye.z) / d.z;
    if (v.eye.y + d.y * tc < kCliffTop) t = tc;
  }
  if (d.y < -1e-9) t = std::min(t, (0 - v.eye.y) / d.y);
  if (!std::isfinite(t)) {
    c = d.y > 0 ? vport::vmin(vport::sky(d, v.L), 4.) : V3(.20, .215, .13);
    return ebref::kInf;
  }
  V3 p = v.eye + d * t;
  c = backdropRadiance(p, v.eye, air, v.L);
  return t * ebref::dot(d, v.fwd);
}

// Surroundings of the falls as seen from its centre: cliff, pool and sky. The
// ports project this onto the nine-term SkyField so their ambient light matches
// what the reference path tracer sees (the engine uses a constant ground).
inline vport::SkyField fallsSurroundings(const FallsView& v) {
  vport::SkyField base = vport::SkyField::project(v.L);
  V3 c0(7.0, 1.8, 13.4);
  return vport::SkyField::projectFn([&](V3 d) {
    double t = ebref::kInf;
    if (d.z > 1e-9) {
      double tc = (kCliffZ - c0.z) / d.z;
      if (c0.y + d.y * tc < kCliffTop && c0.y + d.y * tc > 0) t = tc;
    }
    if (d.y < -1e-9) t = std::min(t, -c0.y / d.y);
    if (std::isfinite(t)) return backdropRadiance(c0 + d * t, c0, base, v.L);
    return d.y > 0 ? vport::vmin(vport::sky(d, v.L), 4.) : V3(.20, .215, .13);
  });
}
