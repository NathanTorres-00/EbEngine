/* LD_PRELOAD probe: float libm functions computed in double and rounded once.
 * (float)f((double)x) is correctly rounded except in rare hard cases. Used only
 * to test whether the Linux/Mac water hash mismatch comes from glibc's float
 * libm; never part of a production build. */
#include <math.h>
float sinf(float x) { return (float)sin((double)x); }
float cosf(float x) { return (float)cos((double)x); }
float expf(float x) { return (float)exp((double)x); }
float powf(float x, float y) { return (float)pow((double)x, (double)y); }
float hypotf(float x, float y) { return (float)sqrt((double)x * x + (double)y * y); }
