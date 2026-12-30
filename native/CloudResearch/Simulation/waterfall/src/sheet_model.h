// Physically motivated aerated-sheet model shared by the reference volume
// renderer (falls_ref.cpp) and the candidate shader port (falls_port.cpp).
// Hypothesized model (parameters chosen from literature ranges, not fitted):
//  - discharge: Cascade.h modulation with the bank-contracted, mass-conserving
//    envelope of Simulation/waterfall/ridge.py (patches/ridge-core.patch);
//  - water thickness b = q/|v|, q scaled to 0.159 m^2/s critical flow;
//  - void fraction alpha(age) 0.01 -> 0.34, faster at the banks (hypothesized;
//    Wang, Bertola & Chanson, AFMC 2016, show pre-aerated free-falling jets
//    with a growing air-water mixing layer, no value is taken from them);
//  - bubble scattering sigma_s = 1.5 alpha / r, r = 1.5 mm; envelope thickness
//    b/(1-alpha) plus 2 degrees of turbulent spreading on each face;
//  - breakup: Lagrangian noise in (x, birth time) so features stretch with the
//    fall speed; holes open as the sheet thins (threshold rises with age).
#pragma once
#include <algorithm>
#include <cmath>
#include "valley_port.h"  // River.metal noise(), so the Metal candidate uses the same field

namespace sheet {
inline double sat(double x) { return std::clamp(x, 0.0, 1.0); }
inline double ss(double a, double b, double x) {
  double t = sat((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
inline double lip(double x) { return 3.58 + .14 * std::sin(3.8 * x) + .068 * std::cos(13 * x) + .041 * std::sin(31 * x); }
inline double speed(double x, double t) { return 1.62 + .27 * std::sin(6 * x + 4 * t) + .14 * std::sin(24 * x + 10 * t); }
inline double launchZ(double x) { return 14.05 + .28 * std::sin(4 * x) + .08 * std::sin(16 * x); }
inline double banks(double x) { return ss(5.08, 5.54, x) * (1 - ss(8.48, 8.94, x)); }
constexpr double kNorm = .73217, kPlateau = .46177, kUnitFlow = .159;
inline double discharge(double x, double t) {
  double q = .62 + .27 * std::sin(8 * x + .25 * std::sin(t * 3)) + .12 * std::cos(18 * x) + .08 * std::sin(x * 43 + t * 4);
  return kNorm * q * banks(x);
}
// Fall age from height under the lip (inverse of y = lip - age(.44 + 4.905 age)).
inline double ageAt(double x, double y) {
  double drop = std::max(0.0, lip(x) - y);
  return (std::sqrt(.1936 + 19.62 * drop) - .44) / 9.81;
}
inline double speedMag(double x, double birth, double age) {
  double vz = speed(x, birth), vy = .44 + 9.81 * age;
  return std::sqrt(vz * vz + vy * vy);
}
inline double waterThickness(double x, double birth, double age) {  // metres
  return std::max(0.0, discharge(x, birth)) / kPlateau * kUnitFlow / std::max(speedMag(x, birth, age), .1);
}
inline double voids(double x, double age) {
  double bank = banks(x);
  return .01 + .33 * (1 - std::exp(-std::max(age, 0.0) / (.15 + .20 * bank)));
}
inline double sigmaBubbles(double alpha) { return 1.5 * alpha / 1.5e-3; }  // 1/m
// Envelope (aerated) thickness: water/(1-alpha) plus turbulent spreading.
inline double envelope(double x, double birth, double age) {
  double drop = age * (.44 + 4.905 * age);
  return waterThickness(x, birth, age) / (1 - voids(x, age)) + 2 * .035 * drop;
}
// Hash-free value noise (smooth, deterministic) for the breakup field.
inline double h2(double x, double y) {
  double s = std::sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - std::floor(s);
}
inline double vnoise(double x, double y) {
  double ix = std::floor(x), iy = std::floor(y), fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  double a = h2(ix, iy), b = h2(ix + 1, iy), c = h2(ix, iy + 1), d = h2(ix + 1, iy + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
// Lagrangian breakup field: coordinates follow each parcel (x, birth time).
// Lateral scales 12, 5 and 2 cm; temporal 60, 25 and 12 ms (8.5 cm at the lip,
// 0.5 m near the pool for the coarsest one: stretching comes from the speed).
inline double breakupNoise(double x, double birth) {
  using vport::noise;
  return .55 * noise({x / .12, birth / .060}) + .30 * noise({x / .05 + 17.3, birth / .025 + 3.1}) +
         .15 * noise({x / .02 + 41.9, birth / .012 + 9.7});
}
// Fraction of the parcel that is still connected water (1 = intact sheet).
inline double coverage(double x, double birth, double age) {
  double edge = 1 - banks(x);
  double thr = -.10 + .72 * ss(.18, .85, age) + .25 * edge;
  return ss(thr - .12, thr + .12, breakupNoise(x, birth));
}
}  // namespace sheet
