// EB Engine CloudResearch metrics for C++ prototypes (header only, C++17).
// Same definitions as Lab/metrics.py:
//   mse   = mean over all samples of (a-b)^2
//   psnr  = 10*log10(peak^2 / mse), +infinity when mse == 0
//   max_abs_error returns the largest |a-b| and the flat sample index; for interleaved
//   images with `channels` channels and row width `width`, y = i / (width*channels),
//   x = (i / channels) % width, channel = i % channels (first maximum wins, as numpy argmax).
#pragma once
#include <cmath>
#include <cstddef>
#include <limits>
#include <stdexcept>

namespace eb::lab {

struct MaxError {
    double value = 0.0;
    std::size_t index = 0;
    std::size_t y = 0, x = 0, channel = 0;
};

template <typename T>
inline double mse(const T* a, const T* b, std::size_t n) {
    if (n == 0) throw std::invalid_argument("mse: empty input");
    long double sum = 0.0L;
    for (std::size_t i = 0; i < n; ++i) {
        const long double d = static_cast<long double>(a[i]) - static_cast<long double>(b[i]);
        sum += d * d;
    }
    return static_cast<double>(sum / static_cast<long double>(n));
}

template <typename T>
inline double psnr(const T* a, const T* b, std::size_t n, double peak = 1.0) {
    const double m = mse(a, b, n);
    if (m == 0.0) return std::numeric_limits<double>::infinity();
    return 10.0 * std::log10(peak * peak / m);
}

template <typename T>
inline MaxError max_abs_error(const T* a, const T* b, std::size_t n, std::size_t width = 0,
                              std::size_t channels = 1) {
    MaxError r;
    for (std::size_t i = 0; i < n; ++i) {
        const double d = std::fabs(static_cast<double>(a[i]) - static_cast<double>(b[i]));
        if (d > r.value) { r.value = d; r.index = i; }
    }
    if (width > 0 && channels > 0) {
        r.channel = r.index % channels;
        r.x = (r.index / channels) % width;
        r.y = r.index / (width * channels);
    }
    return r;
}

}  // namespace eb::lab
