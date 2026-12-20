import * as T from "three/webgpu";
import {
  wgslFn,
  uniform,
  vec4,
  uv,
  output,
  normalWorldGeometry,
  mrt,
  getViewPosition,
  renderOutput,
} from "three/tsl";
import shader from "./print.wgsl?raw";
import { skyline } from "./skyline.js";

const $ = (id) => document.getElementById(id);
const styles = {
  Afterglow: ["#18132f", "#514577", "#ff8651", "#fff0bd"],
  "Blue hour": ["#090e27", "#284784", "#5dcad6", "#fff0d2"],
  Newsprint: ["#201d20", "#6c5b53", "#cca06a", "#fff1cd"],
  "Cherry ink": ["#1f1225", "#802f62", "#ff4958", "#ffe2b5"],
};
const schema = [
  [
    "Color & light",
    [
      ["grade", "Palette mix", 0.9],
      ["contrast", "Contrast", 1.19, 0.5, 2],
      ["sat", "Saturation", 1.08, 0, 2],
      ["protect", "Subject color", 0.6],
      ["steps", "Tone bands", 0.47],
      ["levels", "Band count", 7, 3, 16, 1],
      ["sky", "Painted sky", 1],
      ["sunset", "Sun disc & glow", 0.8, 0, 1.5],
      ["lights", "Highlight lift", 0.71, 0, 2],
      ["fog", "Distance haze", 0.88, 0, 2],
      ["near", "Haze start", 5, 0, 20, 0.5],
    ],
  ],
  [
    "Linework",
    [
      ["edge", "Silhouette ink", 0.93],
      ["keyline", "Gold keyline", 0.85, 0, 2],
      ["width", "Line width", 1.6, 0.5, 5, 0.1],
      ["crease", "Crease ink", 0.43],
      ["rim", "Sunlit rim", 0.8, 0, 2],
    ],
  ],
  [
    "Surface",
    [
      ["dots", "Halftone", 0.73],
      ["pitch", "Dot pitch", 6, 3, 18, 0.5],
      ["hatch", "Crosshatching", 0.59],
      ["frequency", "Lines per unit", 18, 4, 44, 1],
      ["angle", "Hatch angle", 42, 0, 180, 1],
      ["brush", "Brush texture", 0.54, 0, 2],
    ],
  ],
  [
    "Print finish",
    [
      ["fringe", "Plate separation", 0.85, 0, 2],
      ["shift", "Plate offset", 3.4, 1, 10, 0.1],
      ["grain", "Paper grain", 0.34],
      ["grainSize", "Grain size", 1, 1, 4, 0.25],
    ],
  ],
  [
    "Action",
    [
      ["echo", "Silhouette echo", 0.82],
      ["echoAngle", "Echo direction", -18, -180, 180, 1],
      ["travel", "Echo spacing", 16, 2, 60, 1],
      ["speed", "Speed lines", 0.92],
      ["rays", "Line count", 224, 48, 420, 1],
      ["length", "Line reach", 0.84, 0, 1],
      ["pulse", "Animation rate", 0.85, 0, 2],
    ],
  ],
];
const toggleKeys = new Set([
  "speed",
  "echo",
  "grade",
  "steps",
  "sky",
  "sunset",
  "lights",
  "keyline",
  "fog",
  "edge",
  "crease",
  "rim",
  "dots",
  "hatch",
  "brush",
  "fringe",
  "grain",
]);
const fields = schema.flatMap((g) => g[1]);
const initial = () => ({
  preset: "Afterglow",
  colors: [...styles.Afterglow],
  mix: 1,
  city: true,
  off: ["echo", "speed"],
  ...Object.fromEntries(fields.map(([k, , v]) => [k, v])),
});
export function createIllustration({
  scene,
  source,
  camera,
  depth,
  subject,
  refresh,
}) {
  const city = skyline();
  scene.add(city);
  const marker = uniform(0).onObjectUpdate(({ object }) =>
    object?.userData?.ebSubject === true ? 1 : 0,
  );
  const info = source.getTextureNode("inkInfo");
  source.setMRT(mrt({ output, inkInfo: vec4(normalWorldGeometry, marker) }));
  const paint = wgslFn(shader);
  const view = getViewPosition(
    uv(),
    depth.r,
    uniform(camera.projectionMatrixInverse),
  );
  const matrix = uniform(camera.matrixWorld);
  const world = matrix.mul(vec4(view, 1)).xyz;
  const eye = uniform(camera.position);
  const colors = Array.from({ length: 4 }, () => uniform(new T.Vector3()));
  const knobs = Array.from({ length: 7 }, () => uniform(new T.Vector4()));
  let model = subject,
    values = initial(),
    split = false,
    enabled = true;
  function mount(obj) {
    model = obj;
    model.traverse((child) => {
      child.userData.ebSubject = true;
    });
  }
  mount(subject);
  function update() {
    const v = values,
      amount = (k) => (v.off.includes(k) ? 0 : v[k]);
    v.colors.forEach((c, i) => {
      const hex = parseInt(c.slice(1), 16);
      colors[i].value
        .set(hex >> 16, (hex >> 8) & 255, hex & 255)
        .divideScalar(255);
    });
    knobs[0].value.set(amount("grade"), amount("steps"), v.sat, v.contrast);
    knobs[1].value.set(
      amount("dots"),
      amount("hatch"),
      amount("sky"),
      amount("brush"),
    );
    knobs[2].value.set(
      amount("fog"),
      amount("fringe"),
      amount("grain"),
      amount("sunset"),
    );
    knobs[3].value.set(
      amount("edge"),
      amount("crease"),
      amount("rim"),
      v.width,
    );
    knobs[4].value.set(
      v.pitch,
      v.frequency,
      (v.angle * Math.PI) / 180,
      v.levels,
    );
    knobs[5].value.set(
      model.rotation.y,
      2 * Math.tan((camera.fov * Math.PI) / 360),
      amount("keyline"),
      amount("lights"),
    );
    knobs[6].value.set(v.protect, v.shift, v.near, v.grainSize);
    motion.value.set(amount("speed"), v.rays, v.length, 0);
    action.value.set(
      amount("echo"),
      (v.echoAngle * Math.PI) / 180,
      v.travel,
      0,
    );
    compare.value.set(v.mix, +$("wipe").value / 100, split ? 1 : 0, 0);
    city.visible = enabled && v.city;
  }
  const motion = uniform(new T.Vector4()),
    action = uniform(new T.Vector4());
  const compare = uniform(new T.Vector4());
  function compose(input) {
    return paint(
      renderOutput(input),
      uv(),
      world,
      eye,
      info,
      depth,
      ...colors,
      ...knobs.slice(0, 6),
      compare,
      knobs[6],
      motion,
      action,
    );
  }
  function sync() {
    $("palette").value = values.preset;
    $("city").checked = values.city;
    for (let i = 0; i < 4; i++) $("color" + i).value = values.colors[i];
    for (const [k] of [["mix"], ...fields]) {
      const el = $("art-" + k);
      el.value = values[k];
      $("value-" + k).textContent = el.value;
      if (toggleKeys.has(k)) {
        const on = !values.off.includes(k);
        $("toggle-" + k).checked = on;
        el.disabled = !on;
      }
    }
    update();
  }
  const panel = $("artControls");
  function row([k, name, v, min = 0, max = 1, step = 0.01]) {
    const item = document.createElement("div");
    item.className = "artRow";
    item.innerHTML = `<div class="line"><label for="art-${k}">${name}</label><output id="value-${k}"></output>${toggleKeys.has(k) ? `<input type="checkbox" aria-label="Enable ${name}" id="toggle-${k}">` : ""}</div><input type="range" id="art-${k}" min="${min}" max="${max}" step="${step}">`;
    panel.append(item);
    const el = $("art-" + k);
    el.oninput = () => {
      values[k] = +el.value;
      $("value-" + k).textContent = el.value;
      update();
    };
    if (toggleKeys.has(k))
      $("toggle-" + k).onchange = (e) => {
        values.off = values.off.filter((key) => key !== k);
        if (!e.target.checked) values.off.push(k);
        sync();
      };
    el.ondblclick = () => {
      values[k] = v;
      values.off = values.off.filter((key) => key !== k);
      sync();
    };
  }
  row(["mix", "Style strength", 1]);
  for (const name of Object.keys(styles))
    $("palette").add(new Option(name, name));
  $("palette").onchange = (e) => {
    values.preset = e.target.value;
    values.colors = [...styles[values.preset]];
    sync();
  };
  ["Ink", "Shadows", "Light", "Paper"].forEach((name, i) => {
    const elem = document.createElement("input");
    elem.type = "color";
    elem.id = "color" + i;
    elem.title = name;
    elem.setAttribute("aria-label", name + " color");
    elem.oninput = () => {
      values.colors[i] = elem.value;
      update();
    };
    $("swatches").append(elem);
  });
  for (const [group, items] of schema) {
    const head = document.createElement("h3");
    head.textContent = group;
    panel.append(head);
    const jump = document.createElement("button");
    jump.textContent = group.split(" ")[0].replace("Linework", "Ink");
    jump.onclick = () => head.scrollIntoView({ block: "start" });
    $("jump").append(jump);
    items.forEach(row);
  }
  $("city").onchange = (e) => {
    values.city = e.target.checked;
    update();
  };
  $("wipe").oninput = () => {
    $("wipeBar").style.left = $("wipe").value + "%";
    update();
  };
  function splitAt(on) {
    split = on;
    $("split").setAttribute("aria-pressed", on);
    $("wipeUI").hidden = !on;
    $("wipeBar").hidden = !on;
    update();
  }
  $("split").onclick = () => splitAt(!split);
  $("resetStyle").onclick = () => {
    values = initial();
    sync();
    splitAt(false);
  };
  sync();
  return {
    compose,
    mount,
    set(on) {
      enabled = on;
      if (!on) splitAt(false);
      $("styleEnabled").checked = on;
      $("artSettings").disabled = !on;
      $("split").disabled = !on;
      update();
    },
    frame(exporting, time) {
      motion.value.w = time * values.pulse;
      knobs[5].value.x = model.rotation.y;
      knobs[5].value.y = 2 * Math.tan((camera.fov * Math.PI) / 360);
      compare.value.z = split && !exporting ? 1 : 0;
    },
    snapshot: () => structuredClone(values),
    load(data) {
      values = initial();
      if (data) {
        if (Object.hasOwn(styles, data.preset)) values.preset = data.preset;
        if (
          Array.isArray(data.colors) &&
          data.colors.length === 4 &&
          data.colors.every((c) => /^#[a-f0-9]{6}$/i.test(c))
        )
          values.colors = [...data.colors];
        if (Array.isArray(data.off))
          values.off = data.off.filter((k) => toggleKeys.has(k));
        values.city = data.city === true;
        for (const [k, , , min = 0, max = 1] of [["mix"], ...fields])
          if (Number.isFinite(data[k]))
            values[k] = T.MathUtils.clamp(data[k], min, max);
      }
      splitAt(false);
      sync();
    },
  };
}
