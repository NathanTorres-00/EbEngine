#pragma once
// Shared launch conditions for mesh, airborne spray and shallow-grid inflow.
namespace Cascade {
inline float lip(float x) {
  return 3.58f + .14f*sinf(3.8f*x)+.068f*cosf(13*x)+.041f*sinf(31*x);
}
inline float speed(float x,float t){
  return 1.62f+.27f*sinf(6*x+4*t)+.14f*sinf(24*x+10*t);
}
inline float fallTime(float x){
  return (sqrtf(.44f*.44f+19.62f*lip(x))-.44f)/9.81f;
}
inline float launchZ(float x){return 14.05f+.28f*sinf(4*x)+.08f*sinf(16*x);}
inline float impactZ(float x,float t){
  float age=fallTime(x);
  return launchZ(x)-age*speed(x,t-age);
}
inline float discharge(float x,float t){
  float q=.62f+.27f*sinf(8*x+.25f*sinf(t*3))+.12f*cosf(18*x)+.08f*sinf(x*43+t*4);
  return q*expf(-.44f*(x-7)*(x-7));
}
}
