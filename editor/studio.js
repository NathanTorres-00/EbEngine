import { cinema } from "./cinema.js";
import { validateFilm } from "../engine/cinema.js";
import { director } from "./director.js";
import * as T from "three/webgpu";
import shell from "./shell.html?raw";
import "./studio.css";
import { world, lights } from "./world.js";
import { defaults, item, descendants, validate, channel } from "./model.js";
import { library, ingest } from "./assets.js";
import { download } from "../output.js";
const $ = (id) => document.getElementById(id);
const groups = {
  World: "hour sun wind density bounce ev",
  Sky: "density cloudSize skyBlue weather cloudBounce silver fogBank haze atmosphere cover",
  Terrain:
    "displacement micro pbr rough scanned wet texture erosion strata snowpack soilOcclusion cliffs footprint contact",
  River:
    "flow mirrorRough reflection caustic trace tracedGloss glossSteps wakes waveHeight foam sediment splash drops opticalDepth waterScatter waterBelow flowOnly footsteps wading waterline driftLeaves driftRate",
  Lighting:
    "sun hour bounce ssgi mist ev rays layers feedback bleed skylight leak converge spatialGI traceRadius thickness backs giSteps giHistory giOnly steps softMask canopy moving",
  Trees:
    "foliage specimens branching bark willow leafDetail leafNormals leafVeil transmission subsurface patina farTrees roots litter",
  Meadow:
    "blades plants bladeLight senescence lupines daisies ferns reeds grassPress plantPress recovery streamGrass habitat",
  Wind: "wind gusts localWind windAngle",
  Camera: "tilt blur focusAt history film knee ev",
};
const icons = {
  World: "M2 17 8 6l5 8 3-5 6 10H2z",
  Sky: "M6 18a4 4 0 1 1 0-8 6 6 0 0 1 12 1 3.5 3.5 0 1 1 0 7H6",
  Terrain: "M2 10 12 4l10 6-10 6zM2 14l10 6 10-6",
  River: "M2 8q3-3 6 0t6 0 7 0M2 13q3-3 6 0t6 0 7 0M2 18q3-3 6 0t6 0 7 0",
  Lighting:
    "M12 1v4m0 14v4M1 12h4m14 0h4M4 4l3 3m10 10 3 3M4 20l3-3M17 7l3-3M12 7a5 5 0 1 0 .01 0",
  Trees: "M12 2 6 11h3l-5 7h16l-5-7h3zM12 18v5",
  Meadow: "M4 4q16 0 16 16Q4 20 4 4ZM9 9l12 12",
  Wind: "M2 9h11a3 3 0 1 0-3-3M2 13h17a2 2 0 1 0-2-2M4 17h9a2 2 0 1 1-2 2",
  Camera: "M3 6h12v12H3zM15 10l6-3v10l-6-3",
  Box: "M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5m-9 5v10",
};
const el = (tag, parent, text, cls) => {
  const n = document.createElement(tag);
  if (text != null) n.textContent = text;
  if (cls) n.className = cls;
  parent.append(n);
  return n;
};
const div = (p, c) => el("div", p, null, c);
const button = (p, text, fn, cls) => {
  const b = el("button", p, text, cls);
  b.onclick = fn;
  return b;
};
const details = (p, title, open = false) => {
  const node = el("details", p);
  node.open = open;
  el("summary", node, title);
  return node;
};
function field(p, label, value, options, change) {
  const row = el("label", p, label, "prop");
  const list = Array.isArray(options);
  const input = el(list ? "select" : "input", row);
  if (list)
    for (const choice of options)
      input.add(
        new Option(...(Array.isArray(choice) ? choice : [choice, choice])),
      );
  else input.type = options || "text";
  if (options === "checkbox") input.checked = value;
  else input.value = value;
  if (options === "number") input.step = "any";
  input.onchange = () =>
    change(
      options === "checkbox"
        ? input.checked
        : options === "number"
          ? +input.value
          : input.value,
    );
  return input;
}
const clone = structuredClone;
export function studio(ctx) {
  const { renderer, navigation, view, scene } = ctx,
    canvas = renderer.domElement,
    api = window.eb.commands;
  const main = document.querySelector("main"),
    land = main.querySelector(".land"),
    aside = document.querySelector("aside");
  document.body.classList.add("studio");
  document.body.insertAdjacentHTML("afterbegin", shell);
  main.before($("bar"));
  main.append($("outliner"), $("panel"), $("dock"));
  land.prepend($("shelf"));
  $("bar").append($("output"));
  $("shelf").querySelector(".spacer").after($("shotView"));
  const inspector = $("inspect"),
    menu = $("menuBody"),
    dialog = $("menu09"),
    drawer = $("drawer");
  const lib = library(renderer);
  let data = clone(defaults),
    assets = [],
    selectedIds = [],
    next = 1,
    current = "World",
    work = "Edit",
    dock = "",
    tool = "object",
    timer,
    loading = false;
  const log = [],
    stash = div(aside),
    settings = {
      snapGround: false,
      align: false,
      snap: 0,
      local: false,
      mode: "Raise",
      radius: 1.5,
      strength: 0.25,
      species: "Grass",
      density: 6,
    };
  const store = (key, value) => {
    try {
      localStorage.setItem("eb.studio." + key, JSON.stringify(value));
    } catch {}
  };
  const read = (key, def) => {
    try {
      return JSON.parse(localStorage.getItem("eb.studio." + key)) ?? def;
    } catch {
      return def;
    }
  };
  let favorites = new Set(read("favorites", []));
  const restricted = () => loading || ctx.busy();
  const selected = () => data.items.find((o) => o.id === selectedIds.at(-1));
  const hint = (message) => {
    clearTimeout(timer);
    $("notice").textContent = message;
    $("notice").hidden = false;
    timer = setTimeout(() => ($("notice").hidden = true), 2300);
  };
  const notify = (m) => {
    hint(m);
    log.unshift(m);
    log.length = Math.min(70, log.length);
    if (dock === "Console") drawDock();
  };
  const snapshot = () => ({
    scene: clone(data),
    selection: selectedIds.slice(),
  });
  const applySnapshot = (s) => {
    data = clone(s.scene);
    selectedIds = s.selection.slice();
    update();
  };
  function commit(before) {
    const after = snapshot();
    if (JSON.stringify(before.scene) !== JSON.stringify(after.scene)) {
      window.nativeEB?.dirty();
      api.transaction((key) =>
        applySnapshot(key === "before" ? before : after),
      );
    }
    update();
  }
  function change(fn) {
    if (restricted()) return;
    const before = snapshot();
    fn();
    commit(before);
  }
  const space = world(ctx, lib, {
    selected,
    snapshot,
    commit,
    tool: () => tool,
    settings,
    select,
    section,
    hint,
    paint,
    extract,
  });
  function openTimeline() {
    dock = "Timeline";
    section("Camera");
    drawDock();
  }
  const cine = cinema({
    ctx,
    api,
    space,
    items: () => data.items,
    selected,
    redraw() {
      inspect();
      drawDock();
    },
    field,
    button,
    details,
    div,
    el,
    notify,
    timeline: openTimeline,
  });
  space.cine = cine;
  function update() {
    space.sync(data);
    $("projectMenu").textContent = data.name + " ▾";
    tree();
    inspect();
    drawDock();
  }
  function showInspector() {
    main.classList.remove("hideRight");
    if (innerWidth <= 840) main.classList.add("hideLeft");
  }
  function select(id, multi = false) {
    if (!data.items.some((o) => o.id === id)) return;
    selectedIds = multi
      ? selectedIds.includes(id)
        ? selectedIds.filter((k) => k !== id)
        : [...selectedIds, id]
      : [id];
    tool = "object";
    showInspector();
    tree();
    inspect();
    space.attach();
  }
  function section(name) {
    selectedIds = [];
    current = name;
    tool = name === "Brush" ? "brush" : "object";
    showInspector();
    tree();
    inspect();
    space.attach();
  }
  const roots = () =>
    data.items.filter(
      (o) =>
        selectedIds.includes(o.id) &&
        !data.items.some(
          (a) =>
            a.id !== o.id &&
            selectedIds.includes(a.id) &&
            descendants(data.items, [a.id]).has(o.id),
        ),
    );
  function create(kind, position, patch = {}) {
    const p = position || space.point();
    if (!position) p.y = space.floor(p.x, p.z);
    if (
      !position &&
      data.items.length &&
      kind !== "Group" &&
      !lights.includes(kind)
    ) {
      const occupied = (q) =>
        data.items.some(
          (o) =>
            !o.parent &&
            Math.hypot(q.x - o.position[0], q.z - o.position[2]) < 1,
        );
      const center = p.x;
      for (let i = 1; occupied(p) && i <= 12; i++)
        p.x = center + Math.ceil(i / 2) * (i % 2 ? 1 : -1) * 1.6;
      p.y = space.floor(p.x, p.z);
    }
    if (lights.includes(kind)) p.y += 3;
    const o = Object.assign(item(kind, next++, p.toArray()), patch);
    if (["Tree", "Grass", "Flowers", "Scatter", "Model"].includes(kind))
      o.color = "#ffffff";
    data.items.push(o);
    selectedIds = [o.id];
    tool = "object";
    return o;
  }
  function add(kind, position, patch) {
    change(() => create(kind, position, patch));
    showInspector();
  }
  function extract(tree, p, h) {
    add("Tree", p, {
      tree,
      name: "Tree " + tree,
      scale: [h / 3.6, h / 3.6, h / 3.6],
    });
  }
  function paint(b) {
    if (b.mode === "Vegetation" && b.points.length * b.density > 8000)
      return notify("Use a shorter stroke or lower density.");
    const vegetation = b.mode === "Vegetation";
    if (data.empty && !vegetation)
      return notify("Sculpting needs River Valley terrain.");
    const o = {
      name: (vegetation ? b.species : b.mode) + " · " + next,
      mode: b.mode,
      points: b.points,
      species: b.species,
      radius: b.radius,
      strength: b.strength,
      density: b.density,
    };
    change(() => {
      create(vegetation ? "Scatter" : "Sculpt", new T.Vector3(), o);
      tool = "brush";
      selectedIds = [];
      current = "Brush";
    });
    hint("Stroke saved as a layer");
  }
  function remove() {
    const ids = descendants(data.items, selectedIds);
    change(() => {
      data.items = data.items.filter((o) => !ids.has(o.id));
      selectedIds = [];
      current = "World";
    });
  }
  function duplicate() {
    const ids = descendants(data.items, selectedIds),
      map = new Map([...ids].map((k) => [k, next++]));
    change(() => {
      const copies = data.items
        .filter((o) => ids.has(o.id))
        .map((src) => {
          const o = clone(src);
          o.id = map.get(o.id);
          delete o.tree;
          o.name += " copy";
          if (map.has(o.parent)) o.parent = map.get(o.parent);
          else o.position[0] += 0.7;
          return o;
        });
      data.items.push(...copies);
      selectedIds = selectedIds.map((i) => map.get(i));
    });
  }
  function reparent(o, parent) {
    const node = space.nodes.get(o.id);
    const target = parent ? space.nodes.get(parent) : scene;
    target.attach(node);
    o.parent = parent;
    space.readTransform(node, o);
  }
  function group() {
    const children = roots();
    if (!children.length) return;
    change(() => {
      const g = create("Group", new T.Vector3());
      space.sync(data);
      for (const o of children) reparent(o, g.id);
    });
  }
  function tree() {
    $("sceneRows").replaceChildren();
    $("objectRows").replaceChildren();
    function row(parent, title, key, on, fn, depth = 0) {
      const b = button(parent, "", fn, "node" + (on ? " active" : ""));
      b.innerHTML =
        '<svg viewBox="0 0 24 24"><path d="' +
        (icons[key] || icons.Box) +
        '"/></svg>';
      el("span", b, title);
      b.style.paddingLeft = 8 + depth * 13 + "px";
      b.title = title;
    }
    for (const [name, items] of [
      [
        "Environment",
        data.empty
          ? ["World", "Lighting", "Camera"]
          : ["World", "Sky", "Terrain", "River", "Lighting"],
      ],
      ["Nature", data.empty ? [] : ["Trees", "Meadow", "Wind", "Camera"]],
    ]) {
      if (!items.length) continue;
      el("div", $("sceneRows"), name, "treeTitle");
      for (const key of items)
        row($("sceneRows"), key, key, !selected() && key === current, () =>
          section(key),
        );
    }
    el("div", $("sceneRows"), "Objects · " + data.items.length, "treeTitle");
    function children(id, depth) {
      for (const o of data.items)
        if (o.parent === id) {
          row(
            $("objectRows"),
            (o.visible ? "" : "◌ ") + o.name,
            lights.includes(o.kind) ? "Lighting" : o.kind,
            selectedIds.includes(o.id),
            (e) => select(o.id, e.metaKey || e.ctrlKey),
            depth,
          );
          children(o.id, depth + 1);
        }
    }
    children(null, 0);
    if (!data.items.length) button($("objectRows"), "＋ Add object", addMenu);
  }
  function native(id, parent) {
    const n = $(id);
    if (n) parent.append(n);
  }
  function park() {
    for (const id of [
      "journey",
      "performance",
      "agent",
      "drop",
      "quality",
      "scale",
      "splashTest",
      "reset",
    ])
      if ($(id)) stash.append($(id));
    stash.append(
      document.querySelector("#styleTabs") ||
        document.querySelector("aside nav"),
    );
  }
  const tabs = document.querySelector("aside nav");
  tabs.id = "styleTabs";
  function control(parent, id) {
    const spec = api.search().find((c) => c.id === id);
    if (!spec) return;
    const row = div(parent, "pair"),
      label = el("label", row, spec.label, "slider"),
      out = el("output", label),
      input = el("input", label);
    input.type = spec.type === "boolean" ? "checkbox" : "range";
    input.dataset.key = id;
    if (input.type === "range")
      Object.assign(input, { min: spec.min, max: spec.max, step: spec.step });
    const original = $(id);
    function sync() {
      input.disabled = original.disabled;
      input.value = original.value;
      input.checked = original.checked;
      out.textContent = input.type === "range" ? input.value : "";
    }
    sync();
    input.oninput = () => {
      if (restricted()) return sync();
      if (input.type === "range") original.value = input.value;
      else original.checked = input.checked;
      original.dispatchEvent(new Event("input", { bubbles: true }));
      sync();
    };
    input.onchange = () => {
      original.dispatchEvent(new Event("change", { bubbles: true }));
      refreshControls();
    };
    input.ondblclick = () => {
      api.apply({ [id]: spec.default });
      sync();
    };
    button(
      row,
      favorites.has(id) ? "★" : "☆",
      () => {
        if (favorites.has(id)) favorites.delete(id);
        else favorites.add(id);
        store("favorites", [...favorites]);
        inspect();
      },
      "pin" + (favorites.has(id) ? " active" : ""),
    ).title = "Favorite " + spec.label;
  }
  function refreshControls() {
    for (const input of inspector.querySelectorAll("[data-key]")) {
      const orig = $(input.dataset.key);
      input.value = orig.value;
      input.checked = orig.checked;
      input.disabled = orig.disabled;
      if (input.type === "range")
        input.previousElementSibling.value = input.value;
    }
  }
  function props(p, obj, keys) {
    for (const [
      key,
      label,
      options = "number",
      lo = -10000,
      hi = 10000,
    ] of keys) {
      const input = field(p, label, obj[key], options, (v) => {
        if (key === "density")
          v = Math.min(
            Math.round(v),
            Math.floor(8000 / Math.max(1, obj.points?.length || 1)),
          );
        const val = typeof v === "number" ? Math.min(hi, Math.max(lo, v)) : v;
        if (obj === settings) {
          obj[key] = val;
          snaps();
          if (key === "mode") inspect();
        } else
          change(() => {
            obj[key] = val;
          });
      });
      if (options === "number") {
        input.min = lo;
        input.max = hi;
        input.step = key === "density" ? 1 : 0.05;
      }
    }
  }
  function axis(o, name, key) {
    const p = div(inspector, "axis");
    for (let i = 0; i < 3; i++) {
      const label = el("label", p, name + " " + "XYZ"[i]),
        input = el("input", label);
      input.type = "number";
      input.step = key === "rotation" ? 5 : 0.1;
      const factor = key === "rotation" ? 180 / Math.PI : 1;
      input.value = +(o[key][i] * factor).toFixed(3);
      input.onchange = () =>
        change(() => {
          o[key][i] = +input.value / factor || (key === "scale" ? 0.01 : 0);
        });
    }
  }
  function objectInspector(o) {
    const p = inspector;
    props(p, o, [
      ["name", "Name", "text"],
      ["visible", "Visible", "checkbox"],
    ]);
    const actions = div(p, "tabs");
    button(actions, "Copy", duplicate);
    button(actions, "Group", group);
    button(actions, "Delete", remove);
    if (o.kind === "Sculpt" || o.kind === "Scatter") {
      props(p, o, [
        ["radius", "Radius · m", "number", 0.15, 10],
        ...(o.kind === "Sculpt"
          ? [
              ["strength", "Strength", "number", 0.01, 3],
              ["mode", "Brush", ["Raise", "Lower", "Flatten", "Smooth"]],
            ]
          : [
              ["species", "Species", ["Tree", "Grass", "Flowers"]],
              ["density", "Per stamp", "number", 1, 40],
            ]),
      ]);
      el(
        "p",
        p,
        o.points.length + " stamps on this layer. Toggle Visible to compare.",
      );
      if (o.kind === "Sculpt") return;
    }
    const blocked = descendants(data.items, [o.id]);
    field(
      p,
      "Parent",
      o.parent ?? "",
      [
        ["Scene", ""],
        ...data.items
          .filter((v) => v.kind === "Group" && !blocked.has(v.id))
          .map((v) => [v.name, v.id]),
      ],
      (id) => change(() => reparent(o, +id || null)),
    );
    axis(o, "Move", "position");
    axis(o, "Turn", "rotation");
    axis(o, "Scale", "scale");
    const pair = div(p, "tabs");
    button(pair, "Focus", space.focus);
    button(pair, "Ground", () =>
      change(() => {
        const node = space.nodes.get(o.id);
        space.ground(node, settings.align);
        space.readTransform(node, o);
      }),
    );
    const snap = details(p, "Transform options");
    props(snap, settings, [
      ["local", "Local axes", "checkbox"],
      ["snap", "Grid · m", "number", 0, 100],
      ["snapGround", "Snap to surface", "checkbox"],
      ["align", "Align to slope", "checkbox"],
    ]);
    if (lights.includes(o.kind)) {
      props(p, o, [
        ["color", "Tint", "color"],
        ["power", "Intensity", "number", 0, 1e5],
        ["temperature", "Kelvin", "number", 1000, 20000],
        ...(o.kind === "Spot" ? [["angle", "Cone °", "number", 1, 89]] : []),
      ]);
      button(p, "Solo light", () =>
        change(() => {
          for (const v of data.items)
            if (lights.includes(v.kind)) v.visible = v.id === o.id;
        }),
      );
    } else if (o.kind !== "Group") {
      if (o.tree != null) {
        props(p, o, [
          [
            "kind",
            "Replacement",
            ["Tree", "Box", "Cylinder", "Sphere", "Flowers", "Grass"],
          ],
        ]);
        button(p, "Restore generated tree", remove);
      }
      const mat = details(p, "Material", true);
      if (o.kind === "Model")
        props(mat, o, [["override", "Override imported values", "checkbox"]]);
      if (o.kind !== "Model" || o.override)
        props(mat, o, [
          ["color", "Base color", "color"],
          ["rough", "Roughness", "number", 0, 1],
          ["metal", "Metallic", "number", 0, 1],
        ]);
      props(mat, o, [
        ["normal", "Normal strength", "number", 0, 4],
        ["ao", "Occlusion", "number", 0, 2],
        ["relief", "Displacement", "number", -2, 2],
      ]);
      if (o.kind !== "Model")
        props(mat, o, [
          ["coat", "Clearcoat", "number", 0, 1],
          ["transmit", "Transmission", "number", 0, 1],
        ]);
      const images = assets
        .filter((a) => a.kind === "texture")
        .map((a) => [a.name, a.id]);
      const maps = details(p, "Texture maps");
      for (const [slot, title] of Object.entries({
        map: "Base",
        normalMap: "Normal",
        metalnessMap: "Metallic",
        roughnessMap: "Roughness",
        aoMap: "AO",
        displacementMap: "Height",
        emissiveMap: "Emission",
      }))
        field(
          maps,
          title,
          o.maps[slot] || "",
          [["Original", ""], ...images],
          (v) => change(() => (o.maps[slot] = v)),
        );
      button(maps, "Import texture set", () => $("files").click());
    }
  }
  function snaps() {
    space.gizmo.setSpace(settings.local ? "local" : "world");
    space.gizmo.setTranslationSnap(settings.snap || null);
  }
  function inspect() {
    park();
    inspector.replaceChildren();
    const o = selected(),
      p = inspector;
    $("sectionName").textContent = o
      ? o.kind +
        (selectedIds.length > 1 ? " · " + selectedIds.length + " selected" : "")
      : current;
    $("brush").classList.toggle("active", tool === "brush");
    $("stars").classList.toggle("active", current === "Favorites" && !o);
    if (o) return objectInspector(o);
    if (current === "Brush") {
      props(p, settings, [
        [
          "mode",
          "Brush",
          ["Raise", "Lower", "Smooth", "Flatten", "Vegetation"],
        ],
        ["radius", "Radius · m", "number", 0.15, 10],
        ...(settings.mode === "Vegetation"
          ? [
              ["species", "Species", ["Tree", "Grass", "Flowers"]],
              ["density", "Per stamp", "number", 1, 40],
            ]
          : [["strength", "Strength", "number", 0.01, 3]]),
      ]);
      el(
        "p",
        p,
        "Drag on the ground. Each stroke creates a layer you can adjust, hide or delete.",
      );
      button(p, "Finish painting", () => section("World"));
      return;
    }
    if (current === "Navigation") {
      native("journey", p);
      return;
    }
    if (current === "Agent") {
      native("agent", p);
      $("agent").open = true;
      return;
    }
    if (current === "Performance") {
      native("performance", p);
      $("performance").open = true;
      return;
    }
    if (current === "Favorites") {
      for (const id of favorites) control(p, id);
      if (!favorites.size)
        el("p", p, "Click a star beside any parameter to keep it here.");
      return;
    }
    if (current === "All controls") {
      for (const name of [...new Set(api.search().map((c) => c.group))]) {
        const folder = details(
          p,
          {
            phase0: "Light transport",
            phase1: "Vegetation",
            phase2: "River dynamics",
            phase3: "Daylight",
            travel09: "Navigation",
            effects09: "Interactions",
            materials: "Materials",
            treesSettings: "Foliage",
            skySettings: "Sky",
            sunSettings: "Sun",
            landSettings: "Terrain",
            finishSettings: "Film",
            species: "Understory",
          }[name] || name,
        );
        for (const c of api.search().filter((c) => c.group === name))
          control(folder, c.id);
      }
      button(p, "Local agent", () => section("Agent"));
      return;
    }
    if (current === "World") {
      props(p, data, [["name", "Project", "text"]]);
      if (!data.empty) native("styleTabs", p);
      else props(p, data, [["background", "Backdrop", "color"]]);
    }
    if (current === "Lighting" || (current === "World" && data.empty)) {
      const src = details(p, "Scene lighting", data.empty);
      props(src, data, [
        ["fill", "Sky fill", "number", 0, 10],
        ["key", "Sun key", "number", 0, 10],
        ["intensity", "HDRI strength", "number", 0, 8],
        ["angle", "HDRI yaw °", "number", -360, 360],
        ["sky", "Empty scene sky", "checkbox"],
      ]);
      field(
        src,
        "HDRI",
        data.env || "",
        [
          ["None", ""],
          ...assets
            .filter((a) => a.kind === "environment")
            .map((a) => [a.name, a.id]),
        ],
        (v) => change(() => (data.env = v)),
      );
      button(src, "Import HDRI", () => $("files").click());
      const choices = div(src, "tabs");
      for (const type of lights) button(choices, type, () => add(type));
    }
    if (current === "World" && data.empty) {
      button(p, "Navigation", () => section("Navigation"));
      return;
    }
    if (current === "Camera") cine.props(p);
    const ids = (groups[current] || "")
      .split(" ")
      .filter(
        (id) =>
          id &&
          !(
            current === "Camera" &&
            cine.snapshot().lens.enabled &&
            ["blur", "focusAt"].includes(id)
          ),
      );
    el("div", p, "Essentials", "minor");
    ids.slice(0, 6).forEach((k) => control(p, k));
    if (ids.length > 6) {
      const d = details(p, "More controls");
      ids.slice(6).forEach((k) => control(d, k));
    }
    if (current === "World") {
      const opts = details(p, "Workspace");
      button(opts, "Performance", () => section("Performance"));
      button(opts, "Agent", () => section("Agent"));
      native("reset", opts);
    }
    if (current === "Camera") {
      button(p, "Navigation & bookmarks", () => section("Navigation"));
      fieldNative(p, "Render scale", "scale");
    }
    if (current === "River") native("splashTest", p);
    if (current === "Sky") {
      fieldNative(p, "Cloud quality", "quality");
      native("drop", p);
    }
    if (current === "Terrain")
      button(p, "Open terrain brushes", () => section("Brush"));
    if (current === "Trees")
      button(p, "Pick a forest tree", () => {
        tool = "trees";
        space.attach();
        hint("Click a distant tree to replace it. Esc cancels.");
      });
  }
  function fieldNative(p, label, id) {
    const line = el("label", p, label, "line");
    native(id, line);
  }
  function menuTitle(title) {
    menu.replaceChildren();
    el("h2", menu, title);
    if (!dialog.open) dialog.showModal();
  }
  const action = (name, fn) =>
    button(menu, name, () => {
      dialog.close();
      fn();
    });
  $("exitMenu").onclick = () => dialog.close();
  function addMenu() {
    menuTitle("Add to scene");
    const nodes = div(menu, "tabs");
    nodes.style.flexWrap = "wrap";
    for (const name of [
      "Box",
      "Sphere",
      "Cylinder",
      "Plane",
      "Tree",
      "Flowers",
      "Grass",
      ...lights,
      "Group",
    ])
      button(nodes, name, () => {
        dialog.close();
        add(name);
      });
    el(
      "p",
      menu,
      "Objects appear ahead of your camera. Drag an asset into the viewport for exact placement.",
    );
    action("Import files…", () => $("files").click());
  }
  function layout(options) {
    for (const side of ["Left", "Right"])
      main.classList.toggle("hide" + side, !!options[side]);
    main.style.setProperty("--l", (options.leftSize || 210) + "px");
    main.style.setProperty("--r", (options.rightSize || 288) + "px");
  }
  const rememberLayout = () =>
    store("layout", {
      Left: main.classList.contains("hideLeft"),
      Right: main.classList.contains("hideRight"),
      leftSize: parseFloat(main.style.getPropertyValue("--l")),
      rightSize: parseFloat(main.style.getPropertyValue("--r")),
    });
  layout(innerWidth <= 840 ? { Left: true, Right: true } : read("layout", {}));
  for (const [id, side] of [
    ["sceneResize", "Left"],
    ["inspectResize", "Right"],
  ]) {
    const handle = $(id);
    handle.onpointerdown = (e) => handle.setPointerCapture(e.pointerId);
    handle.onpointermove = (e) => {
      if (!handle.hasPointerCapture(e.pointerId)) return;
      const left = side === "Left";
      main.style.setProperty(
        left ? "--l" : "--r",
        Math.min(
          445,
          Math.max(left ? 165 : 245, left ? e.clientX : innerWidth - e.clientX),
        ) + "px",
      );
    };
    $(side.toLowerCase() + "Toggle").onclick = () => {
      main.classList.toggle("hide" + side);
      if (innerWidth <= 840)
        main.classList.add(side === "Left" ? "hideRight" : "hideLeft");
    };
  }
  function project() {
    const controls = api.snapshot();
    // Smooth timeline poses can be between the manual controls' discrete steps.
    for (const [id, step] of [
      ["tilt", 0.1],
      ["blur", 0.25],
      ["focusAt", 0.5],
    ])
      controls[id] = Math.round(controls[id] / step) * step;
    return {
      version: 1,
      scene: data,
      assets,
      controls,
      camera: navigation.pose(),
      bookmarks: navigation.bookmarks(),
      film: cine.snapshot(),
      quality: $("quality").value,
      look: ctx.state.photo ? "photo" : ctx.state.anime ? "cel" : "anime",
    };
  }
  async function save(as = false) {
    if (restricted() || agent.active()) return;
    const doc = project();
    if (nativeEB) {
      try {
        const key = fingerprint();
        if (await nativeEB.save(JSON.stringify(doc), data.name, as === true)) {
          saved = key;
          notify("Project saved");
        }
      } catch (e) {
        notify(e.message);
      }
      return;
    }
    download(
      new Blob([JSON.stringify(doc)], { type: "application/json" }),
      data.name.replace(/[^a-z0-9 -]/gi, "") + ".ebproject",
    );
    notify("Project download started");
  }
  function applyProject(doc) {
    navigation.stop();
    $("home").click();
    $(doc.look || "photo").click();
    ctx.pose(doc.camera);
    navigation.replaceBookmarks(doc.bookmarks || []);
    cine.load(doc.film);
    api.apply(doc.controls);
    $("quality").value = doc.quality;
    $("quality").onchange();
    data = doc.scene;
    assets = doc.assets;
    selectedIds = [];
    current = "World";
    tool = "object";
    next = 1;
    for (const o of data.items) next = Math.max(next, o.id + 1);
    api.clear();
    update();
    cine.restoreTracks();
    lib.retain(assets);
    setWork("Edit");
  }
  const initial = api.snapshot(),
    initialCamera = navigation.pose();
  async function openProject(file) {
    if (!file || restricted()) return;
    loading = true;
    try {
      const doc = validate(JSON.parse(await file.text()));
      if (
        !["photo", "anime", "cel"].includes(doc.look) ||
        !Array.isArray(doc.camera) ||
        doc.camera.length !== 8 ||
        !doc.camera.every(Number.isFinite)
      )
        throw Error("Invalid camera");
      if (doc.film) validateFilm(doc.film);
      api.preview(doc.controls);
      for (const a of doc.assets) await lib.prepare(a);
      for (const o of doc.scene.items)
        if (
          o.kind === "Model" &&
          !doc.assets.some((a) => a.id === o.asset && a.kind === "model")
        )
          throw Error("Missing model " + o.name);
      applyProject(doc);
      await ctx.load(lib.get(data.cloud)?.value || null);
      notify("Opened " + data.name);
      return true;
    } catch (e) {
      notify(e.message);
    } finally {
      loading = false;
    }
  }
  function newProject(empty) {
    const camera = empty ? [0, 2.2, 6, 0, -14, 48, 0, 6] : initialCamera;
    applyProject({
      scene: {
        ...clone(defaults),
        empty,
        name: empty ? "Untitled" : "River Valley",
      },
      assets: [],
      camera,
      controls: {
        ...initial,
        tilt: camera[4],
        blur: camera[6],
        focusAt: camera[7],
      },
      quality: 216,
      look: "photo",
    });
    ctx.load(null);
    if (nativeEB) {
      nativeEB.open("new");
      saved = "";
    }
  }
  function replaceProject(fn) {
    menuTitle("Replace current scene?");
    el("p", menu, "Save a copy first to keep your changes.");
    button(menu, "Save a copy", () => save(true));
    action("Continue", fn);
  }
  $("projectMenu").onclick = () => {
    menuTitle(data.name);
    action("New empty scene", () => replaceProject(() => newProject(true)));
    action("New River Valley", () => replaceProject(() => newProject(false)));
    action("Open project…", () =>
      nativeEB ? requestOpen() : $("openProject").click(),
    );
    if (nativeEB) {
      action("Save as…", () => save(true));
      action("Asset library…", libraryMenu);
      action("Recover autosave…", () => requestOpen("recover"));
      action("System monitor", monitor);
    }
    action("Save portable project", save);
    action("Save workspace layout", () => {
      rememberLayout();
      notify("Layout saved");
    });
    action("Reset layout", () => {
      layout({});
      rememberLayout();
    });
    if (!nativeEB)
      action("Original studio ↗", () => window.open("/", "_blank", "noopener"));
    if (!nativeEB)
      action("River Valley lab ↗", () =>
        window.open("/valley.html?lab", "_blank", "noopener"),
      );
  };
  $("openProject").onchange = (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (f) replaceProject(() => openProject(f));
  };
  $("saveScene").onclick = save;
  function chooseAsset(a, p) {
    if (a.kind === "model") add("Model", p, { asset: a.id, name: a.name });
    else if (a.kind === "volume") {
      data.cloud = a.id;
      ctx.load(lib.get(a.id).value);
      section("Sky");
    } else if (a.kind === "environment") {
      change(() => {
        data.env = a.id;
        data.sky = true;
      });
      section("Lighting");
    } else if (selected())
      change(() => {
        selected().maps[channel(a.name)] = a.id;
      });
    else notify("Select an object to apply this texture");
  }
  let options = {
    fit: true,
    lod: true,
    reduce: false,
    distance: 24,
    cap: 2048,
  };
  function importMenu(files, pos) {
    if (!files.length || restricted()) return;
    if (files.length === 1 && /\.ebproject$/i.test(files[0].name))
      return replaceProject(() => openProject(files[0]));
    menuTitle("Import assets");
    el(
      "p",
      menu,
      files.map((f) => f.name).join(", ") +
        " · " +
        (files.reduce((v, f) => v + f.size, 0) / 1048576).toFixed(1) +
        " MiB",
    );
    if (files.some((f) => /\.blend$/i.test(f.name)))
      el(
        "p",
        menu,
        "Only open trusted projects. The local Blender bridge converts packed scenes to GLB with automatic scripts disabled.",
      );
    field(
      menu,
      "Fit to 2 m",
      options.fit,
      "checkbox",
      (v) => (options.fit = v),
    );
    field(
      menu,
      "Generate mesh LOD",
      options.lod,
      "checkbox",
      (v) => (options.lod = v),
    );
    field(
      menu,
      "Reduce static geometry",
      options.reduce,
      "checkbox",
      (v) => (options.reduce = v),
    );
    field(
      menu,
      "LOD distance · m",
      options.distance,
      [12, 24, 48, 96],
      (v) => (options.distance = +v),
    );
    field(
      menu,
      "Loose image limit",
      options.cap,
      [["Original", 0], 1024, 2048, 4096],
      (v) => (options.cap = +v),
    );
    el(
      "p",
      menu,
      "Drop GLB, glTF with sidecars, OBJ, FBX, Blender, HDR/EXR, PNG, JPEG, WebP, KTX2, VDB or EBV. Original files stay untouched.",
    );
    action("Import", async () => {
      loading = true;
      hint("Preparing local assets…");
      try {
        const added = await ingest(files, options);
        for (const a of added) await lib.prepare(a);
        if (nativeEB) {
          await nativeEB.cacheAssets(added);
          added.forEach((a) => cached.add(a.id));
        }
        assets.push(...added);
        loading = false;
        const models = added.filter((a) => a.kind === "model");
        if (models.length)
          change(() => {
            for (const [i, a] of models.entries()) {
              const p = pos?.clone() || space.point();
              p.x += 2 * i;
              p.y = space.floor(p.x, p.z);
              create("Model", p, { asset: a.id, name: a.name });
            }
          });
        if (
          !models.length &&
          selected() &&
          added.some((a) => a.kind === "texture")
        )
          change(() => {
            for (const a of added)
              if (a.kind === "texture") selected().maps[channel(a.name)] = a.id;
          });
        for (const a of added)
          if (["volume", "environment"].includes(a.kind)) chooseAsset(a);
        dock = "Assets";
        drawDock();
        notify("Added " + added.length + " assets");
      } catch (e) {
        notify(e.message);
      } finally {
        loading = false;
      }
    });
  }
  $("file").onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    importMenu([file]);
  };
  $("restore").onclick = () => {
    data.cloud = null;
    ctx.load(null);
  };
  $("drop").ondrop = (e) => {
    e.preventDefault();
    $("drop").classList.remove("drag");
    importMenu([...e.dataTransfer.files]);
  };
  $("files").onchange = (e) => {
    importMenu([...e.target.files]);
    e.target.value = "";
  };
  document.querySelector(".importButton").onclick = () => $("files").click();
  view.ondragover = (e) => e.preventDefault();
  view.ondrop = (e) => {
    e.preventDefault();
    const p = space.point(e);
    p.y = space.floor(p.x, p.z);
    const id = e.dataTransfer.getData("application/eb-asset");
    const a = assets.find((a) => a.id === id);
    if (a) chooseAsset(a, p);
    else if (
      [
        "Box",
        "Sphere",
        "Cylinder",
        "Plane",
        "Tree",
        "Flowers",
        "Grass",
      ].includes(id)
    )
      add(id, p);
    else importMenu([...e.dataTransfer.files], p);
  };
  function drawDock() {
    drawer.replaceChildren();
    drawer.hidden = !dock;
    for (const b of document.querySelectorAll("[data-dock]"))
      b.classList.toggle("active", b.dataset.dock === dock);
    if (!dock) return;
    if (dock === "Console") {
      for (const line of log.length ? log : ["Studio ready · WebGPU"])
        el("p", drawer, line);
      return;
    }
    if (dock === "Timeline") {
      cine.draw(drawer);
      return;
    }
    const bar = div(drawer, "assetChoices");
    const query = el("input", bar);
    query.placeholder = "Filter assets";
    query.type = "search";
    button(bar, "＋ Import", () => $("files").click());
    const cards = div(drawer, "cards");
    const card = (id, label, fn, thumb, kind) => {
      const b = button(cards, "", fn, "card");
      b.title = label;
      if (thumb) el("img", b).src = thumb;
      else
        b.innerHTML =
          '<svg viewBox="0 0 28 24" stroke="#a5e1c1" stroke-width="1" fill="none"><path d="' +
          (icons[kind] || icons.Box) +
          '"/></svg>';
      el("span", b, label);
      if (id) {
        b.draggable = true;
        b.ondragstart = (e) =>
          e.dataTransfer.setData("application/eb-asset", id);
      }
    };
    if (dock === "Assets")
      for (const kind of [
        "Box",
        "Sphere",
        "Cylinder",
        "Plane",
        "Tree",
        "Flowers",
        "Grass",
      ])
        card(
          kind,
          kind,
          () => add(kind),
          null,
          kind === "Tree"
            ? "Trees"
            : ["Flowers", "Grass"].includes(kind)
              ? "Meadow"
              : kind,
        );
    else
      for (const [name, color, metal, rough] of [
        ["Copper", "#cb7942", 0.95, 0.26],
        ["Porcelain", "#f7f3e4", 0, 0.23],
        ["Slate", "#374650", 0.1, 0.75],
        ["Moss", "#64813f", 0, 0.95],
      ]) {
        const b = button(
          cards,
          name,
          () =>
            selected()
              ? change(() =>
                  Object.assign(selected(), {
                    color,
                    metal,
                    rough,
                    override: true,
                  }),
                )
              : notify("Select an object first"),
          "card",
        );
        b.style.borderTop = "32px solid " + color;
      }
    for (const a of assets)
      if (dock === "Assets" || a.kind === "texture") {
        const entry = lib.get(a.id);
        card(
          a.id,
          a.name,
          () => chooseAsset(a),
          entry.thumb,
          a.kind === "volume" ? "Sky" : "Box",
        );
        if (entry.triangles)
          cards.lastChild.title +=
            " · " + entry.triangles.toLocaleString() + " triangles";
      }
    query.oninput = () => {
      for (const b of cards.children)
        b.hidden = !b.textContent
          .toLowerCase()
          .includes(query.value.toLowerCase());
    };
  }
  for (const b of document.querySelectorAll("[data-dock]"))
    b.onclick = () => {
      const name = b.dataset.dock;
      if (name === "Profiler") return section("Performance");
      dock = dock === name ? "" : name;
      drawDock();
      if (name === "Timeline" && dock) section("Camera");
    };
  $("saveMark").addEventListener("click", drawDock);
  $("forget").addEventListener("click", drawDock);
  function setWork(name) {
    work = name;
    for (const b of document.querySelectorAll("[data-work]"))
      b.classList.toggle("active", b.dataset.work === name);
    navigation.stop();
    $("shotView").disabled = data.empty;
    if (name === "Explore") {
      section("Navigation");
      if (!data.empty) $("explore").click();
      else {
        $("motion").value = "fly";
        $("motion").onchange();
      }
    } else if (name === "Render") section("Camera");
    else section("World");
  }
  for (const b of document.querySelectorAll("[data-work]"))
    b.onclick = () => setWork(b.dataset.work);
  $("explore").addEventListener("click", () => {
    if (navigation.active()) section("Navigation");
  });
  $("brush").onclick = () => {
    navigation.stop();
    section("Brush");
  };
  $("all").onclick = () => section("All controls");
  $("stars").onclick = () => section("Favorites");
  $("addObject").onclick = addMenu;
  const transform = (mode) => {
    navigation.stop();
    tool = "object";
    if (!selected()) section("World");
    space.gizmo.setMode(mode);
    space.attach();
    for (const b of document.querySelectorAll("[data-mode]"))
      b.classList.toggle("active", b.dataset.mode === mode);
  };
  for (const b of document.querySelectorAll("[data-mode]"))
    b.onclick = () => transform(b.dataset.mode);
  function palette() {
    menuTitle("Commands & parameters");
    const input = el("input", menu);
    input.type = "search";
    input.placeholder = "Find a control, object or action…";
    const results = div(menu, "results");
    const commands = [
      ["Open film timeline", openTimeline],
      ["Film guide", cine.tour],
      ["Ask EB Agent", () => agent.open()],
      ["Add object", addMenu],
      ["Import assets", () => $("files").click()],
      ["Save project", save],
      ["Toggle interface", () => main.classList.toggle("clean")],
      ...Object.keys(groups)
        .concat(["Agent", "Performance", "Navigation", "Favorites", "Brush"])
        .map((k) => [k, () => section(k)]),
      ...data.items.map((o) => [o.name, () => select(o.id)]),
    ];
    input.oninput = () => {
      results.replaceChildren();
      const q = input.value.toLowerCase().trim();
      for (const [name, fn] of commands.filter(([name]) =>
        name.toLowerCase().includes(q),
      ))
        button(results, name, () => {
          dialog.close();
          fn();
        });
      for (const c of api.search(q))
        button(results, c.label + " · " + c.value, () => {
          dialog.close();
          section("All controls");
          const target = inspector.querySelector('[data-key="' + c.id + '"]');
          target.closest("details").open = true;
          target.focus();
          target.scrollIntoView({ block: "center" });
        });
    };
    input.onkeydown = (e) => {
      if (e.key === "Enter") results.firstChild?.click();
    };
    input.oninput();
    input.focus();
  }
  $("find").onclick = palette;
  $("backEdit").onclick = () => $("undo").click();
  $("nextEdit").onclick = () => $("redo").click();
  for (const id of ["undo", "redo", "acceptPatch", "reset"])
    $(id).addEventListener("click", refreshControls);
  document.addEventListener(
    "keydown",
    (e) => {
      if (dialog.open || restricted() || document.querySelector("dialog[open]"))
        return;
      const mod = e.metaKey || e.ctrlKey,
        k = e.key.toLowerCase();
      if (mod && ["k", "s", "f", "j"].includes(k)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (k === "k") palette();
        if (k === "j") agent.open();
        if (k === "s") save();
        if (k === "f") {
          dock = "Assets";
          drawDock();
          drawer.querySelector("input").focus();
        }
        return;
      }
      if (e.target.closest("input,select,textarea,[contenteditable]")) return;
      if (navigation.active() && k !== "tab") return;
      if (k === "tab") {
        e.preventDefault();
        main.classList.toggle("clean");
        return;
      }
      if (k === "escape") {
        main.classList.remove("clean");
        section("World");
        return;
      }
      if (mod && ["d", "g"].includes(k) && selected()) {
        e.preventDefault();
        if (k === "d") duplicate();
        else group();
        return;
      }
      if (!mod && e.code === "Space" && cine.visible()) {
        e.preventDefault();
        cine.play();
        return;
      }
      if (mod) return;
      if (["w", "e", "r"].includes(k))
        transform({ w: "translate", e: "rotate", r: "scale" }[k]);
      if (k === "f") space.focus();
      if (k === "h" && selected())
        change(() => (selected().visible = !selected().visible));
      if (["delete", "backspace"].includes(k) && selected()) remove();
    },
    true,
  );
  $("reset").addEventListener("click", () => section("World"));
  $("shotView").addEventListener("change", refreshControls);
  transform("translate");
  setWork("Edit");
  update();
  layout(innerWidth <= 840 ? { Left: true, Right: true } : read("layout", {}));
  const nativeEB = window.nativeEB;
  const agent = director({
    api,
    restricted,
    notify,
    selected,
    models: () => assets.filter((a) => a.kind === "model"),
    empty: () => data.empty,
    stage(patch, objects) {
      if (restricted()) throw Error("Wait for rendering to finish");
      const startNext = next;
      const path = objects.some((o) => o.kind === "Path");
      const capture = () => ({
        scene: snapshot(),
        pose: navigation.pose(),
        marks: navigation.bookmarks(),
      });
      const start = capture();
      const old = Object.fromEntries(
        api.preview(patch).map((c) => [c.id, c.before]),
      );
      function restore(frame, values) {
        if (path) {
          navigation.stop();
          navigation.write(frame.pose);
          navigation.replaceBookmarks(frame.marks);
        }
        api.transient(values);
        applySnapshot(frame.scene);
        refreshControls();
      }
      function cancel() {
        next = startNext;
        restore(start, old);
      }
      try {
        api.transient(patch);
        for (const o of objects) {
          if (o.kind === "Path") {
            const shots = [
              {
                name: "Meadow · arrival",
                pose: [-6, 3, -13, 0.22, 2, 52, 1.5, 7],
              },
              {
                name: "Meadow · grass",
                pose: [-8.43, 1.17, -20.3, 0.33, -4, 48, 2.5, 2],
              },
              {
                name: "Meadow · peaks",
                pose: [-9.4, 1.9, -24, 0.35, 10, 46, 2.5, 55],
              },
            ];
            navigation.stop();
            navigation.replaceBookmarks(shots);
            navigation.write(shots[0].pose);
          } else if (o.kind === "Material") {
            const target = data.items.find((i) => i.id === o.target);
            target[o.property] = o.value;
            target.override = true;
          } else if (o.kind === "Stone")
            create("Sphere", null, {
              name: "Stone",
              scale: [1.2, 0.5, 0.85],
              color: "#88897e",
              rough: 0.95,
            });
          else create(o.kind, null, o);
        }
        update();
        const after = capture();
        return {
          cancel,
          accept() {
            window.nativeEB?.dirty();
            api.transaction((key) =>
              key === "before" ? restore(start, old) : restore(after, patch),
            );
          },
        };
      } catch (e) {
        cancel();
        throw e;
      }
    },
  });
  const fingerprint = () =>
    JSON.stringify({ ...project(), assets: assets.map((a) => a.id) });
  const cached = new Set();
  let saved = fingerprint(),
    writing;
  async function flush(force = false) {
    if (force && agent.active()) agent.discard();
    if (force && restricted()) throw Error("Wait for the current task");
    if (
      !nativeEB ||
      restricted() ||
      agent.active() ||
      (!force && cine.playing())
    )
      return;
    if (writing) await writing;
    const key = fingerprint();
    if (!force && key === saved) return;
    const extras = assets.filter((a) => !cached.has(a.id));
    writing = nativeEB.autosave(JSON.parse(key), extras);
    try {
      await writing;
      extras.forEach((a) => cached.add(a.id));
      saved = key;
    } finally {
      writing = null;
    }
  }
  function requestOpen(mode) {
    replaceProject(async () => {
      try {
        const body = await nativeEB.open(mode);
        if (!body) return;
        if (await openProject({ text: () => body })) {
          await nativeEB.open("commit");
          saved = mode === "recover" ? "" : fingerprint();
        }
      } catch (e) {
        notify(e.message);
      }
    });
  }
  async function libraryMenu() {
    try {
      const entries = await nativeEB.library();
      menuTitle("Local asset library");
      el(
        "p",
        menu,
        "Assets cached from local projects. Choose one to add to this scene.",
      );
      for (const a of entries)
        action(a.name + " · " + a.kind, async () => {
          try {
            let asset = assets.find((x) => x.id === a.id);
            if (!asset) {
              asset = await nativeEB.library(a.id);
              await lib.prepare(asset);
              assets.push(asset);
            }
            chooseAsset(asset);
            dock = "Assets";
            drawDock();
          } catch (e) {
            notify(e.message);
          }
        });
      action("Import files…", () => $("files").click());
    } catch (e) {
      notify(e.message);
    }
  }
  async function monitor() {
    const { processes, free, total } = await nativeEB.metrics();
    menuTitle("System monitor");
    el(
      "p",
      menu,
      "Free memory · " +
        (free / 2 ** 30).toFixed(1) +
        " of " +
        Math.round(total / 2 ** 30) +
        " GiB",
    );
    for (const [name, cpu, kb] of processes)
      el(
        "p",
        menu,
        name +
          " · " +
          cpu.toFixed(1) +
          "% CPU · " +
          Math.round(kb / 1024) +
          " MiB",
      );
    action("Refresh", monitor);
    action("GPU profiler", () => section("Performance"));
  }
  if (nativeEB) {
    const actions = {
      timeline: openTimeline,
      filmguide: cine.tour,
      open: requestOpen,
      launch: () => requestOpen("launch"),
      save,
      saveAs: () => save(true),
      new: () => replaceProject(() => newProject(true)),
      recover: () => requestOpen("recover"),
      library: libraryMenu,
      monitor,
      find: palette,
      duplicate,
      group,
      add: addMenu,
      import: () => $("files").click(),
      output: () => $("output").click(),
      agent: agent.open,
      Explore: () => setWork("Explore"),
      undo: () => $("undo").click(),
      redo: () => $("redo").click(),
      help: () => {
        menuTitle("Studio shortcuts");
        el(
          "p",
          menu,
          "⌘J Agent · ⌘K Search · Tab Clean view · W/E/R Transform · F Frame · H Hide · ⌘D Duplicate · ⌘G Group",
        );
      },
    };
    nativeEB.onAction((id) => {
      if (restricted() || document.querySelector("dialog[open]")) return;
      if (id.startsWith("recent:")) requestOpen(+id.slice(7));
      else if (actions[id]) actions[id]();
      else section(id);
    });
    nativeEB.open("startup").then(async (launch) => {
      if (launch) requestOpen("launch");
      else if (await nativeEB.recover()) {
        menuTitle("Unsaved project found");
        action("Recover project", () => requestOpen("recover"));
        action("Later", () => {});
      }
    });
    setInterval(() => flush().catch((e) => notify(e.message)), 5000);
    document.addEventListener("change", () => {
      if (!restricted() && !agent.active()) nativeEB.dirty();
    });
  }
  window.eb.studio = {
    flush: () => flush(true),
    project,
    changed: () => !agent.active() && fingerprint() !== saved,
    snapshot,
    section,
    select,
    add,
    save,
    openProject,
    cine,
    openTimeline,
    empty: space.empty,
  };
  return space;
}
