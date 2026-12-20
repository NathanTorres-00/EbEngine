import * as T from "three/webgpu";

// Tileable height fields in linear space. RG stores signed slopes, B stores
// cavity height, A stores a separate mineral / lichen mask. Mipmaps filter
// subpixel ridges in the wide shot.
export function surfaceMap(bark = false, n = 512) {
  const z = new Float32Array(n * n),
    data = new Uint8Array(n * n * 4);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => t * t * (3 - 2 * t);
  const wrap = (x, N) => ((x % N) + N) % N;
  function hash(x, y) {
    let h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663);
    h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function noise(u, v, w, h = w) {
    const x = u * w,
      y = v * h,
      i = Math.floor(x),
      j = Math.floor(y);
    const a = wrap(i, w),
      b = (a + 1) % w,
      c = wrap(j, h),
      d = (c + 1) % h;
    const t = smooth(x - i);
    return lerp(
      lerp(hash(a, c), hash(b, c), t),
      lerp(hash(a, d), hash(b, d), t),
      smooth(y - j),
    );
  }
  function byte(x) {
    return Math.round(Math.min(1, Math.max(0, x)) * 255);
  }
  for (let i = 0; i < n * n; i++) {
    const u = (i % n) / n,
      v = Math.floor(i / n) / n;
    const mask =
      0.5 * noise(u, v, 6) +
      0.25 * noise(u, v, 13) +
      0.15 * noise(u, v, 36) +
      0.1 * noise(u, v, 96);
    const x = u + (mask - 0.5) * (bark ? 0.055 : 0.085);
    const grain = noise(x, v, 212, bark ? 83 : 212);
    if (bark) {
      const lines =
        noise(x, v, 26, 5) * 0.6 +
        noise(x, v, 63, 12) * 0.28 +
        noise(x, v, 135, 27) * 0.12;
      z[i] =
        0.05 +
        0.8 * Math.pow(Math.abs(lines - 0.34), 0.48) +
        grain * 0.14 +
        0.14 * noise(x, v, 105, 18);
    } else {
      z[i] =
        0.37 * noise(x, v, 15) +
        0.25 * noise(x, v, 47) +
        0.22 * noise(u, v, 105) +
        0.16 * grain;
    }
    data[4 * i + 3] = byte(mask);
  }
  for (let i = 0; i < n * n; i++) {
    const left = i % n === 0 ? i + n - 1 : i - 1,
      right = i % n === n - 1 ? i - n + 1 : i + 1;
    data[4 * i] = byte(0.5 + 1.9 * (z[left] - z[right]));
    data[4 * i + 1] = byte(
      0.5 + 1.9 * (z[(i + n * n - n) % (n * n)] - z[(i + n) % (n * n)]),
    );
    data[4 * i + 2] = byte(z[i]);
  }
  const map = new T.DataTexture(data, n, n);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

// Rounded gravel in a seamless bed. Keep the highest ellipsoid at each texel;
// the gradient gives each overlapping stone a sunlit rim and a shaded base.
export function gravelMap(n = 512) {
  const data = new Uint8Array(n * n * 4),
    elevation = new Float32Array(n * n);
  let seed = 711;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 9800; i++) {
    const x = rand() * n,
      y = rand() * n,
      rx = ((2.2 + rand() ** 3 * 14) * n) / 512,
      ry = rx * (0.46 + 0.52 * rand());
    const a = rand() * Math.PI,
      c = Math.cos(a),
      s = Math.sin(a);
    const value = rand() ** 2 * 0.5 + 0.085,
      warm = rand();
    for (let j = Math.floor(y - rx); j <= y + rx; j++)
      for (let k = Math.floor(x - rx); k <= x + rx; k++) {
        const u = ((k - x) * c + (j - y) * s) / rx,
          v = ((j - y) * c - (k - x) * s) / ry;
        const r = 1 - u * u - v * v;
        if (r < 0) continue;
        const index = ((j + n) % n) * n + ((k + n) % n);
        const h = Math.sqrt(r);
        if (elevation[index] >= h * ry) continue;
        elevation[index] = h * ry;
        const lambert = Math.max(
          0,
          (v * c + u * s) * 0.76 - (u * c - v * s) * 0.32 + h * 0.54,
        );
        const l =
          value *
          (0.42 + lambert * 0.77) *
          (0.39 + h * 0.64) *
          (0.85 + 0.3 * rand());
        data[index * 4] = Math.min(255, l * (196 + warm * 98));
        data[index * 4 + 1] = l * 213;
        data[index * 4 + 2] = l * (217 - 100 * warm);
        data[index * 4 + 3] = 255;
      }
  }
  const map = new T.DataTexture(data, n, n);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}
