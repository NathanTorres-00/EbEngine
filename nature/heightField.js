export function heightField(ground, trees, N = 384) {
  const field = new Float32Array(N * N * 2);
  const pitch = 128 / N;
  for (let i = 0; i < N * N; i++) {
    const y = ground(
      ((i % N) + 0.5) * pitch - 64,
      (Math.floor(i / N) + 0.5) * pitch,
    );
    field[2 * i] = field[2 * i + 1] = y;
  }
  for (const [x, y, d, h, broad] of trees) {
    const radius = h * (broad ? 0.39 : 0.17);
    const cx = (x + 64) / pitch - 0.5,
      cy = d / pitch - 0.5,
      r = radius / pitch;
    for (
      let j = Math.max(0, Math.ceil(cy - r));
      j <= Math.min(N - 1, cy + r);
      j++
    )
      for (
        let i = Math.max(0, Math.ceil(cx - r));
        i <= Math.min(N - 1, cx + r);
        i++
      ) {
        const k = ((cx - i) ** 2 + (cy - j) ** 2) / r ** 2;
        if (k > 1) continue;
        const index = 2 * (j * N + i) + 1;
        field[index] = Math.max(
          field[index],
          y +
            h *
              (broad
                ? 0.69 + 0.31 * Math.sqrt(1 - k)
                : 1 - 0.75 * Math.sqrt(k)),
        );
      }
  }
  return field;
}
