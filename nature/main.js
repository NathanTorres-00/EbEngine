import { motionField } from "./motion.js";
import { explore, exploreDefaults } from "./explore.js";
import { solar } from "./erosion.js";
import { installPhase, phaseDefaults, groups } from "./phase.js";
import { graph } from "../engine/runtime.js";
import { parameters } from "./parameters.js";
import { attachCommands } from "../engine/agent.js";
import { adaptiveQuality } from "../engine/quality.js";
import { specs, bindSettings } from "../engine/controls.js";
import { profiler } from "../engine/profiler.js";
import { fieldAssets } from "./field.js";
import { screenGI } from "./screenGI.js";
import { loadRelief } from "./relief.js";
import airSource from "./atmosphere.wgsl?raw";
import { loadScans } from "./scans.js";
import { finish } from "./finish.js";
import { measureSweep } from "./measure.js";

import * as T from "three/webgpu";
import { ao } from "three/addons/tsl/display/GTAONode.js";
import { dof } from "three/addons/tsl/display/DepthOfFieldNode.js";
import { uniform, pass, wgslFn, uv, sampler } from "three/tsl";
import { buildValley } from "./valley.js";
import { skyWorld } from "./sky.js";
import { river } from "./water.js";
import { createOutput } from "../output.js";
import { frameTimer } from "../timer.js";

// During the uncapped test allow at most two submitted frames. The next frame
// waits for a completion fence from the previous pair, bounding queue growth.
const syncGPU = new URLSearchParams(location.search).has("syncGPU");
let previousFrame = Promise.resolve();
const $ = (id) => document.getElementById(id);
const landscape = new T.Group(),
  original = new T.Group();
const light = {
  lensSamples: uniform(16),
  optics: uniform(new T.Vector4(0, 4, 10, 20.25)),
  motion: uniform(0),
  defocus: uniform(1),
  grade: uniform(new T.Vector4(0, 1, 1, 0)),
  previousLens: uniform(new T.Matrix4()),
  direction: uniform(new T.Vector3(...solar(10.5))),
  ...Object.fromEntries(
    Object.entries({ ...phaseDefaults, ...exploreDefaults }).map(([k, v]) => [
      k,
      uniform(v),
    ]),
  ),
  specimens: uniform(1),
  leafDetail: uniform(1),
  ssgi: uniform(1.25),
  giSteps: uniform(8),
  giHistory: uniform(8),
  giOnly: uniform(0),
  cliffs: uniform(1),
  micro: uniform(1),
  moving: uniform(1),
  displacement: uniform(1),
  blades: uniform(0.85),
  atmosphere: uniform(0.6),
  subsurface: uniform(1),
  scanned: uniform(0.93),
  willow: uniform(1),
  branching: uniform(1),
  habitat: uniform(1),
  footprint: uniform(1),
  lupines: uniform(0.7),
  daisies: uniform(0.8),
  ferns: uniform(0.8),
  reeds: uniform(0.75),
  pbr: uniform(1),
  rough: uniform(1),
  wet: uniform(0.9),
  bark: uniform(1),
  plants: uniform(1),
  caustic: uniform(1.2),
  history: uniform(6),
  film: uniform(1),
  ev: uniform(0.12),
  knee: uniform(0.61),
  bounce: uniform(1.2),
  rays: uniform(16),
  transmission: uniform(1),
  foliage: uniform(1),
  mist: uniform(1),
  steps: uniform(40),
  cover: uniform(1),
  trace: uniform(1),
  sun: uniform(1),
  contact: uniform(0.76),
  texture: uniform(1),
  reflection: uniform(1),
  canopy: uniform(1),
};
let lens, benchmark, renderPhoto;
const aperture = uniform(3);
const defaults = {
  ...phaseDefaults,
  ...exploreDefaults,
  blur: 3,
  anime: 0,
  specimens: 1,
  leafDetail: 1,
  ssgi: 1.25,
  giSteps: 8,
  giHistory: 8,
  giOnly: 0,
  cliffs: 1,
  micro: 1,
  moving: 1,
  displacement: 1,
  blades: 0.85,
  atmosphere: 0.6,
  subsurface: 1,
  scanned: 0.93,
  willow: 1,
  branching: 1,
  habitat: 1,
  footprint: 1,
  lupines: 0.7,
  daisies: 0.8,
  ferns: 0.8,
  reeds: 0.75,
  pbr: 1,
  rough: 1,
  wet: 0.9,
  bark: 1,
  plants: 1,
  caustic: 1.2,
  history: 6,
  film: 1,
  ev: 0.12,
  knee: 0.61,
  bounce: 1.2,
  rays: 16,
  transmission: 1,
  foliage: 1,
  mist: 1,
  steps: 40,
  cover: 1,
  trace: 1,
  sun: 1,
  contact: 0.76,
  texture: 1,
  reflection: 1,
  canopy: 1,
  cloudSize: 1,
  density: 1.2,
  quality: 216,
  tilt: 10.8,
  wind: 1,
  haze: 0.00215,
};
const state = { ...defaults };
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(48, 1, 0.14, 3100);
const controls = { target: new T.Vector3(), enabled: true, update: orient };
const time = uniform(0),
  anime = uniform(1),
  wind = uniform(1);
const renderer = new T.WebGPURenderer({
  trackTimestamp: true,
  antialias: false,
});
const view = $("view");
const governor = adaptiveQuality();
const fieldMotion = motionField(renderer, camera);
let objectLens;
let navigation, editor;
let lastTilt = 0,
  route,
  source,
  latestGPU = 0,
  lastHeading = 0,
  qualityLabel = "",
  tuning,
  profile,
  output,
  sky,
  mirror,
  timer,
  dirty = true,
  changed = true,
  loading = false,
  heading = 0,
  zoom = 48,
  cloudFile;
let settle = 0,
  refreshGI = true;
let last = 0,
  frames = 0,
  gpu = [],
  tick = 0;
function orient() {
  const a = (state.tilt * Math.PI) / 180;
  controls.target
    .set(
      Math.sin(heading) * Math.cos(a),
      Math.sin(a),
      -Math.cos(heading) * Math.cos(a),
    )
    .add(camera.position);
  camera.lookAt(controls.target);
}
function resize() {
  if (output?.isRendering()) return;
  const w = view.clientWidth,
    h = view.clientHeight;
  renderer.setPixelRatio(+$("scale").value);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = zoom;
  camera.updateProjectionMatrix();
  $("size").textContent =
    renderer.domElement.width + " × " + renderer.domElement.height;
  changed = true;
}
function setValue(key, value) {
  state[key] = +value;
  if (
    Object.hasOwn(groups[0][1], key) ||
    ["rays", "cover", "bounce"].includes(key)
  )
    refreshGI = true;
  const el = $(key);
  if (el) {
    el.value = value;
    $(key + "Val").value =
      key === "haze" ? Math.round(value * 100000) / 10 : value;
  }
  if (key === "hour") light.direction.value.set(...solar(+value));
  if (
    [
      "cloudSize",
      "density",
      "hour",
      "cloudBounce",
      "silver",
      "skyBlue",
      "weather",
    ].includes(key)
  ) {
    dirty = true;
    settle = performance.now() + 110;
  }
  if (key === "tilt") orient();
  if (key === "ssgi")
    for (const child of ["giSteps", "giHistory", "giOnly"])
      $(child).disabled = !+value;
  if (key === "specimens" || key === "foliage") {
    $("leafDetail").disabled = !state.specimens || !state.foliage;
    $("specimens").disabled = $("moving").disabled = !state.foliage;
  }
  if (["specimens", "cliffs", "giOnly"].includes(key))
    $(key + "Val").value = +value ? "On" : "Off";
  if (key !== "tilt") light.resetGI = true;

  if (key === "plants")
    for (const k of ["lupines", "daisies", "ferns", "reeds"])
      $(k).disabled = +value === 0;
  if (key === "pbr") $("rough").disabled = $("wet").disabled = +value === 0;
  if (key === "branching" || key === "habitat")
    $(key + "Val").value = +value ? "On" : "Off";
  if (key === "foliage" || key === "bark")
    $("willow").disabled = !state.foliage || !state.bark;
  if (key === "pbr") $("scanned").disabled = !+value;
  if (key === "foliage")
    $("branching").disabled = $("bark").disabled = +value === 0;
  if (key === "bounce") $("rays").disabled = +value === 0;
  if (key === "foliage")
    $("subsurface").disabled = $("transmission").disabled = +value === 0;
  if (key === "film") $("knee").disabled = +value === 0;
  if (Object.hasOwn(light, key)) light[key].value = state[key];
  if (key === "foliage") $("foliageVal").value = state.foliage ? "On" : "Off";
  if (key === "history" && state.history === 1) $("historyVal").value = "Off";
  aperture.value = state.blur;
  wind.value = state.wind;
  if (scene.fog)
    scene.fog.density = state.haze * (landscape.visible ? 0.91 : 1);
  if (key !== "tilt") changed = true;
}
function mode(name) {
  const photo = name === "photo",
    cel = name === "cel";
  if (
    !photo &&
    ($("shotView").value !== "valley" ||
      camera.position.x !== 0 ||
      camera.position.z !== 0 ||
      camera.position.y !== 4.7 ||
      Math.abs(heading) > 0.55)
  )
    $("home").click();
  landscape.visible = photo;
  original.visible = !photo;
  $("species").hidden = !photo;
  if (!photo) navigation?.stop();
  $("pathOption").disabled = !photo;
  if (!photo && $("shot").value === "Camera path") $("shot").value = "Pan";
  $("journey").hidden = $("explore").hidden = !photo;
  $("phase").hidden = !photo;
  $("materials").hidden = !photo;
  $("treesSettings").hidden = !photo;
  $("finishSettings").hidden = !photo;
  $("sunSettings").hidden = !photo;
  $("blur").closest("label").hidden = cel;
  state.photo = photo;
  state.anime = anime.value = Number(cel);
  for (const id of ["cel", "anime", "photo"])
    $(id).setAttribute("aria-pressed", name === id);
  scene.fog.color.setHex(photo ? 0x8cadd0 : cel ? 0x94cbed : 0xa1bfd9);
  setValue("haze", state.haze);
  dirty = changed = true;
}
function bind() {
  installPhase();
  for (const [k, label, min, max, step, container] of parameters) {
    $(container).insertAdjacentHTML(
      "beforeend",
      `<label class="slider">${label}<output id="${k}Val"></output><input type="range" id="${k}" min="${min}" max="${max}" step="${step}"></label>`,
    );
    const input = $(k);
    input.oninput = () => setValue(k, input.value);
  }
  for (const key of Object.keys(state))
    if ($(key) && key !== "quality" && key !== "anime")
      setValue(key, state[key]);
  $("quality").onchange = () => {
    state.quality = +$("quality").value;
    dirty = true;
  };
  for (const id of ["cel", "anime", "photo"]) $(id).onclick = () => mode(id);
  $("scale").onchange = resize;
  const shots = {
    valley: [0, 4.7, 0, 0, defaults.tilt, 48, defaults.blur],
    meadow: [-8.43, 1.17, -20.3, 0.33, -4, 48, 0],
    bluff: [7, 2.4, -34, 0.53, 6, 47, 0],
    crown: [-6.1, 1.95, -14.8, -0.37, 14, 48, 0],
    grove: [-9.22, 2.03, -21.42, -0.165, 2, 38, 0],
    flowers: [-1.67, 4.79, -0.74, 0.12, -2, 36, 0],
    river: [-0.6, 1.3, -20, 0.1, -51, 54, 0],
    submerged: [2.8, -0.34, -22, 0, 36, 76, 0],
    shore: [-1.45, 1.17, -20, 0.44, -21, 47, 0],
  };
  $("shotView").onchange = () => {
    navigation?.stop();
    const [x, y, z, yaw, pitch, fov, blur] = shots[$("shotView").value];
    camera.position.set(x, y, z);
    heading = yaw;
    zoom = fov;
    setValue("tilt", pitch);
    setValue("blur", blur);
    resize();
  };
  $("home").onclick = () => {
    $("shotView").value = "valley";
    $("shotView").onchange();
  };
  $("reset").onclick = () => {
    navigation?.stop();
    tuning.reset();
    for (const key of [
      "cloudSize",
      "density",
      "haze",
      "wind",
      "blur",
      ...Object.keys(light).filter((key) => Object.hasOwn(defaults, key)),
    ])
      setValue(key, defaults[key]);
    $("quality").value = state.quality = defaults.quality;
    $("scale").value = 1;
    $("home").click();
    mode("photo");
  };
  const canvas = renderer.domElement;
  navigation = explore({
    canvas,
    state,
    expand: (v) => setValue("worldSize", v),
    light,
    blocked: () =>
      !controls.enabled ||
      !state.photo ||
      benchmark.active() ||
      output?.isRendering() ||
      !!route ||
      loading,
    read: () => [
      ...camera.position.toArray(),
      heading,
      state.tilt,
      zoom,
      state.blur,
      state.focusAt,
    ],
    write: ([x, y, z, a, b, f, blur, focus], smooth = false) => {
      if (smooth) {
        camera.position.set(x, y, z);
        heading = a;
        state.tilt = b;
        zoom = f;
        state.blur = aperture.value = blur;
        state.focusAt = light.focusAt.value = focus;
        orient();
        if (!light.optics.value.x) {
          camera.fov = f;
          camera.updateProjectionMatrix();
        }
        return;
      }
      camera.position.set(x, y, z);
      heading = a;
      setValue("tilt", Math.round(T.MathUtils.clamp(b, -63, 70) * 10) / 10);
      if (zoom !== f) {
        zoom = camera.fov = f;
        camera.updateProjectionMatrix();
      }
      state.blur = aperture.value = Math.round(blur * 4) / 4;
      state.focusAt = light.focusAt.value =
        Math.round(T.MathUtils.clamp(focus, 1, 60) * 2) / 2;
      for (const key of ["blur", "focusAt"])
        if (+$(key).value !== state[key]) {
          $(key).value = state[key];
          $(key + "Val").value = state[key];
        }
    },
  });
  window.eb.navigation = {
    ...navigation,
    pool: light.pool,
    floor: light.floorAt,
  };
  $("splashTest").onclick = () => light.splashAt(0.6, -23);
  canvas.onpointerdown = (e) => {
    editor?.cine.stop();
    if (e.shiftKey && landscape.visible) {
      const box = canvas.getBoundingClientRect();
      const ray = new T.Raycaster();
      ray.setFromCamera(
        new T.Vector2(
          ((e.clientX - box.left) * 2) / box.width - 1,
          1 - ((e.clientY - box.top) * 2) / box.height,
        ),
        camera,
      );
      const hit = ray.ray.intersectPlane(
        new T.Plane(new T.Vector3(0, 1, 0), 0),
        new T.Vector3(),
      );
      if (hit) light.splashAt(hit.x, hit.z);
      return;
    }
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (
      editor?.manipulating() ||
      !controls.enabled ||
      !canvas.hasPointerCapture(e.pointerId)
    )
      return;
    if (navigation.mode() === "cinema") navigation.stop();
    heading += e.movementX * 0.0018 * state.sensitivity;
    if (!state.photo) heading = T.MathUtils.clamp(heading, -0.55, 0.55);
    setValue(
      "tilt",
      Math.round(
        T.MathUtils.clamp(
          state.tilt - e.movementY * 0.1 * state.sensitivity,
          -63,
          70,
        ) * 10,
      ) / 10,
    );
  };
  canvas.onwheel = (e) => {
    e.preventDefault();
    if (navigation.mode() === "orbit") {
      setValue(
        "orbitRadius",
        Math.round(
          T.MathUtils.clamp(state.orbitRadius + e.deltaY * 0.02, 1, 60) * 2,
        ) / 2,
      );
      return;
    }
    if (editor?.cine.wheel(e.deltaY)) return;
    zoom = T.MathUtils.clamp(zoom + e.deltaY * 0.032, 18, 62);
    resize();
  };
  $("full").onclick = () =>
    document.fullscreenElement
      ? document.exitFullscreen()
      : view.requestFullscreen();
  $("open").onclick = () => $("file").click();
  $("file").onchange = (e) => {
    load(e.target.files[0]);
    e.target.value = "";
  };
  $("restore").onclick = () => load(null);
  for (const node of [view, $("drop")]) {
    node.ondragover = (e) => {
      e.preventDefault();
      $("drop").classList.add("drag");
    };
    node.ondragleave = () => $("drop").classList.remove("drag");
    node.ondrop = (e) => {
      e.preventDefault();
      $("drop").classList.remove("drag");
      load(e.dataTransfer.files[0]);
    };
  }
}
function volumeInfo(name, bytes, duration = "") {
  $("cloudName").textContent = name;
  $("volinfo").textContent =
    sky.info() + " · " + (bytes / 1048576).toFixed(1) + " MiB " + duration;
}
async function load(file) {
  if (benchmark.active() || loading || output.isRendering()) return;
  loading = true;
  $("output").disabled = true;
  $("open").disabled = $("restore").disabled = true;
  try {
    let data = cloudFile,
      elapsed = "";
    if (file) {
      if (/\.vdb$/i.test(file.name)) {
        $("volinfo").textContent =
          "Converting local volume… Keep this tab open.";
        const res = await fetch("/__eb/vdb", {
          method: "POST",
          headers: { "Content-Type": "application/x-openvdb" },
          body: file,
        });
        if (!res.ok)
          throw Error(
            res.status === 422
              ? await res.text()
              : "Start the local Vite server to load native OpenVDB.",
          );
        data = await res.arrayBuffer();
        elapsed = " · " + res.headers.get("X-Bake-Seconds") + " s";
      } else if (/\.ebv$/i.test(file.name) && file.size < 90000000)
        data = await file.arrayBuffer();
      else throw Error("Choose a .vdb or .ebv volume.");
    }
    sky.replace(data);
    dirty = true;
    volumeInfo(file?.name || "wdas_cloud.vdb", data.byteLength, elapsed);
  } catch (e) {
    $("volinfo").textContent = e.message;
  } finally {
    loading = false;
    $("output").disabled = false;
    $("open").disabled = $("restore").disabled = false;
  }
}
const photo = () => landscape.visible;
const pipeline = graph([
  {
    id: "visibility",
    enabled: photo,
    run: (ctx) => {
      const { opts, exporting } = ctx;
      const stationary =
        !changed && !ctx.moved && !exporting && state.history > 1;
      light.debugGrass.value = Number(opts.debugLOD);
      light.spatial(opts.terrainTiles, opts.rockTiles);
      ctx.visibility = light.updateMeadow(
        camera,
        state.blades,
        renderer,
        opts,
        stationary ? light.historyDepth : null,
      );
      light.updateStones(state.displacement);
      light.showTrees(state.foliage > 0);
      light.showPlants?.(state.plants);
      light.showCliffs();
      light.floor();
      light.uplands(camera);
      light.stream(camera);
      light.leaves();
    },
  },
  {
    id: "illumination",
    after: ["visibility"],
    enabled: photo,
    run: ({ q, opts, exporting }) => {
      light.renderMask(
        renderer,
        time.value,
        changed || exporting,
        Math.round(opts.maskSize * q.mask),
      );
      light.updateGI(renderer, refreshGI);
      refreshGI = false;
    },
  },
  {
    id: "river",
    enabled: photo,
    run: ({ exporting }) => light.updateWater(renderer, exporting),
  },
  {
    id: "reflection",
    after: ["visibility"],
    run: ({ opts, exporting }) =>
      mirror(
        renderer,
        camera,
        changed,
        exporting,
        photo() ? opts.mirrorScale : 1,
      ),
  },
  {
    id: "beauty",
    after: ["reflection", "illumination"],
    run: ({ opts, q, steps, exporting }) => {
      if (photo())
        renderPhoto(
          {
            ...state,
            history: output.samples() || state.history,
            giSteps: steps,
          },
          changed,
          exporting,
          {
            ...opts,
            ...q,
          },
        );
      else if (!state.anime && state.blur > 0) lens.render();
      else renderer.render(scene, camera);
    },
  },
]);
function render(t) {
  try {
    const startCPU = performance.now();
    if (route) {
      route.start ??= t;
      const u = Math.min(1, (t - route.start) / route.duration);
      const k = 0.5 - 0.5 * Math.cos(Math.PI * 2 * u);
      camera.position.set(-8.43 * k, 4.7 - 2.67 * k, -20.3 * k);
      heading = 0.33 * k;
      orient();
      if (u >= 1) route = null;
    }
    let traveling = navigation.update(t);
    const timings = benchmark.frame(t);
    output.beforeRender();
    traveling = editor?.cine.frame(t, output.isRendering()) || traveling;
    time.value = output.exportTime() ?? t / 1000;
    wind.value =
      state.wind *
      (1 +
        (state.photo ? state.gusts : 0) *
          (0.28 * Math.sin(time.value * 0.79) +
            0.24 * Math.sin(time.value * 1.8)));
    renderer.info.reset();
    timer?.begin(profile.enabled());
    if (dirty && (t >= settle || output.isRendering())) {
      sky.bake(state);
      refreshGI = true;
      dirty = false;
      changed = true;
    }

    const opts = tuning.state;
    const moved =
      traveling ||
      !!route ||
      lastHeading !== heading ||
      lastTilt !== state.tilt;
    lastTilt = state.tilt;
    const live = landscape.visible && !output.isRendering();
    const q = governor(
      opts,
      t - last,
      latestGPU,
      moved,
      live,
      editor?.cine.stable(),
    );
    lastHeading = heading;
    // Fullscreen passes never need MSAA. Keep multisampling independent
    // on the beauty pass and preserve it for stills and alternate styles.
    const samples =
      (!live && renderer.domElement.width < 3000) || opts.msaa ? 4 : 0;
    if (source?.options.samples !== samples) {
      if (!cameras.has(samples)) cameras.set(samples, makePipeline(samples));
      const current = cameras.get(samples);
      ({ source, lens, renderPhoto, objectLens } = current);
      light.historyDepth = current.history;
      changed = light.resetGI = true;
    }
    source.setResolutionScale(q.scale);
    const steps = Math.max(2, Math.round(state.giSteps * q.gi));
    const label =
      Math.round(q.scale * 100) +
      "% scene · " +
      steps +
      " GI steps · " +
      Math.round(opts.maskSize * q.mask) +
      "px mask";
    if (qualityLabel !== label)
      $("qualityStatus").textContent = qualityLabel = label;
    const context = { moved, opts, q, steps, exporting: output.isRendering() };
    editor?.frame(time.value, context.exporting || editor.cine.playing());
    const empty = editor?.empty();
    if (empty || photo())
      fieldMotion.update(editor?.cine, output.exportFPS(), context.exporting);
    if (empty) {
      if (editor.cine.tracked() && light.optics.value.x) objectLens.render();
      else renderer.render(scene, camera);
    } else pipeline.run(context);
    const visibility = context.visibility;
    changed = false;
    const row = profile.frame(t, startCPU, {
      ...visibility,
      scale: q.scale,
      steps,
    });
    timer
      ?.end((passes) => {
        if (row) row.passes = passes;
      })
      .then((ms) => {
        if (Number.isFinite(ms) && ms > 0) {
          latestGPU = ms;
          if (row) row.gpu = ms;
          gpu.push(ms);
          timings?.push(ms);
        }
      })
      .catch(() => {
        timer = null;
      });
    output.afterRender();
    if (last) frames++;
    last = t;
    if (t - tick > 620) {
      $("fps").textContent = Math.round((1000 * frames) / (t - tick)) + " FPS";
      const mid = gpu.sort((a, b) => a - b)[Math.floor(gpu.length / 2)];
      $("gpu").textContent = mid ? mid.toFixed(2) + " ms GPU" : "GPU —";
      $("tri").textContent =
        Math.round(renderer.info.render.triangles / 1000) + "k triangles";
      tick = t;
      frames = 0;
      gpu = [];
    }
    $("loading").hidden = true;
    if (syncGPU) {
      const fence = renderer.backend.device.queue.onSubmittedWorkDone();
      previousFrame.then(() => requestAnimationFrame(render)).catch(fail);
      previousFrame = fence;
    } else requestAnimationFrame(render);
  } catch (e) {
    fail(e);
  }
}
function fail(e) {
  console.error(e);
  $("loading").hidden = false;
  $("loading").textContent = e.message;
}
// Multisampled depth has a distinct WGSL binding type. Never switch
// the sample count on a live resource shared by compiled pipelines.
const cameras = new Map();
function makePipeline(samples) {
  // Focus at the hyperfocal distance, keeping everything beyond it sharp.
  const source = pass(scene, camera, { samples });
  const lens = new T.RenderPipeline(renderer);
  lens.outputNode = dof(
    source.getTextureNode(),
    source.getViewZNode().max(-10),
    10,
    9,
    aperture,
  );
  // Reconstruct normals from depth to keep the existing single scene pass.
  const contact = ao(source.getTextureNode("depth"), null, camera);
  contact.resolutionScale = 0.5;
  contact.samples.value = 8;
  contact.radius.value = 0.82;
  const factor = contact
    .getTextureNode()
    .r.oneMinus()
    .mul(light.contact)
    .oneMinus();
  const volume = sky.sun.volume(source, camera, light);
  volume.value.name = "Volumetrics";
  source.renderTarget.texture.name = "Scene";
  // Combine a thin-lens circle of confusion with camera velocity in one gather.
  const beauty = source.getTextureNode();
  const gather = wgslFn(`
fn nearFocus(c:vec3f,z:f32,st:vec2f,film:texture_2d<f32>,s:sampler,amount:f32,focus:f32,lens:vec4f,enabled:f32,shutter:f32,invP:mat4x4f,prev:mat4x4f,taps:f32,field:texture_2d<f32>,object:vec2f,bounds:vec4f)->vec3f{
  let size=vec2f(textureDimensions(film));
  var radius=amount*1.6*(1.-smoothstep(.6,focus,-z));
  var velocity=vec2f(0.);
  if(lens.x>0.){
    let distance=max(0.05,-z);
    let coc=lens.x*lens.x*abs(distance-lens.z)/(lens.y*distance*max(1.,lens.z*1000.-lens.x));
    radius=min(16.,coc*0.5*size.y/lens.w)*enabled;
    if(shutter>0.){
      let ray=invP*vec4f(st*vec2f(2.,-2.)+vec2f(-1.,1.),1.,1.);
      let clip=prev*vec4f(ray.xyz*(z/ray.z),1.);
      let delta=clip.xy/max(.0001,clip.w)*vec2f(.5,-.5)+.5-st;
      velocity=clamp(delta*shutter,vec2f(-.028),vec2f(.028));
    }
  }
  let dims=vec2f(textureDimensions(field));
  var fringe=false;
  let margin=(object.y*.5+4.)/size;
  if(object.x>0. && all(st>=bounds.xy-margin) && all(st<=bounds.zw+margin)){
    let pixel=vec2i(st*dims);
    var motion=textureLoad(field,pixel,0);
    let farLimit=-z+max(.025,-z*.008);
    // Find moving silhouettes on otherwise stationary pixels. A second
    // coverage test below rejects neighbours moving parallel to the edge.
    if(motion.a<.5){
      let reach=max(vec2i(1),vec2i(dims/size*object.y*.22));
      for(var j=0;j<8;j++){
        let k=j%4;
        let v=select(1,-1,k>=2);
        let d=select(vec2i(v,0),vec2i(0,v),k%2==1);
        let offset=select(vec2i(1),reach,j>=4);
        let candidate=textureLoad(field,pixel+d*offset,0);
        if(candidate.a>.5 && candidate.z<farLimit && length(candidate.xy)>length(motion.xy)){
          motion=candidate;
          fringe=true;
        }
      }
    }
    if(motion.a>.5 && motion.z<=farLimit){
      let pixels=motion.xy*size*object.x;
      velocity+=pixels*min(1.,object.y/max(.001,length(pixels)))/size;
    }
  }
  if(radius<.25 && length(velocity*size)<.45){return c;}
  let step=radius/size;
  var sum=c;
  var angle=vec2f(1.,0.);
  for(var i=1;i<=i32(taps);i++){
     let q=st+step*angle*sqrt(f32(i)/taps)+velocity*((f32(i)-.5)/taps-.5);
     var sampleColor=textureSampleLevel(film,s,q,0.).rgb;
     if(fringe && shutter==0. && radius<.25){
       let coverage=textureLoad(field,vec2i(q*dims),0);
       if(coverage.a<.5 || coverage.z>-z){sampleColor=c;}
     }
     sum+=sampleColor;
     angle=vec2f(-.73737*angle.x-.67549*angle.y,.67549*angle.x-.73737*angle.y);
  }
  return sum/(taps+1.);
}`);
  const objectLens = new T.RenderPipeline(renderer);
  objectLens.outputNode = gather(
    beauty.rgb,
    source.getViewZNode(),
    uv(),
    beauty,
    sampler(beauty),
    uniform(0),
    light.focusAt,
    light.optics,
    uniform(0),
    uniform(0),
    uniform(camera.projectionMatrixInverse),
    light.previousLens,
    light.lensSamples,
    fieldMotion.map,
    fieldMotion.settings,
    fieldMotion.bounds,
  );
  const nearFocus = gather(
    beauty.rgb,
    source.getViewZNode(),
    uv(),
    beauty,
    sampler(beauty),
    aperture,
    light.focusAt,
    light.optics,
    light.defocus,
    light.motion,
    uniform(camera.projectionMatrixInverse),
    light.previousLens,
    light.lensSamples,
    fieldMotion.map,
    fieldMotion.settings,
    fieldMotion.bounds,
  );
  const colors = [beauty.rgb, nearFocus];
  colors.push(...colors.map((c) => c.mul(factor)));
  colors.push(...colors.map((c) => c.mul(volume.a).add(volume.rgb)));
  const scatter = wgslFn(airSource);
  const world = uniform(camera.matrixWorld),
    inverse = uniform(camera.projectionMatrixInverse);
  const screen = screenGI(renderer, camera, source, light);
  const renderPhoto = finish(
    renderer,
    camera,
    light,
    colors.map((c) =>
      scatter(
        c,
        uv(),
        source.getViewZNode(),
        world,
        inverse,
        light.atmosphere,
        light.sun,
        light.waterBelow,
        light.waterline,
        light.direction,
        light.hour,
        light.weather,
      ),
    ),
    screen,
    source.getViewZNode(),
  );
  return { source, lens, renderPhoto, objectLens, history: light.historyDepth };
}
async function start() {
  if (!navigator.gpu) throw Error("Open in a WebGPU browser on localhost.");
  const cloud = fetch("/volumes/cumulus.ebv").then((r) => r.arrayBuffer());
  await renderer.init();
  fieldMotion.init();
  if (!renderer.backend.isWebGPUBackend) throw Error("WebGPU unavailable.");
  renderer.info.autoReset = false;
  timer = frameTimer(renderer.backend);
  profile = profiler(renderer);
  tuning = bindSettings(() => {
    changed = true;
  });
  window.eb = { ...profile, preset: tuning.preset, stages: pipeline.order };
  view.append(renderer.domElement);
  camera.layers.enable(1);
  camera.position.set(0, 4.7, 0);
  scene.fog = new T.FogExp2(0x94cbed, state.haze);
  [cloudFile, light.maps, light.height, light.assets] = await Promise.all([
    cloud,
    loadScans(),
    loadRelief(),
    fieldAssets(),
  ]);
  sky = skyWorld(renderer, scene, cloudFile, time, light);
  volumeInfo("wdas_cloud.vdb", cloudFile.byteLength);
  light.sky = sky.sun;
  light.beam = sky.sun.direct;
  scene.add(original, landscape);
  buildValley(original, anime, time, wind);
  const bed = buildValley(landscape, anime, time, wind, light);
  mirror = await river(
    scene,
    time,
    anime,
    wind,
    landscape,
    bed,
    light,
    sky.environment,
  );
  benchmark = measureSweep({
    view,
    renderer,
    settings: state,
    turn: (a) => {
      heading = a;
      orient();
    },
    readHeading: () => heading,
  });
  bind();
  mode("photo");
  settle = 0;
  resize();
  output = createOutput({
    renderer,
    camera,
    controls,
    resize,
    landscape: true,
    cameraPath: navigation.exportPath,
    cinema: () => editor?.cine,
    blocked: () => loading,
  });
  const schema = parameters.map(([id, label, min, max, step, group]) => ({
    id,
    label,
    min,
    max,
    step,
    group,
    type: "number",
    default: defaults[id],
  }));
  for (const [id, [label, value, min, max, step]] of Object.entries(specs))
    schema.push({
      id,
      label,
      min,
      max,
      step,
      group: "Performance",
      type: typeof value,
      default: value,
    });
  window.eb.commands = attachCommands(
    schema,
    (id) => (Object.hasOwn(specs, id) ? tuning.state[id] : state[id]),
    (id, value) =>
      Object.hasOwn(specs, id)
        ? tuning.apply({ [id]: value })
        : setValue(id, value),
    () => benchmark.active() || output.isRendering(),
  );
  window.eb.traverse = async (duration = 20000) => {
    if (route || benchmark.active() || output.isRendering())
      throw Error("Busy");
    $("home").click();
    route = { duration };
    try {
      return await profile.hold(duration);
    } finally {
      route = null;
      $("home").click();
    }
  };
  if (!new URLSearchParams(location.search).has("lab")) {
    const { studio } = await import("../editor/studio.js");
    editor = studio({
      orient,
      panning: () => output.panning(),
      renderer,
      camera,
      scene,
      light,
      view,
      navigation,
      load,
      sky,
      state,
      busy: () =>
        benchmark.active() || output.isRendering() || loading || !!route,
      invalidate: () => {
        changed = light.resetGI = true;
      },
      pose: (p) => navigation.write(p),
    });
  }
  $("output").disabled = false;
  $("status").className = "ok";
  new ResizeObserver(resize).observe(view);
  requestAnimationFrame(render);
}
start().catch(fail);
