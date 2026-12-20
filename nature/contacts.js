import {
  DataTexture,
  RedFormat,
  LinearFilter,
  LinearMipmapLinearFilter,
} from "three/webgpu";

// Static near-field shadow footprints. Distances are in valley world units.
// The sun is fixed at (-.86,1,-2.1). Store occlusion rather than brightness.
export function groundContacts(size = 2048) {
  const data = new Uint8Array(size * size),
    scale = size / 64;
  const map = new DataTexture(data, size, size, RedFormat);
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  function stamp(x, d, r, height, opacity) {
    const length = Math.max(1, height * scale * 2.27),
      radius = Math.max(1.4, r * scale);
    const cx = (x + 32) * scale,
      cy = d * scale;
    for (
      let j = Math.max(0, Math.floor(cy - radius - length));
      j < Math.min(size, cy + radius);
      j++
    ) {
      for (
        let i = Math.max(0, Math.floor(cx - radius));
        i < Math.min(size, cx + radius + length * 0.38);
        i++
      ) {
        const u = i + 0.5 - cx,
          v = j + 0.5 - cy;
        const t = Math.max(0, Math.min(length, u * 0.379 - v * 0.925));
        const falloff = Math.max(
          0,
          1 - ((u - 0.379 * t) ** 2 + (v + 0.925 * t) ** 2) / (radius * radius),
        );
        const id = j * size + i;
        data[id] +=
          (255 - data[id]) * opacity * falloff * (1 - (0.85 * t) / length);
      }
    }
  }
  return { stamp, map };
}
