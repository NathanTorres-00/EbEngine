// Distances are metres. Film gate and focal length are millimetres.
export const lensDefaults = {
  enabled: false,
  sensor: 36,
  mm: 24,
  fstop: 4,
  focus: 10,
  tracking: 0,
  aim: false,
  roll: 0,
  shutter: 180,
  blur: true,
  dof: true,
  temperature: 6500,
  saturation: 1,
  contrast: 1,
  exposure: 0,
  guide: "Off",
};
export const limits = {
  sensor: [8, 70],
  mm: [10, 300],
  fstop: [1, 32],
  focus: [0.4, 500],
  roll: [-180, 180],
  shutter: [0, 360],
  temperature: [2500, 10000],
  saturation: [0, 2],
  contrast: [0.5, 1.5],
  exposure: [-3, 3],
};
export const curves = ["Linear", "Ease", "Ease in", "Ease out", "Hold"];
export const rigs = ["Free", "Dolly", "Crane", "Orbit"];
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const fov = ({ sensor, mm }) =>
  (360 / Math.PI) * Math.atan((sensor * 9) / 32 / mm);
export const focal = (v, sensor) =>
  (sensor * 9) / 32 / Math.tan((v * Math.PI) / 360);
export function curve(t, mode) {
  t = clamp(t, 0, 1);
  return mode === "Hold"
    ? Number(t === 1)
    : mode === "Ease"
      ? t * t * (3 - 2 * t)
      : mode === "Ease in"
        ? t * t
        : mode === "Ease out"
          ? t * (2 - t)
          : t;
}
const mix = (x, y, t) => x + (y - x) * t;
const angle = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
export const lengthOf = (shots) => shots.reduce((s, c) => s + c.duration, 0);
export function sample(shots, time) {
  let index = 0;
  while (index < shots.length - 1 && time >= shots[index].duration)
    time -= shots[index++].duration;
  const shot = shots[index],
    keys = shot.keys,
    u = clamp(time / shot.duration, 0, 1);
  let i = 0;
  while (i < keys.length - 1 && keys[i + 1].at <= u) i++;
  const a = keys[i],
    b = keys[i + 1] || a,
    t = b === a ? 0 : curve((u - a.at) / (b.at - a.at), a.curve);
  const pose = a.pose.map((x, j) => (j === 3 ? angle : mix)(x, b.pose[j], t));
  const lens = { ...a.lens };
  for (const k of Object.keys(limits)) lens[k] = mix(a.lens[k], b.lens[k], t);
  const travel = curve(u, shot.ease) * shot.amount;
  if (shot.rig === "Dolly") {
    pose[0] += Math.sin(pose[3]) * travel;
    pose[2] -= Math.cos(pose[3]) * travel;
  }
  if (shot.rig === "Crane") pose[1] += travel;
  if (shot.rig === "Orbit") {
    const yaw = pose[3],
      next = yaw + (travel * Math.PI) / 180;
    pose[0] += shot.radius * (Math.sin(yaw) - Math.sin(next));
    pose[2] += shot.radius * (Math.cos(next) - Math.cos(yaw));
    pose[3] = next;
  }
  const objects = {};
  for (const key of keys)
    for (const id of Object.keys(key.objects || {})) {
      if (id in objects) continue;
      const track = keys.filter((k) => k.objects?.[id]);
      const left = track.findLast((k) => k.at <= u) || track[0],
        right = track.find((k) => k.at >= u) || track.at(-1);
      const w =
        left === right
          ? 0
          : curve((u - left.at) / (right.at - left.at), left.curve);
      objects[id] = left.objects[id].map((v, j) =>
        mix(v, right.objects[id][j], w),
      );
    }
  return { index, u, pose, lens, objects };
}
export const motionDefaults = { enabled: true, strength: 1, radius: 36 };
export function exposure(shots, time, shutter, fps) {
  const current = sample(shots, time);
  const prior = sample(shots, Math.max(0, time - shutter / (360 * fps)));
  if (current.index !== prior.index) return null;
  const shot = shots[current.index];
  const local = current.u * shot.duration;
  if (
    shot.keys.some(
      (k, i) =>
        i &&
        shot.keys[i - 1].curve === "Hold" &&
        k.at * shot.duration > prior.u * shot.duration &&
        k.at * shot.duration <= local,
    )
  )
    return null;
  return { prior: prior.objects, current: current.objects };
}
export function validateFilm(f) {
  const valid = (v) => Array.isArray(v) && v.every(Number.isFinite);
  const checkLens = (l) =>
    l &&
    Object.entries(limits).every(
      ([k, [lo, hi]]) => Number.isFinite(l[k]) && l[k] >= lo && l[k] <= hi,
    ) &&
    ["enabled", "aim", "blur", "dof"].every((k) => typeof l[k] === "boolean") &&
    Number.isSafeInteger(l.tracking) &&
    ["Off", "Thirds", "Scope"].includes(l.guide);
  if (
    (f?.stable !== undefined && typeof f.stable !== "boolean") ||
    (f?.motion !== undefined &&
      (!f.motion ||
        typeof f.motion.enabled !== "boolean" ||
        !Number.isFinite(f.motion.strength) ||
        f.motion.strength < 0 ||
        f.motion.strength > 3 ||
        !Number.isFinite(f.motion.radius) ||
        f.motion.radius < 1 ||
        f.motion.radius > 96)) ||
    (f?.previewSamples !== undefined &&
      ![4, 8, 12, 16].includes(f.previewSamples)) ||
    !checkLens(f?.lens) ||
    !Array.isArray(f.shots) ||
    f.shots.length > 256 ||
    !f.shots.every(
      (s) =>
        typeof s.name === "string" &&
        Number.isFinite(s.duration) &&
        s.duration >= 0.25 &&
        s.duration <= 120 &&
        rigs.includes(s.rig) &&
        curves.includes(s.ease) &&
        Number.isFinite(s.amount) &&
        Math.abs(s.amount) <= 360 &&
        Number.isFinite(s.radius) &&
        s.radius >= 0.1 &&
        s.radius <= 500 &&
        Array.isArray(s.keys) &&
        s.keys.length > 0 &&
        s.keys.length <= 500 &&
        s.keys.every(
          (k, i) =>
            checkLens(k.lens) &&
            curves.includes(k.curve) &&
            valid(k.pose) &&
            k.pose.length === 8 &&
            k.pose[5] > 0 &&
            k.pose[5] < 180 &&
            Number.isFinite(k.at) &&
            k.at >= 0 &&
            k.at <= 1 &&
            (!i || s.keys[i - 1].at < k.at) &&
            Object.entries(k.objects || {}).every(
              ([id, v]) => /^\d+$/.test(id) && valid(v) && v.length === 9,
            ),
        ),
    )
  )
    throw Error("Invalid film or keyframe");
  return f;
}
export function valleyFilm() {
  const shot = (name, rig, amount, a, b, mm, focus, end, stop = 5.6) => ({
    name,
    rig,
    amount,
    radius: 12,
    duration: 4,
    ease: "Linear",
    keys: [a, b].map(([x, y, z, yaw, pitch], i) => ({
      at: i,
      curve: "Ease",
      pose: [x, y, z, yaw, pitch, 48, 3, 10],
      lens: {
        ...lensDefaults,
        enabled: true,
        mm,
        fstop: stop,
        temperature: 6900,
        contrast: 1.04,
        focus: i ? end : focus,
      },
      objects: {},
    })),
  });
  return [
    shot(
      "First light",
      "Crane",
      0.85,
      [0, 4.2, 0, -0.045, 7],
      [0, 4.2, 0, 0.04, 5],
      23,
      25,
      45,
    ),
    shot(
      "Wildflowers",
      "Dolly",
      0.5,
      [-8.43, 1.28, -20.3, 0.33, -6],
      [-8.43, 1.28, -20.3, 0.22, 1],
      32,
      1.8,
      24,
      2.8,
    ),
    shot(
      "Waterline",
      "Free",
      0,
      [-1.45, 1.32, -20, 0.44, -17],
      [-0.65, 1.48, -21, 0.32, -8],
      24,
      4,
      14,
    ),
    shot(
      "The valley",
      "Orbit",
      6,
      [-7, 2.4, -34, 0.48, 4],
      [-7, 2.4, -34, 0.48, 10],
      23,
      18,
      50,
    ),
  ];
}

// Keep temporary scheduler pauses from turning into a camera teleport.
// Drain at most 10% extra time per preview frame. Never used for export.
export function playbackClock() {
  let debt = 0,
    slow = 0;
  return (ms, stable = true) => {
    if (ms === null) {
      debt = slow = 0;
      return 0;
    }
    const elapsed = clamp(ms, 0, 100);
    if (!stable) {
      debt = slow = 0;
      return elapsed / 1000;
    }
    slow = elapsed > 25 ? slow + 1 : 0;
    const step = Math.min(
      slow >= 3 ? 100 : 25,
      elapsed + Math.min(debt, elapsed * 0.1),
    );
    debt = clamp(debt + elapsed - step, 0, 100);
    return step / 1000;
  };
}
