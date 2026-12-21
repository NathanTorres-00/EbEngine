import { Vector3 } from "three/webgpu";
import {
  lensDefaults,
  motionDefaults,
  playbackClock,
  exposure,
  limits,
  curve,
  curves,
  rigs,
  clamp,
  focal,
  fov,
  lengthOf,
  sample,
  validateFilm,
  valleyFilm,
} from "../engine/cinema.js";
import "./cinema.css";

export function cinema({
  ctx,
  api,
  space,
  items,
  selected,
  redraw,
  field,
  button,
  details,
  div,
  el,
  notify,
  timeline,
}) {
  const { navigation: nav, camera, light } = ctx;
  const fresh = () => ({ lens: { ...lensDefaults }, shots: [] });
  let film = fresh(),
    position = 0,
    playing = false,
    last = null,
    loop = false,
    active = -1,
    mounted,
    track = 0,
    painted = -Infinity;
  const target = new Vector3(),
    guide = div(ctx.view, "guide15");
  const duration = () => lengthOf(film.shots);
  const start = (i) => lengthOf(film.shots.slice(0, i));
  const pose = () => nav.pose();
  const lens = () => film.lens;
  const capture = () => ({
    film: structuredClone(film),
    position,
    pose: pose(),
  });
  function stop() {
    playing = false;
    last = null;
    sync();
  }
  function restore(s) {
    stop();
    film = structuredClone(s.film);
    position = s.position;
    nav.write(s.pose);
    active = -1;
    resetNodes();
    if (film.shots.length) {
      const state = sample(film.shots, position);
      active = state.index;
      applyObjects(state.objects);
    }
    redraw();
  }
  function edit(fn) {
    if (ctx.busy()) return;
    stop();
    const before = capture();
    fn();
    try {
      validateFilm(film);
    } catch (e) {
      restore(before);
      notify(e.message);
      return;
    }
    const after = capture();
    api.transaction((k) => restore(k === "before" ? before : after));
    window.nativeEB?.dirty();
    redraw();
  }
  const transform = (o) => [...o.position, ...o.rotation, ...o.scale];
  function applyObjects(objects) {
    for (const [id, v] of Object.entries(objects)) {
      const n = space.nodes.get(+id);
      if (!n) continue;
      n.position.fromArray(v);
      n.rotation.set(...v.slice(3, 6));
      n.scale.fromArray(v, 6);
    }
  }
  function resetNodes() {
    for (const o of items()) applyObjects({ [o.id]: transform(o) });
  }
  function follow(l) {
    const node = space.nodes.get(l.tracking);
    if (!node) return l.focus;
    node.getWorldPosition(target);
    if (l.aim) camera.lookAt(target);
    return clamp(target.distanceTo(camera.position), 0.4, 500);
  }
  function seek(t, cut = false) {
    if (!film.shots.length) return;
    const previous = active;
    position = clamp(t, 0, duration());
    const result = sample(film.shots, position);
    if (cut || active !== result.index) ctx.invalidate();
    active = result.index;
    film.lens = result.lens;
    if (previous !== active) resetNodes();
    applyObjects(result.objects);
    nav.write(result.pose, true);
    if (
      !playing ||
      cut ||
      previous !== active ||
      Math.abs(position - painted) > 0.066
    ) {
      painted = position;
      sync();
    }
  }
  const motion = () => film.motion ?? motionDefaults;
  const tracked = () =>
    active >= 0 &&
    film.shots[active]?.keys.some(
      (k) => k.objects && Object.keys(k.objects).length,
    );
  function expose(fps, cache) {
    const l = lens();
    if (
      !l.enabled ||
      !motion().enabled ||
      !motion().strength ||
      !l.shutter ||
      !tracked()
    )
      return false;
    const pair = exposure(film.shots, position, l.shutter, fps);
    if (!pair) return false;
    const roots = Object.keys(pair.current)
      .map((id) => space.nodes.get(+id))
      .filter(Boolean);
    const saved = roots.map((n) => [
      ...n.position.toArray(),
      ...n.rotation.toArray().slice(0, 3),
      ...n.scale.toArray(),
    ]);
    try {
      applyObjects(pair.prior);
      for (const root of roots) {
        root.updateWorldMatrix(true, true);
        root.traverseVisible(cache);
      }
    } finally {
      roots.forEach((n, i) => {
        const v = saved[i];
        n.position.fromArray(v);
        n.rotation.set(...v.slice(3, 6));
        n.scale.fromArray(v, 6);
      });
      for (const root of roots) root.updateWorldMatrix(true, true);
    }
    return true;
  }
  const advance = playbackClock();
  function play() {
    if (playing) {
      stop();
      redraw();
      return;
    }
    if (!duration()) return notify("Add a shot first.");
    nav.stop();
    if (position >= duration()) position = 0;
    playing = true;
    last = null;
    seek(position, true);
  }
  function frame(t, exporting) {
    if (playing && !exporting) {
      if (document.querySelector("dialog[open]") || nav.active() || ctx.busy())
        stop();
      else {
        const next =
          position +
          advance(last === null ? null : t - last, film.stable !== false);
        last = t;
        if (next >= duration() && !loop) {
          seek(duration());
          stop();
          redraw();
        } else seek(next % duration());
      }
    }
    const l = lens();
    const show = l.enabled && !exporting ? l.guide : "Off";
    if (guide.dataset.mode !== show) guide.dataset.mode = show;
    if (l.enabled) {
      if (!exporting || !ctx.panning()) ctx.orient();
      const focus = follow(l);
      camera.rotateZ((l.roll * Math.PI) / 180);
      if (camera.fov !== fov(l)) {
        camera.fov = fov(l);
        camera.updateProjectionMatrix();
      }
      light.optics.value.set(l.mm, l.fstop, focus, (l.sensor * 9) / 16);
      light.motion.value = l.blur ? l.shutter / 360 : 0;
      light.defocus.value = Number(l.dof);
      light.lensSamples.value = exporting
        ? tracked() && motion().enabled
          ? 48
          : 16
        : film.previewSamples || 8;
      light.grade.value.set(
        (l.temperature - 6500) / 4000,
        l.saturation,
        l.contrast,
        l.exposure,
      );
    } else if (light.optics.value.x) {
      ctx.orient();
      camera.fov = pose()[5];
      camera.updateProjectionMatrix();
      light.lensSamples.value = 16;
      light.optics.value.x = 0;
      light.motion.value = 0;
      light.grade.value.set(0, 1, 1, 0);
    }
    return playing;
  }
  function key(at, existing) {
    const objects = structuredClone(existing?.objects || {});
    const o = items().find((o) => o.id === track);
    if (o) {
      // A scrubbed object can be between its authored transforms.
      const n = space.nodes.get(o.id);
      objects[o.id] = n
        ? [
            ...n.position.toArray(),
            ...n.rotation.toArray().slice(0, 3),
            ...n.scale.toArray(),
          ]
        : transform(o);
    }
    return {
      at,
      curve: existing?.curve || "Ease",
      pose: pose(),
      lens: { ...lens() },
      objects,
    };
  }
  function addShot() {
    edit(() => {
      const at = duration();
      film.shots.push({
        name: "Shot " + (film.shots.length + 1),
        duration: 4,
        rig: "Free",
        amount: 1,
        radius: 8,
        ease: "Ease",
        keys: [key(0)],
      });
      seek(at, true);
    });
  }
  function demo() {
    edit(() => {
      film.shots = valleyFilm();
      nav.stop();
      seek(0, true);
    });
  }
  function tour() {
    timeline();
    document.getElementById("filmTour")?.remove();
    const steps = [
      [
        "Start a sequence",
        "Choose Valley short to load four shots into an empty timeline, or use + Shot to capture your current view.",
        ".lane15,#demo15",
      ],
      [
        "Choose the lens",
        "Enable Physical lens in Camera. Try 24 mm for a wide view or 50 mm to isolate a subject. Lower the f-number for softer backgrounds.",
        "#inspect details",
      ],
      [
        "Pull focus",
        "Change Focus in metres or choose an object under Follow focus. Set a key, scrub ahead, then change focus and set another key.",
        "#key15",
      ],
      [
        "Shape the move",
        "Choose Dolly, Crane or Orbit. Set the distance or angle and adjust the curve. Select a diamond to retime a key.",
        "#drawer .cut15",
      ],
      [
        "Preview the cut",
        "Space plays or pauses. Drag the playhead to scrub. Use the arrows beside the rig controls to rearrange shots.",
        "#play15",
      ],
      [
        "Render the film",
        "Choose Export, MP4 and Timeline. The frame rate controls output cadence. Each shot keeps its own duration.",
        "#output",
      ],
    ];
    const panel = div(ctx.view, "filmTour");
    panel.id = "filmTour";
    let i = 0;
    function close() {
      document
        .querySelectorAll(".tourFocus")
        .forEach((n) => n.classList.remove("tourFocus"));
      panel.remove();
    }
    function show() {
      document
        .querySelectorAll(".tourFocus")
        .forEach((n) => n.classList.remove("tourFocus"));
      const [title, body, selector] = steps[i];
      document.querySelector(selector)?.classList.add("tourFocus");
      panel.replaceChildren();
      el("small", panel, "FILM GUIDE   /   0" + (i + 1) + " OF 06");
      el("h3", panel, title);
      el("p", panel, body);
      const row = div(panel, "cineRow");
      button(row, "Close", close);
      if (i)
        button(row, "Back", () => {
          i--;
          show();
        });
      button(
        row,
        i === steps.length - 1 ? "Done" : "Next",
        () => {
          if (++i === steps.length) close();
          else show();
        },
        "active",
      );
    }
    show();
  }
  const expanded = new Set();
  function props(parent) {
    const l = lens();
    const box = details(parent, "Cinema camera", l.enabled);
    function group(title) {
      const d = details(box, title, expanded.has(title));
      d.ontoggle = () => {
        if (d.isConnected) {
          if (d.open) expanded.add(title);
          else expanded.delete(title);
        }
      };
      return d;
    }
    function setting(p, k, label, options = "number") {
      const input = field(p, label, l[k], options, (v) =>
        edit(() => {
          if (limits[k]) v = clamp(+v, ...limits[k]);
          if (k === "enabled" && v)
            l.mm = clamp(focal(pose()[5], l.sensor), 10, 300);
          l[k] = k === "tracking" ? +v : v;
        }),
      );
      if (limits[k]) {
        input.value = +Number(l[k]).toFixed(2);
        [input.min, input.max] = limits[k];
        input.step = k === "mm" || k === "temperature" ? 1 : 0.1;
      }
    }
    setting(box, "enabled", "Physical lens", "checkbox");
    const shortcuts = div(box, "cineRow");
    button(shortcuts, "Open timeline", timeline);
    button(shortcuts, "Guide", tour);
    field(
      group("Playback"),
      "Stable quality",
      film.stable !== false,
      "checkbox",
      (v) => edit(() => (film.stable = v)),
    );
    if (!l.enabled) return;
    const row = div(box, "cineRow");
    for (const n of [18, 24, 35, 50, 85])
      button(
        row,
        n + "",
        () => edit(() => (l.mm = n)),
        Math.abs(l.mm - n) < 0.01 ? "active" : "",
      );
    setting(box, "mm", "Focal length · mm");
    setting(box, "fstop", "Aperture · f/");
    setting(box, "focus", "Focus · m");
    setting(box, "tracking", "Follow focus", [
      ["Manual", 0],
      ...items().map((o) => [o.name, o.id]),
    ]);
    setting(box, "aim", "Aim at subject", "checkbox");
    setting(box, "guide", "Guides", ["Off", "Thirds", "Scope"]);
    const opts = group("Sensor & shutter");
    setting(opts, "sensor", "Gate width · mm");
    field(
      opts,
      "Preview samples",
      film.previewSamples || 8,
      [4, 8, 12, 16],
      (v) => edit(() => (film.previewSamples = +v)),
    );
    setting(opts, "roll", "Roll · °");
    setting(opts, "dof", "Depth of field", "checkbox");
    setting(opts, "blur", "Camera blur", "checkbox");
    setting(opts, "shutter", "Shutter angle · °");
    const object = group("Object motion");
    for (const [key, title, max] of [
      ["enabled", "Object blur"],
      ["strength", "Strength", 3],
      ["radius", "Max span · px", 96],
    ]) {
      const input = field(
        object,
        title,
        motion()[key],
        max ? "number" : "checkbox",
        (v) =>
          edit(
            () =>
              (film.motion = {
                ...motion(),
                [key]: max ? clamp(v, key === "radius" ? 1 : 0, max) : v,
              }),
          ),
      );
      if (max) {
        input.min = key === "radius" ? 1 : 0;
        input.max = max;
        input.step = key === "radius" ? 1 : 0.1;
      }
    }
    const color = group("Color timing");
    setting(color, "temperature", "Warmth · K");
    setting(color, "exposure", "Compensation · EV");
    setting(color, "saturation", "Saturation");
    setting(color, "contrast", "Contrast");
    el(
      "p",
      box,
      "16:9 gate · " +
        fov(l).toFixed(1) +
        "° vertical. Lens effects use Photoreal.",
    );
  }
  function sync() {
    if (!mounted?.isConnected) return;
    const $ = (q) => mounted.querySelector(q);
    const playLabel = playing ? "Ⅱ Pause" : "▶ Play";
    if ($("#play15").textContent !== playLabel)
      $("#play15").textContent = playLabel;
    $("#tc15").textContent =
      position.toFixed(2) + " / " + duration().toFixed(2) + " s";
    if ($("#range15")) $("#range15").value = position;
    mounted.style.setProperty(
      "--head",
      (100 * position) / (duration() || 1) + "%",
    );
    for (const clip of mounted.querySelectorAll("[data-shot]"))
      clip.classList.toggle("current", +clip.dataset.shot === active);
  }
  function draw(parent) {
    const root = (mounted = div(parent, "sequence15"));
    const bar = div(root, "cineRow");
    button(bar, "|◀", () => {
      stop();
      seek(0, true);
      redraw();
    });
    button(bar, "Play", play).id = "play15";
    button(
      bar,
      "Loop",
      () => {
        loop = !loop;
        drawLoop();
      },
      loop ? "active" : "",
    );
    function drawLoop() {
      bar.children[2].classList.toggle("active", loop);
    }
    el("output", bar).id = "tc15";
    button(bar, "＋ Shot", addShot).id = "newShot15";
    if (!film.shots.length) {
      button(bar, "Valley short", demo, "active").id = "demo15";
      if (nav.bookmarks().length)
        button(bar, "From bookmarks", () =>
          edit(() => {
            const marks = nav.bookmarks();
            film.shots.push({
              name: "Bookmarks",
              duration: Math.min(120, Math.max(1, marks.length - 1) * 6),
              rig: "Free",
              amount: 0,
              radius: 8,
              ease: "Ease",
              keys: marks.map((m, i) => ({
                ...key(i / Math.max(1, marks.length - 1)),
                pose: m.pose,
                lens: { ...lensDefaults },
              })),
            });
            seek(0, true);
          }),
        );
      el(
        "p",
        root,
        "Add a shot from the current view or try the four-shot Valley short. Space plays the sequence.",
      );
      sync();
      return;
    }
    const { index, u } = sample(film.shots, position);
    active = index;
    const s = film.shots[index],
      base = start(index);
    const near = s.keys.find((k) => Math.abs(k.at - u) < 0.0001);
    button(
      bar,
      "◆ " + (near ? "Update" : "Key"),
      () =>
        edit(() => {
          const k = key(near?.at ?? u, near);
          // Author the base pose, removing the rig offset already in the view.
          const at = sample([s], u * s.duration).pose;
          const raw = sample([{ ...s, rig: "Free" }], u * s.duration).pose;
          for (const j of [0, 1, 2, 3]) k.pose[j] -= at[j] - raw[j];
          if (near) Object.assign(near, k);
          else s.keys.push(k);
          s.keys.sort((a, b) => a.at - b.at);
        }),
      "active",
    ).id = "key15";
    if (near && s.keys.length > 1)
      button(bar, "− Key", () =>
        edit(() => s.keys.splice(s.keys.indexOf(near), 1)),
      );
    const trackSelect = el("select", bar);
    trackSelect.title = "Capture object transforms together with camera keys";
    trackSelect.add(new Option("Camera", 0));
    for (const o of items())
      if (!["Scatter", "Sculpt"].includes(o.kind))
        trackSelect.add(new Option("+ " + o.name, o.id));
    trackSelect.value = track;
    trackSelect.onchange = () => (track = +trackSelect.value);
    const lane = div(root, "lane15");
    film.shots.forEach((shot, i) => {
      const clip = div(lane, "clip15");
      clip.style.flex = shot.duration;
      clip.dataset.shot = i;
      const jump = (t) => {
        stop();
        nav.stop();
        seek(t, true);
        redraw();
      };
      const name = button(clip, shot.name, () => jump(start(i)));
      name.title = shot.name + " · " + shot.duration + "s";
      for (const k of shot.keys) {
        const pin = button(
          clip,
          "◆",
          () =>
            jump(
              start(i) +
                k.at * shot.duration -
                (i < film.shots.length - 1 && k.at === 1 ? 0.000001 : 0),
            ),
          "key15",
        );
        pin.style.left = k.at * 100 + "%";
        pin.title =
          (start(i) + k.at * shot.duration).toFixed(2) + " s · " + k.curve;
      }
    });
    const cursor = el("input", root);
    cursor.type = "range";
    cursor.id = "range15";
    cursor.min = 0;
    cursor.max = duration();
    cursor.step = 0.001;
    cursor.setAttribute("aria-label", "Scrub film");
    cursor.oninput = () => {
      stop();
      nav.stop();
      seek(+cursor.value, true);
    };
    cursor.onchange = redraw;
    const row = div(root, "cineRow cut15");
    function input(obj, k, label, options, lo, hi) {
      const control = field(row, label, obj[k], options, (val) =>
        edit(() => {
          obj[k] = options === "number" ? clamp(val, lo, hi) : val;
          seek(base + u * s.duration, true);
        }),
      );
      if (options === "number") {
        control.min = lo;
        control.max = hi;
        control.step = 0.1;
      }
      return control;
    }
    input(s, "name", "Shot", "text").maxLength = 48;
    input(s, "duration", "sec", "number", 0.25, 120);
    if (near) {
      const time = field(
        row,
        "Key · s",
        +(near.at * s.duration).toFixed(3),
        "number",
        (v) =>
          edit(() => {
            const value = clamp(v / s.duration, 0, 1);
            if (
              s.keys.some((k) => k !== near && Math.abs(k.at - value) < 0.0001)
            )
              return notify("Another key already occupies that time.");
            near.at = value;
            s.keys.sort((a, b) => a.at - b.at);
            seek(
              base +
                value * s.duration -
                (value === 1 && index < film.shots.length - 1 ? 0.000001 : 0),
              true,
            );
          }),
      );
      time.step = 0.05;
      time.min = 0;
      time.max = s.duration;
    }
    const current = near || s.keys.findLast((k) => k.at < u) || s.keys[0];
    input(current, "curve", "Curve", curves);
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 48 24");
    svg.setAttribute("width", "48");
    svg.setAttribute("height", "24");
    const line = document.createElementNS(svg.namespaceURI, "polyline");
    line.setAttribute(
      "points",
      Array.from({ length: 25 }, (_, i) =>
        [i * 2, 22 - 20 * curve(i / 24, current.curve)].join(","),
      ).join(" "),
    );
    line.setAttribute("fill", "none");
    line.setAttribute("stroke", "#a5e1c1");
    svg.append(line);
    row.append(svg);
    input(s, "rig", "Rig", rigs);
    if (s.rig !== "Free") {
      input(s, "amount", s.rig === "Orbit" ? "°" : "m", "number", -360, 360);
      if (s.rig === "Orbit") input(s, "radius", "Radius", "number", 0.1, 500);
      input(s, "ease", "Rig curve", curves);
    }
    const move = (dir) =>
      edit(() => {
        film.shots.splice(index, 1);
        film.shots.splice(index + dir, 0, s);
        seek(start(index + dir), true);
      });
    if (index) button(row, "←", () => move(-1)).title = "Move shot earlier";
    if (index < film.shots.length - 1)
      button(row, "→", () => move(1)).title = "Move shot later";
    button(row, "Copy", () =>
      edit(() => {
        film.shots.splice(index + 1, 0, structuredClone(s));
        seek(start(index + 1), true);
      }),
    );
    button(row, "Delete", () =>
      edit(() => {
        film.shots.splice(index, 1);
        resetNodes();
        position = Math.min(base, duration());
        seek(position, true);
      }),
    );
    sync();
  }
  function exportPath() {
    const prior = capture();
    stop();
    return { seek: (u) => seek(u * duration()), restore: () => restore(prior) };
  }
  return {
    motion,
    expose,
    tracked,
    stable: () => playing && film.stable !== false,
    tour,
    frame,
    props,
    draw,
    play,
    stop,
    seek,
    demo,
    duration,
    exportPath,
    playing: () => playing,
    visible: () => mounted?.isConnected,
    snapshot: () => ({ ...film, playhead: position }),
    load: (v) => {
      stop();
      active = -1;
      track = 0;
      film = v ? structuredClone(validateFilm(v)) : fresh();
      position = clamp(
        Number.isFinite(v?.playhead) ? v.playhead : 0,
        0,
        duration(),
      );
    },
    restoreTracks() {
      if (duration()) {
        const state = sample(film.shots, position);
        active = state.index;
        applyObjects(state.objects);
      }
    },
    wheel: (dy) => {
      if (!lens().enabled) return false;
      lens().mm = clamp(lens().mm * Math.exp(-dy * 0.001), 10, 300);
      redraw();
      return true;
    },
  };
}
