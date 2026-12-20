import { createIllustration } from "./illustration.js";
import { summarizePass, formatComparison, median } from "./benchmark.js";
import { bakeGallery } from "./bake.js";
import { createStudio } from "./studio.js";
import { frameTimer } from "./timer.js";
import * as T from "three/webgpu";
import {
  Fn,
  vec2,
  textureSize,
  perspectiveDepthToViewZ,
  pass,
  vec4,
  uniform,
  uv,
  smoothstep,
  float,
} from "three/tsl";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

import { ao } from "three/addons/tsl/display/GTAONode.js";
import { ssgi } from "three/addons/tsl/display/SSGINode.js";
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import { dof } from "three/addons/tsl/display/DepthOfFieldNode.js";
import { fxaa } from "three/addons/tsl/display/FXAANode.js";
import { buildGallery } from "./gallery.js";

const $ = (id) => document.getElementById(id);
const passes = [
  [
    "ink",
    "Illustration",
    true,
    "Palette, linework and surface print. Open Style to tune each effect.",
    "M4 20l4-1L21 6l-3-3L5 16z M13 8l3 3",
  ],
  [
    "env",
    "Studio lighting",
    true,
    "PMREM • The studio panorama adds broad reflections to the copper and steel. Look for the tall windows in the sphere.",
    "M12 2a10 10 0 1 0 .01 0 M2 12h20 M12 2q-10 10 0 20 10-10 0-20",
  ],
  [
    "shadow",
    "Sun shadows",
    true,
    "2048² PCF • The columns and sculpture cast shadows. The sun still lights surfaces when shadows are off.",
    "M3 20L12 4l9 16Z M12 4v16 M12 15l4-4 M12 20l6-6",
  ],
  [
    "ao",
    "Ambient occlusion",
    true,
    "GTAO • Half-resolution contact shading. Inspect the plinth at floor level and the inner folds of the knot.",
    "M12 3a8 8 0 1 0 .01 0 M3 21h18 M12 3v16",
  ],
  [
    "bake",
    "Baked bounce",
    true,
    "One diffuse bounce from the static gallery. Computed once on the GPU. Imported objects receive light but do not contribute to the bake.",
    "M3 7l9-5 9 5v10l-9 5-9-5Z M3 7l9 5 9-5 M12 12v10",
  ],
  [
    "gi",
    "Screen-space GI",
    false,
    "SSGI • Filtered one-third-resolution bounce from visible surfaces. Watch for warm color bleeding. Offscreen light is missing and fine noise can appear.",
    "M2 6l9 12 9-12 M14 6h6v6 M3 21h18",
  ],
  [
    "bloom",
    "Bloom",
    true,
    "HDR • Light spills from bright highlights. Look at the sunlit metal edges and the sky.",
    "M12 1Q12 12 1 12Q12 12 12 23Q12 12 23 12Q12 12 12 1",
  ],
  [
    "dof",
    "Depth of field",
    false,
    "Bokeh • Focus follows the orbit target. Try Close-up to see the architecture soften behind the sculpture.",
    "M12 2a10 10 0 1 0 .01 0 M3 8h12l6 9 M21 8l-6 9H3 M9 17l6-14",
  ],
  [
    "aa",
    "Anti-aliasing",
    true,
    "FXAA • Smooths high-contrast scene edges before the lens effects. Inspect the ribs at 1×.",
    "M3 20h6v-6h6V8h6 M3 14L15 2",
  ],
  [
    "tone",
    "AgX tone mapping",
    true,
    "AgX • Compresses HDR highlights for display. Switch off to see clipped whites and more saturated colors.",
    "M12 2a10 10 0 1 0 .01 0 M12 2v20 M12 7h8 M12 11h10 M12 15h9 M12 19h7",
  ],
  [
    "vignette",
    "Vignette",
    true,
    "Lens falloff • Darkens the corners in the final composite. This shares a draw with the display transform.",
    "M2 5h20v14H2Z M12 7a5 5 0 1 0 .01 0",
  ],
];
const defaults = Object.fromEntries(
  passes.map(([key, , enabled]) => [key, enabled]),
);
let state = { ...defaults },
  base = false,
  job = null,
  ready = false;
const disabled = Object.fromEntries(Object.keys(state).map((k) => [k, false]));
const view = $("view"),
  camera = new T.PerspectiveCamera(39, 1, 0.1, 60);
let timer, renderer, controls, apply, focus, pipeline, hasGPU;
function explain(key) {
  const [, name, , desc] = passes.find((p) => p[0] === key);
  $("name").textContent = name;
  $("description").textContent = desc;
  document
    .querySelectorAll(".row")
    .forEach((r) => r.classList.toggle("active", r.id === key));
}
for (const [i, [key, name, , , path]] of passes.entries()) {
  if (i === 1 || i === 6)
    $("list").insertAdjacentHTML(
      "beforeend",
      "<h3>" + (i === 6 ? "Post-processing" : "Lighting & shading") + "</h3>",
    );
  $("list").insertAdjacentHTML(
    "beforeend",
    `<div class="row" id="${key}"><button class="info"><svg viewBox="0 0 24 24"><path d="${path}"/></svg>${name}</button><button role="switch" aria-label="${name}" class="switch"></button></div>`,
  );
  $("which").add(new Option(name, key));
  const row = $(key);
  row.onclick = () => {
    if (!ready || job) return;
    explain(key);
    base = false;
    state[key] = !state[key];
    refresh();
  };
  row.onmouseenter = () => explain(key);
  row.onfocusin = () => explain(key);
}
explain("env");
function refresh() {
  const config = base ? disabled : state;
  for (const [key] of passes)
    $(key).lastChild.setAttribute("aria-checked", config[key]);
  $("count").textContent =
    Object.values(config).filter(Boolean).length +
    " / " +
    passes.length +
    " ON";
  $("compare").setAttribute("aria-pressed", base);
  $("compare").textContent = base ? "◐  Restore passes" : "◐  Base view";
  if (ready) apply(config);
  clearStats();
}
let studio, art;
$("styleEnabled").onchange = (e) => {
  state.ink = e.target.checked;
  base = false;
  refresh();
};
async function makePipeline() {
  const { scene, sun, env, subject } = buildGallery();
  pipeline = new T.RenderPipeline(renderer);
  const source = pass(scene, camera);
  const color = source.getTextureNode(),
    depth = source.getTextureNode("depth");
  art = createIllustration({ scene, source, camera, depth, subject, refresh });
  const baked = await bakeGallery(renderer.backend.device, camera, depth);
  $("bakeTime").textContent = Math.round(baked.ms) + " ms bake";
  const bakeGain = uniform(1);
  const contact = ao(depth, null, camera);
  contact.resolutionScale = 0.5;
  contact.radius.value = 0.58;
  contact.samples.value = 12;
  const indirect = ssgi(color, depth, null, camera);
  indirect.resolutionScale = 1 / 3;
  indirect.sliceCount.value = 2;
  indirect.stepCount.value = 6;
  indirect.useTemporalFiltering = false;
  indirect.giIntensity.value = 2;
  // The GI texture is packed RGB, so filter in the composite without copying
  // it to an incompatible RGBA target. Downweight samples across depth edges.
  const bounce = Fn(() => {
    const gi = indirect.getGINode();
    const step = vec2(1).div(vec2(textureSize(gi)));
    const zAt = (p) =>
      perspectiveDepthToViewZ(depth.sample(p).r, camera.near, camera.far);
    const z = zAt(uv()).toVar();
    const sum = gi.rgb.toVar();
    const weights = float(1).toVar();
    for (let i = 0; i < 8; i++) {
      const angle = i * 2.4;
      const radius = Math.sqrt(i + 1) * 0.97;
      const sampleUV = uv().add(
        step.mul(vec2(Math.cos(angle) * radius, Math.sin(angle) * radius)),
      );
      const weight = float(1)
        .div(zAt(sampleUV).sub(z).abs().mul(18).add(1))
        .toVar();
      sum.addAssign(gi.sample(sampleUV).rgb.mul(weight));
      weights.addAssign(weight);
    }
    return sum.div(weights);
  })();
  const halo = bloom(color, 0.29, 0.46, 1.05);
  const antialiased = fxaa(color);
  focus = uniform(7);
  // Share intermediate textures across configurations. Unreferenced branches are skipped.
  const blur = [color, antialiased].map((input) =>
    dof(input, source.getViewZNode(), focus, 2.2, 4),
  );
  const falloff = float(1).sub(
    smoothstep(0.16, 0.74, uv().sub(0.5).length()).mul(0.42),
  );
  studio = createStudio({
    art,
    scene,
    sun,
    subject,
    camera,
    controls,
    renderer,
    bakeGain,
    halo,
    contact,
    home,
    resize,
    refresh,
    snapshot: () => ({ ...state }),
    restore: (v) => {
      state = { ...v };
      base = false;
    },
    busy: () => !!job,
  });
  const variants = new Map();
  apply = (c) => {
    scene.environment = c.env ? env : null;
    if (sun.castShadow !== c.shadow) sun.shadow.needsUpdate = true;
    sun.castShadow = c.shadow;
    renderer.toneMapping = c.tone ? T.AgXToneMapping : T.NoToneMapping;
    art.set(c.ink);
    pipeline.outputColorTransform = !c.ink;
    const key = [
      c.ink,
      c.bake,
      c.aa,
      c.dof,
      c.gi,
      c.ao,
      c.bloom,
      c.vignette,
    ].join();
    if (!variants.has(key)) {
      let rgb = (c.dof ? blur[+c.aa] : c.aa ? antialiased : color).rgb;
      if (c.bake)
        rgb = rgb.add(
          baked.node.mul(bakeGain).mul(color.rgb.clamp(0, 1).sqrt()),
        );
      if (c.gi) rgb = rgb.add(bounce.rgb.mul(color.rgb.clamp(0, 1).sqrt()));
      if (c.ao) rgb = rgb.mul(contact.r);
      if (c.bloom) rgb = rgb.add(halo.rgb);
      if (c.vignette) rgb = rgb.mul(falloff);
      const input = vec4(rgb, 1);
      variants.set(key, c.ink ? art.compose(input) : input);
    }
    pipeline.outputNode = variants.get(key);
    pipeline.needsUpdate = true;
  };
}
function home() {
  const [x, y, z, h] = [
    [2.65, 3.05, 7.85, 2.03],
    [1.6, 2.52, 3.75, 2.17],
    [-2.9, 1.62, 6, 2.18],
    [4.22, 2.62, 4.32, 2.18],
  ][$("camera").selectedIndex];
  camera.position.set(x, y, z);
  controls.target.set(0, h, 0);
  controls.update();
}
function resize() {
  if (!ready || studio?.isRendering()) return;
  if (job) finish("Stopped because the viewport changed.");
  const w = view.clientWidth,
    h = view.clientHeight;
  camera.aspect = w / h;
  camera.fov = camera.aspect < 1 ? Math.min(79, 39 / camera.aspect) : 39;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(+$("scale").value);
  renderer.setSize(w, h, false);
  $("size").textContent =
    renderer.domElement.width + " × " + renderer.domElement.height + " px";
  clearStats();
}
$("scale").onchange = resize;
$("camera").onchange = $("home").onclick = () => {
  if (ready) home();
};
$("reset").onclick = () => {
  state = { ...defaults };
  base = false;
  $("camera").selectedIndex = 0;
  $("scale").value = 1;
  if (ready) {
    studio.reset();
    art.load();
    home();
    resize();
  }
  refresh();
};
$("compare").onclick = () => {
  base = !base;
  refresh();
};
$("full").onclick = () =>
  document.fullscreenElement
    ? document.exitFullscreen()
    : view.requestFullscreen();
const history = [],
  graph = $("graph"),
  ctx = graph.getContext("2d");
let last = 0,
  display = 0,
  gpu = null,
  epoch = 0;
function clearStats() {
  history.length = 0;
  gpu = null;
  last = 0;
  epoch++;
  $("gpu").textContent = "—";
}
function meters(t) {
  if (t - display < 220 || !history.length) return;
  display = t;
  const recent = history.slice(-45);
  const avg = (i) => {
    const data = recent.map((a) => a[i]).filter(Number.isFinite);
    if (i === 1) return median(data);
    return data.reduce((a, b) => a + b, 0) / data.length;
  };
  $("fps").textContent = Math.round(1000 / avg(0));
  $("ms").textContent = avg(0).toFixed(1);
  $("gpu").textContent = Number.isFinite(avg(1)) ? avg(1).toFixed(2) : "—";
  $("calls").textContent = renderer.info.render.drawCalls;
  $("tris").textContent =
    (renderer.info.render.triangles / 1000).toFixed(1) + "k";
  const w = (graph.width = graph.clientWidth * 2),
    h = (graph.height = graph.clientHeight * 2);
  ctx.strokeStyle = "#494a4e";
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(0, h / 2);
  ctx.lineTo(w, h / 2);
  ctx.stroke();
  ctx.setLineDash([]);
  for (const [i, col] of ["#ff8049", "#72d7cb"].entries()) {
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    history.forEach((d, j) => {
      if (Number.isFinite(d[i]))
        ctx.lineTo(
          w * (1 - (history.length - j) / 240),
          Math.max(2, h * (1 - d[i] / 33.34)),
        );
    });
    ctx.stroke();
  }
}
$("run").onclick = () => {
  base = false;
  refresh();
  $("bench").showModal();
};
$("close").onclick = () => $("bench").close();
$("bench").onclose = () => {
  if (job) finish("Test cancelled.");
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden && job) finish("Stopped because the tab was hidden.");
  clearStats();
});
const progress = document.querySelector("progress"),
  rows = document.querySelector("tbody");
$("start").onclick = () => {
  if (job) return finish("Test stopped.");
  controls.enabled = false;
  rows.replaceChildren();
  $("export").hidden = true;
  const setup = {
    timestamp: new Date().toISOString(),
    resolution: [
      $("view").querySelector("canvas").width,
      renderer.domElement.height,
    ],
    camera: {
      position: camera.position.toArray(),
      target: controls.target.toArray(),
      fov: camera.fov,
    },
    settings: { ...state },
    studio: studio.metadata(),
    three: T.REVISION,
    protocol:
      "Off, on, on, off. Each trial skips 20 frames then collects 30 frame intervals. Timings in ms.",
    trials: [],
  };
  $("export").onclick = () => {
    const a = document.createElement("a");
    a.download =
      "eb-engine-" +
      setup.timestamp.slice(0, 19).replaceAll(":", "-") +
      ".json";
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(setup, null, 2)], { type: "application/json" }),
    );
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const tests = passes.filter(
    ([k]) => $("which").value === "all" || $("which").value === k,
  );
  job = { tests, index: 0, on: false, part: 0, setup };
  $("note").textContent =
    $("size").textContent +
    " · " +
    (hasGPU
      ? "Off / On show GPU render ms."
      : "GPU timestamps unavailable. Off / On show frame ms.") +
    " Frame time includes refresh limits. Two rounds in reverse order, 30 frames per state per round. * = small relative to noise or inconsistent between rounds. — = insufficient data.";
  $("start").textContent = "Stop";
  $("which").disabled = true;
  phase();
};
function phase() {
  const [key, name] = job.tests[job.index];
  job.frames = [];
  job.times = [];
  job.n = 0;
  $("report").textContent =
    name +
    " • " +
    (job.on ? "On" : "Off") +
    " • Round " +
    (1 + Math.floor(job.part / 2)) +
    "/2 • " +
    (job.index + 1) +
    " of " +
    job.tests.length;
  apply({ ...state, [key]: job.on });
  clearStats();
}
function finish(text) {
  job = null;
  controls.enabled = true;
  $("start").textContent = "Run test";
  $("which").disabled = false;
  $("report").textContent = text;
  refresh();
}
function sample(dt) {
  const j = job;
  j.n++;
  if (j.n > 20) j.frames.push(dt);
  progress.value = (4 * j.index + j.part + j.n / 50) / (4 * j.tests.length);
  if (j.n < 50) return;
  j.setup.trials.push({
    pass: j.tests[j.index][1],
    enabled: j.on,
    frameMs: j.frames,
    gpuMs: j.times,
  });
  if (++j.part < 4) {
    j.on = j.part !== 3;
    phase();
    return;
  }
  const result = summarizePass(j.setup.trials.slice(-4));
  (j.setup.summaries ??= []).push(result);
  const values = formatComparison(result, hasGPU);
  j.part = 0;
  $("export").hidden = false;
  const row = rows.insertRow();
  for (const value of [j.tests[j.index][1], ...values])
    row.insertCell().textContent = value;
  if (++j.index === j.tests.length)
    return finish("Complete • Original settings restored. All times in ms.");
  j.on = false;
  phase();
}
function fail(e) {
  console.error(e);
  $("loading").hidden = false;
  $("loading").textContent = e.message;
  $("status").textContent = "Unavailable";
  $("status").className = "";
  $("run").disabled = true;
}
function render(t) {
  try {
    const dt = last ? t - last : 0;
    last = t;
    studio.beforeRender();
    art.frame(studio.isRendering(), studio.exportTime() ?? t / 1000);
    focus.value = camera.position.distanceTo(controls.target);
    renderer.info.reset();
    timer?.begin();
    pipeline.render();
    studio.afterRender();
    const token = epoch,
      collect = job && job.n >= 20 && job.n < 50;
    if (hasGPU)
      timer
        .end()
        .then((ms) => {
          if (token !== epoch || !Number.isFinite(ms) || ms <= 0) return;
          gpu = ms;
          if (collect && job) job.times.push(ms);
        })
        .catch(() => {
          hasGPU = false;
          timer = null;
          gpu = null;
        });
    if (dt > 0 && !studio.isRendering()) {
      history.push([dt, gpu]);
      if (history.length > 240) history.shift();
      meters(t);
      if (job) sample(dt);
    }
    $("loading").hidden = true;
    requestAnimationFrame(render);
  } catch (e) {
    fail(e);
  }
}
async function init() {
  refresh();
  if (!navigator.gpu || !(await navigator.gpu.requestAdapter()))
    throw Error(
      "WebGPU is unavailable. Open this localhost link in Chrome with hardware acceleration enabled.",
    );
  renderer = new T.WebGPURenderer({ trackTimestamp: true, antialias: false });
  await renderer.init();
  if (!renderer.backend.isWebGPUBackend)
    throw Error("WebGPU initialization failed. Check hardware acceleration.");
  timer = frameTimer(renderer.backend);
  hasGPU = !!timer;
  renderer.info.autoReset = false;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  view.append(renderer.domElement);
  controls = new OrbitControls(camera, renderer.domElement);
  controls.minDistance = 2.3;
  controls.maxDistance = 10;
  controls.maxPolarAngle = 1.71;
  home();
  await makePipeline();
  ready = true;
  resize();
  refresh();
  new ResizeObserver(resize).observe(view);
  $("status").textContent = "WebGPU";
  $("status").className = "ok";
  if (!hasGPU)
    $("gpu").parentElement.title =
      "Timestamp queries unavailable in this browser";
  $("run").disabled = false;
  $("styleTab").click();
  requestAnimationFrame(render);
}
init().catch(fail);
