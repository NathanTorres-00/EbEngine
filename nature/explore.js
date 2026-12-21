export const travel = {
  pace: ["Walk speed · m/s", 2, 0.5, 6, 0.25],
  sprint: ["Run multiplier", 2.5, 1, 4, 0.25],
  airSpeed: ["Fly speed · m/s", 12, 1, 60, 1],
  acceleration: ["Acceleration", 9, 1, 25, 1],
  eyeLevel: ["Eye height · m", 1.6, 0.45, 2.1, 0.05],
  collide: ["Terrain collision", 1, 0, 1, 1],
  gait: ["Head motion", 0.2],
  sensitivity: ["Look sensitivity", 1, 0.1, 3, 0.1],
  orbitRadius: ["Orbit radius · m", 6, 1, 60, 0.5],
  transition: ["Bookmark blend · s", 1.5, 0, 6, 0.25],
  segment: ["Shot duration · s", 6, 1, 30, 0.5],
  ease: ["Camera easing", 0.8],
  trackPoint: ["Track orbit target", 0, 0, 1, 1],
  loopPath: ["Loop path", 0, 0, 1, 1],
  focusAt: ["Focus distance · m", 10, 1, 60, 0.5],
};
export const interaction = {
  grassPress: ["Grass bending", 0.9],
  plantPress: ["Plant bending", 0.6],
  recovery: ["Trail persistence · s", 5, 0, 15, 0.5],
  footsteps: ["Footstep ripples", 0.6],
  wading: ["Wading drag", 0.5],
  waterline: ["Waterline blend", 0.8],
  driftLeaves: ["Floating leaves", 0.7],
  driftRate: ["Leaf drift", 1, 0, 2, 0.1],
  localWind: ["Local gusts", 0.6],
  windAngle: ["Wind bearing °", 15, -180, 180, 5],
  farTrees: ["Upland trees", 0.8],
  streamGrass: ["Streamed grass", 0.8],
  worldSize: ["Valley span · m", 250, 250, 1000, 250],
};
export const exploreDefaults = Object.fromEntries(
  Object.entries({ ...travel, ...interaction }).map(([k, [, v]]) => [k, v]),
);
export const exploreParams = [travel, interaction].flatMap((g, i) =>
  Object.entries(g).map(([k, [label, , min = 0, max = 1, step = 0.05]]) => [
    k,
    label,
    min,
    max,
    step,
    i ? "effects09" : "travel09",
  ]),
);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export function bounds(size) {
  return [
    -size / 2,
    size / 2,
    -Math.min(160, size / 2),
    size - Math.min(160, size / 2),
  ];
}
export function blendPose(a, b, t, ease) {
  const u = t + ease * (t * t * (3 - 2 * t) - t);
  return a.map(
    (v, i) =>
      v +
      (i === 3
        ? Math.atan2(Math.sin(b[i] - v), Math.cos(b[i] - v))
        : b[i] - v) *
        u,
  );
}
export function explore({
  canvas,
  state: s,
  light,
  read,
  write,
  expand,
  blocked,
}) {
  const $ = (id) => document.getElementById(id),
    mode = $("motion"),
    keys = new Set(),
    velocity = [0, 0, 0];
  let pivot,
    clock = 0,
    last = 0,
    step = 0,
    bob = 0,
    path = null,
    marks = [],
    status = 0;
  const storage = "eb.valley.bookmarks.09";
  try {
    const saved = JSON.parse(localStorage.getItem(storage));
    if (Array.isArray(saved))
      marks = saved.filter(
        (m) =>
          typeof m.name === "string" &&
          Array.isArray(m.pose) &&
          m.pose.length === 8 &&
          m.pose.every(Number.isFinite),
      );
  } catch {}
  const clear = () => {
    keys.clear();
    step = 0;
    velocity.fill(0);
    bob = 0;
  };
  function stop() {
    clear();
    path = null;
    mode.value = "still";
    $("explore").textContent = "Explore";
    $("motionInfo").textContent = "";
    $("motionInfo").hidden = true;
  }
  const pick = $("marks");
  function refresh(save = false) {
    pick.replaceChildren(...marks.map(({ name }, i) => new Option(name, i)));
    if (marks.length) pick.selectedIndex = marks.length - 1;
    $("recall").disabled = $("forget").disabled = !marks.length;
    if (save)
      try {
        localStorage.setItem(storage, JSON.stringify(marks));
      } catch {
        $("markName").placeholder = "Session only";
      }
  }
  refresh();
  $("saveMark").onclick = () => {
    marks.push({
      name: $("markName").value.trim() || "View " + (marks.length + 1),
      pose: read(),
    });
    $("markName").value = "";
    refresh(true);
  };
  $("forget").onclick = () => {
    marks.splice(pick.selectedIndex, 1);
    refresh(true);
  };
  const target = (p) => {
    const a = (p[4] * Math.PI) / 180,
      d = s.orbitRadius;
    return [
      p[0] + Math.sin(p[3]) * Math.cos(a) * d,
      p[1] + Math.sin(a) * d,
      p[2] - Math.cos(p[3]) * Math.cos(a) * d,
    ];
  };
  const play = (poses, duration, repeat) => {
    for (const [x, , z] of poses) {
      const size = [250, 500, 750, 1000].find(
        (k) => Math.abs(x) <= k / 2 && z <= bounds(k)[3] && z >= bounds(k)[2],
      );
      if (size > s.worldSize) expand(size);
    }
    clear();
    mode.value = "cinema";
    $("explore").textContent = "Stop";
    clock = 0;
    path = { poses, duration, repeat };
  };
  $("recall").onclick = () =>
    play([read(), marks[pick.selectedIndex].pose], s.transition, false);
  const shots = () =>
    marks.length >= 2
      ? marks.map((m) => m.pose)
      : [
          [0, 4.7, 0, 0, 10.8, 48, 3, 10],
          [-6, 3, -13, 0.22, 2, 52, 1.5, 7],
          [-1.45, 1.17, -20, 0.44, -21, 47, 0, 3],
          [2.8, 1, -23, 0.15, 4, 55, 1, 6],
        ];

  function samplePath(poses, u, point) {
    const n = poses.length - 1;
    const i = Math.min(n - 1, Math.floor(u));
    const sample = blendPose(poses[i], poses[i + 1], u - i, s.ease);
    if (s.trackPoint && point) {
      const x = point[0] - sample[0],
        z = point[2] - sample[2];
      sample[3] = Math.atan2(x, -z);
      sample[4] =
        (Math.atan2(point[1] - sample[1], Math.hypot(x, z)) * 180) / Math.PI;
      sample[7] = Math.hypot(x, z, point[1] - sample[1]);
    }

    if (s.collide)
      sample[1] = Math.max(
        light.floorAt(sample[0], sample[2]) + 0.12,
        sample[1],
      );
    return sample;
  }
  function exportPath() {
    const restore = read(),
      frames = shots(),
      point = pivot || target(restore);
    return {
      seek: (t) => write(samplePath(frames, t * (frames.length - 1), point)),
      restore: () => write(restore),
    };
  }
  function enter() {
    clear();
    path = null;
    if (mode.value === "still") return stop();
    if (mode.value === "orbit") pivot = target(read());
    if (mode.value === "cinema") {
      if (s.trackPoint && !pivot) pivot = target(read());
      const frames = shots();
      if (read().some((x, i) => x !== frames[0][i])) frames.unshift(read());
      play(frames, s.segment, true);
    }
    $("explore").textContent = "Stop";
    canvas.focus({ preventScroll: true });
  }
  mode.onchange = enter;
  $("tour").onclick = () => {
    mode.value = "cinema";
    enter();
  };
  $("explore").onclick = () => {
    if (mode.value === "still") {
      mode.value = "walk";
      enter();
    } else stop();
  };
  canvas.tabIndex = 0;
  const active = () => mode.value !== "still";
  window.addEventListener("keydown", (e) => {
    if (
      !active() ||
      blocked() ||
      document.querySelector("dialog[open]") ||
      e.metaKey ||
      e.altKey ||
      e.ctrlKey ||
      e.target.closest?.("input,textarea,select,[contenteditable]")
    )
      return;
    if (e.code === "Escape") {
      stop();
      return;
    }
    if (!/^(Key[WASDQE]|ShiftLeft|ShiftRight)$/.test(e.code)) return;
    e.preventDefault();
    keys.add(e.code);
  });
  window.addEventListener("keyup", (e) => keys.delete(e.code));
  window.addEventListener("blur", clear);
  document.addEventListener("visibilitychange", clear);
  const axis = (a, b) =>
    Number(keys.has("Key" + a)) - Number(keys.has("Key" + b));
  function update(t) {
    const dt = Math.min(0.05, Math.max(0, (t - last) / 1000));
    last = t;
    if (!active()) return false;
    if (blocked() || document.querySelector("dialog[open]")) {
      clear();
      return false;
    }
    const old = read(),
      p = old.slice(),
      m = mode.value;
    let wet = false,
      done = false;
    if (path) {
      clock += dt;
      const { poses, duration, repeat } = path,
        n = poses.length - 1;
      let u = duration ? clock / duration : n;
      if (u >= n && repeat && s.loopPath) {
        clock = 0;
        path.poses = [poses[n], ...poses.slice(1)];
        return true;
      }
      u = Math.min(n, u);
      const sample = samplePath(poses, u, repeat ? pivot : null);
      p.splice(0, 8, ...sample);
      done = u === n;
    } else if (m === "orbit") {
      p[3] += axis("D", "A") * dt;
      p[4] = clamp(p[4] + axis("W", "S") * dt * 30, -63, 70);
      const at = target(p);
      for (let i = 0; i < 3; i++) p[i] += pivot[i] - at[i];
    } else {
      const walk = m === "walk",
        r = axis("D", "A"),
        f = axis("W", "S"),
        v = walk ? 0 : axis("E", "Q");
      const a = p[3],
        b = walk ? 0 : (p[4] * Math.PI) / 180;
      const speed =
        ((walk ? s.pace : s.airSpeed) *
          (keys.has("ShiftLeft") || keys.has("ShiftRight") ? s.sprint : 1)) /
        Math.max(1, Math.hypot(r, f, v));
      const dir = [
        r * Math.cos(a) + f * Math.sin(a) * Math.cos(b),
        v + f * Math.sin(b),
        r * Math.sin(a) - f * Math.cos(a) * Math.cos(b),
      ];
      const drag =
        walk && light.floorAt(p[0], p[2]) < 0 ? 1 - s.wading * 0.8 : 1;
      for (let i = 0; i < 3; i++) {
        velocity[i] +=
          (dir[i] * speed * drag - velocity[i]) *
          (1 - Math.exp(-dt * s.acceleration));
        if (Math.abs(velocity[i]) < 0.001) velocity[i] = 0;
        p[i] += velocity[i] * dt;
      }
    }
    const [left, right, front, back] = bounds(s.worldSize);
    p[0] = clamp(p[0], left, right);
    p[2] = clamp(p[2], front, back);
    const y = light.floorAt(p[0], p[2]);
    if (m === "walk") {
      wet = y < 0;
      const distance = Math.hypot(p[0] - old[0], p[2] - old[2]);
      step += distance;
      bob += distance * 8;
      if (distance > 0.0001 && !wet && s.collide)
        light.press(p[0], p[2], t / 1000);
      if (step > 0.72) {
        step %= 0.72;
        if (wet && s.footsteps) light.splashAt(p[0], p[2], s.footsteps);
      }
      if (s.collide) {
        const eye =
          y +
          s.eyeLevel +
          Math.sin(bob) *
            s.gait *
            0.06 *
            Math.min(1, distance / Math.max(dt, 0.001));
        p[1] = Math.max(
          y + 0.26,
          old[1] + (eye - old[1]) * (1 - Math.exp(-dt * 15)),
        );
        if (Math.abs(p[1] - eye) < 0.0001) p[1] = eye;
      }
    } else if (s.collide) p[1] = Math.max(y + 0.12, p[1]);
    p[1] = Math.min(250, p[1]);
    const moved = p.some((x, i) => Math.abs(x - old[i]) > 1e-7);
    if (moved) write(p);
    if (t > status) {
      status = t + 130;
      const info = $("motionInfo");
      info.hidden = false;
      info.textContent =
        (wet ? "Wading" : mode.selectedOptions[0].textContent) +
        "   ·   " +
        p
          .slice(0, 3)
          .map((v) => v.toFixed(1))
          .join("  ") +
        " m   ·   Esc to stop";
    }
    if (done) stop();
    return moved;
  }
  return {
    exportPath,
    bookmarks: () => structuredClone(marks),
    replaceBookmarks: (list) => {
      marks = structuredClone(list);
      refresh();
    },
    update,
    stop,
    active,
    pose: read,
    write,
    mode: () => mode.value,
  };
}
