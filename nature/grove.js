// Draw branching alder crowns from back to front, with shaded leaf clusters.
export function alder(c, rng, index) {
  const spread = 0.65 + rng() * 0.26;
  function limb(x, y, len, a, depth) {
    const endX = x + len * Math.sin(a) * spread,
      endY = y - len * Math.cos(a);
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(
      (x + endX) / 2 + len * 0.084,
      (y + endY) / 2,
      endX,
      endY,
    );
    c.lineWidth = 0.6 + Math.pow(depth, 1.7) * 0.55;
    c.strokeStyle = "#433b2e";
    c.stroke();
    if (depth > 0) {
      const bend = 0.28 + rng() * 0.48;
      for (const dir of [-1, 0, 1])
        limb(
          endX,
          endY,
          len * (0.56 + 0.24 * rng()),
          a * 0.74 + dir * bend + rng() * 0.26 - 0.13,
          depth - 1,
        );
      return;
    }
    const r = 14 + rng() * 26;
    const light = Math.max(0.1, 0.96 - endY / 670 - endX / 1150 + rng() * 0.44);
    for (let j = 0; j < 175; j++) {
      const u = rng() * 2 - 1,
        v = rng() * 2 - 1;
      if (u * u + v * v > 1) continue;
      const f = Math.max(
        0.05,
        Math.min(1, light - 0.26 * u - 0.38 * v + 0.42 * rng() - 0.26),
      );
      c.fillStyle =
        "rgb(" +
        [16 + f * (index === 6 ? 172 : 125), 31 + f * 129, 23 + f * 37]
          .map(Math.round)
          .join(",") +
        ")";
      c.beginPath();
      c.ellipse(
        endX + u * r,
        endY + v * r * 0.78,
        1.3 + rng() * 3.3,
        1 + rng() * 1.7,
        rng() * 3,
        0,
        6.284,
      );
      c.fill();
    }
  }
  c.beginPath();
  c.rect(4, 4, 504, 508);
  c.clip();
  limb(256, 509, 123, -0.06, 5);
  limb(255, 443, 97, 0.73, 4);
  limb(254, 421, 100, -0.76, 4);
}
