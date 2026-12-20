import { CatmullRomCurve3, Vector3 as V } from "three/webgpu";

// Transport the previous ring frame along the limb so grain doesn't flip at bends.
export function sweep(
  points,
  start,
  end,
  sides,
  segments,
  phase,
  { limbs, axes, rings, faces },
) {
  const curve = new CatmullRomCurve3(points);
  let side = new V(1, 0, 0),
    distance = 0,
    prev;
  const wraps = Math.max(1, Math.round((start * 6.283) / 0.76));
  for (let k = 0; k <= segments; k++) {
    const t = k / segments,
      p = curve.getPoint(t),
      axis = curve.getTangent(t);
    if (prev) distance += p.distanceTo(prev);
    prev = p;
    if (Math.abs(side.dot(axis)) > 0.98) side.set(0, 0, 1);
    const up = axis.clone().cross(side).normalize();
    side = up.clone().cross(axis);
    const r = start + (end - start) * t;
    for (let i = 0; i <= sides; i++) {
      const a = (i * 2 * Math.PI) / sides,
        j = limbs.length / 3;
      const radius =
        r *
        (1 +
          0.085 * Math.sin(5 * a + phase + t) +
          0.044 * Math.cos(3 * a - phase - 2 * t));
      limbs.push(
        ...p
          .clone()
          .addScaledVector(side, radius * Math.cos(a))
          .addScaledVector(up, radius * Math.sin(a))
          .toArray(),
      );
      axes.push(...axis.toArray());
      rings.push(phase + (wraps * i) / sides, distance / 0.96);
      if (i < sides && k < segments) {
        const b = j + sides + 1;
        faces.push(j, j + 1, b, b, j + 1, b + 1);
      }
    }
  }
  return curve;
}

export function broadleaf(base, h, tint, detail, rand, spray, buffers) {
  const phase = rand() * 6.283;
  function offset(p, a, r, y) {
    return p.clone().add(new V(Math.cos(a) * r, y, Math.sin(a) * r));
  }
  const trunk = sweep(
    [
      base,
      offset(base, phase, 0.017 * h, 0.17 * h),
      offset(base, phase + 0.53, 0.04 * h, 0.33 * h),
      offset(base, phase - 0.33, 0.067 * h, 0.51 * h),
      offset(base, phase - 0.87, 0.1 * h, 0.75 * h),
    ],
    0.033 * h,
    0.005 * h,
    detail ? 18 : 9,
    14,
    phase,
    buffers,
  );
  for (let i = 0; i < 6; i++) {
    const a = phase + i * 1.047 + rand() * 0.39;
    sweep(
      [
        trunk.getPoint(0.27),
        offset(base, a, 0.036 * h, 0.055 * h),
        offset(base, a, 0.11 * h, -0.01 * h),
      ],
      0.016 * h,
      0.003 * h,
      6,
      5,
      a,
      buffers,
    );
  }
  function limb(p, a, len, r, rise, depth) {
    const bend = (rand() - 0.5) * 1.27;
    const mid = offset(p, a, len * 0.46, len * rise * 0.3);
    const tip = offset(mid, a + bend, len * 0.39, len * (rise * 0.7 + 0.13));
    const branch = sweep(
      [p, mid, tip],
      r,
      r * (depth ? 0.45 : 0.11),
      depth === 2 ? 9 : 5,
      depth === 2 ? 6 : 3,
      a,
      buffers,
    );
    if (depth) {
      for (let j = 0; j < 3; j++) {
        const f = j === 2 ? 1 : 0.33 + j * 0.31 + 0.15 * rand();
        limb(
          branch.getPoint(f),
          a + bend + (j === 2 ? 0 : (j ? 1 : -1) * (0.69 + rand() * 0.78)),
          len * (0.5 + rand() * 0.31),
          r * (j === 2 ? 0.5 : 0.42),
          0.29 + rand() * 0.86,
          depth - 1,
        );
      }
    } else {
      const shade = Math.max(
        0.25,
        (tip.y - base.y - 0.45 * (tip.z - base.z)) / h,
      );
      for (let j = 0; j < 2; j++) {
        const end = offset(
          tip,
          a + (j ? 1 : -1),
          h * 0.054,
          h * (rand() * 0.07 - 0.018),
        );
        sweep([mid, tip, end], r * 0.53, r * 0.08, 3, 2, a, buffers);
        spray(end, h * (0.053 + rand() * 0.047), detail ? 83 : 23, tint, shade);
      }
    }
  }
  for (let i = 0; i < 10; i++) {
    const f = 0.35 + 0.065 * i + rand() * 0.043;
    limb(
      trunk.getPoint(f),
      phase + i * 2.4 + rand() * 0.45,
      h * (0.19 + rand() * 0.11) * (1.28 - 0.67 * f),
      h * (0.017 - 0.008 * f),
      0.035 + rand() * 0.43 + 0.39 * f,
      2,
    );
  }
}
