// Distribute talus to downhill neighbors, then route rainfall in descending
// height order. Both endpoints are baked once and mixed on the GPU.
export function erode(y, width, iterations = 5) {
  const n = y.length,
    surface = Float32Array.from(y),
    delta = new Float32Array(n);
  const directions = [1, -1, width, -width];
  for (let pass = 0; pass < iterations; pass++) {
    delta.fill(0);
    for (let k = width; k < n - width; k++) {
      if (k % width === 0 || k % width === width - 1) continue;
      for (const offset of directions) {
        const q = k + offset;
        const amount = Math.max(0, surface[k] - surface[q] - 1.2) * 0.115;
        delta[k] -= amount;
        delta[q] += amount;
      }
    }
    for (let i = 0; i < n; i++) surface[i] += delta[i];
  }
  const order = Uint32Array.from(surface, (_, i) => i).sort(
    (a, b) => surface[b] - surface[a],
  );
  const flow = new Float32Array(n).fill(1);
  for (const k of order) {
    if (k < width || k >= n - width || !((k + 1) % width) || !(k % width))
      continue;
    let next = k;
    for (const d of directions)
      if (surface[k + d] < surface[next]) next = k + d;
    if (next !== k) flow[next] += flow[k];
  }
  for (let k = 0; k < n; k++)
    surface[k] -=
      Math.min(4, Math.log(flow[k]) * 0.72) *
      Math.min(1, Math.max(surface[k] / 12, 0));
  return surface;
}
export function solar(hour) {
  const angle = ((hour - 12) * Math.PI) / 12;
  const h = 0.47 * Math.cos(angle),
    a = angle * 0.97;
  return [Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h)];
}
