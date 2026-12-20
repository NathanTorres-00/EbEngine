import * as T from "three/webgpu";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { createOutput, download } from "./output.js";
const $ = (id) => document.getElementById(id);

async function loadObject(data) {
  const manager = new T.LoadingManager();
  manager.setURLModifier((url) => {
    if (!/^(blob:|data:)/.test(url))
      throw Error("Use a self-contained GLB with embedded textures.");
    return url;
  });
  const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
  const { scene } = await loader.parseAsync(data, "");
  const box = new T.Box3().setFromObject(scene, true);
  const width = box.getSize(new T.Vector3());
  const extent = Math.max(...width.toArray());
  if (!Number.isFinite(extent) || !extent)
    throw Error("No visible geometry found.");
  const group = new T.Group(),
    offset = new T.Group();
  offset.add(scene);
  group.add(offset);
  offset.position.copy(box.getCenter(new T.Vector3())).negate();
  offset.position.y = -box.min.y;
  group.position.y = 0.953;
  group.scale.setScalar(2.65 / extent);
  scene.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
    if (o.isLight) o.visible = false;
  });
  return group;
}
function dispose(group) {
  group.removeFromParent();
  const resources = new Set();
  group.traverse((o) => {
    if (o.geometry) resources.add(o.geometry);
    for (const mat of [o.material].flat().filter(Boolean)) {
      resources.add(mat);
      for (const value of Object.values(mat))
        if (value?.isTexture) resources.add(value);
    }
  });
  resources.forEach((r) => r.dispose());
}
function asData(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
export function createStudio({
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
  snapshot,
  restore,
  busy,
}) {
  let active = subject,
    source = null,
    opening = false,
    notice;
  const defaults = snapshot();
  function message(text) {
    clearTimeout(notice);
    $("toast").textContent = text;
    $("toast").hidden = false;
    notice = setTimeout(() => ($("toast").hidden = true), 4300);
  }
  const tabs = ["studio", "passes", "style"];
  function tab(key) {
    for (const name of tabs) {
      $(name).hidden = name !== key;
      $(name + "Tab").setAttribute("aria-pressed", key === name);
    }
    document.querySelector("aside").scrollTop = 0;
  }
  for (const name of tabs) $(name + "Tab").onclick = () => tab(name);
  const config = [
    [
      "yaw",
      "Model rotation",
      -180,
      180,
      1,
      0,
      (v) => {
        active.rotation.y = (v * Math.PI) / 180;
        sun.shadow.needsUpdate = true;
      },
    ],
    [
      "sun",
      "Sun intensity",
      0,
      10,
      0.1,
      4.4,
      (v) => {
        sun.intensity = v;
        bakeGain.value = (v / 4.4) * +$("gain").value;
      },
    ],
    [
      "fill",
      "Studio intensity",
      0,
      1.5,
      0.01,
      0.24,
      (v) => (scene.environmentIntensity = v),
    ],
    [
      "gain",
      "Bounce strength",
      0,
      3,
      0.05,
      1,
      (v) => (bakeGain.value = (sun.intensity / 4.4) * v),
    ],
    [
      "ev",
      "Exposure · EV",
      -3,
      3,
      0.1,
      0,
      (v) => (renderer.toneMappingExposure = 2 ** v),
    ],
    [
      "glow",
      "Bloom strength",
      0,
      2,
      0.01,
      0.29,
      (v) => (halo.strength.value = v),
    ],
    [
      "aoRadius",
      "Occlusion radius",
      0.05,
      1.5,
      0.01,
      0.58,
      (v) => (contact.radius.value = v),
    ],
    [
      "rough",
      "Demo roughness",
      0.03,
      1,
      0.005,
      0.245,
      (v) => (subject.material.roughness = v),
    ],
    [
      "metal",
      "Demo metalness",
      0,
      1,
      0.01,
      0.83,
      (v) => (subject.material.metalness = v),
    ],
  ];
  for (const [key, label, min, max, step, val, set] of config) {
    $("params").insertAdjacentHTML(
      "beforeend",
      `<label for="${key}">${label}<output id="${key}Value">${val}</output><input type="range" id="${key}" min="${min}" max="${max}" step="${step}" value="${val}"></label>`,
    );
    $(key).oninput = () => {
      set(+$(key).value);
      $(key + "Value").value = $(key).value;
    };
  }
  $("params").insertAdjacentHTML(
    "beforeend",
    '<label for="paint">Demo finish<input type="color" id="paint" value="#dd4813"></label>',
  );
  $("paint").oninput = () => subject.material.color.set($("paint").value);
  function reset(values = {}) {
    for (const [k, , , , , v] of config) {
      $(k).value = values[k] ?? v;
      $(k).oninput();
    }
    $("paint").value = values.paint ?? "#dd4813";
    $("paint").oninput();
    $("preset").value = "";
  }
  function mount(object, data, name) {
    if (active !== subject) dispose(active);
    active = object;
    source = data;
    subject.visible = active === subject;
    if (!subject.visible) scene.add(active);
    $("model").textContent = subject.visible ? "Copper knot" : name;
    for (const k of ["paint", "metal", "rough"])
      $(k).parentElement.hidden = !subject.visible;
    $("yaw").value = 0;
    $("yaw").oninput();
    $("camera").selectedIndex = 0;
    home();
    art.mount(active);
    tab("studio");
  }
  $("original").onclick = () => mount(subject, null);
  const metadata = () => ({
    illustration: art.snapshot(),
    model: $("model").textContent,
    parameters: {
      ...Object.fromEntries(config.map(([k]) => [k, +$(k).value])),
      paint: $("paint").value,
    },
    bake: $("bakeTime").textContent,
  });
  $("save").onclick = () => {
    if (opening) return;
    const project = {
      version: 1,
      ...metadata(),
      source,
      settings: snapshot(),
      scale: $("scale").value,
      view: $("camera").selectedIndex,
      position: camera.position.toArray(),
      target: controls.target.toArray(),
    };
    download(
      new Blob([JSON.stringify(project)], { type: "application/json" }),
      "scene.eb.json",
    );
  };
  function validate(p) {
    const triple = (v) =>
      Array.isArray(v) &&
      v.length === 3 &&
      v.every((n) => Number.isFinite(n) && Math.abs(n) < 1000);
    if (
      p.version !== 1 ||
      !triple(p.position) ||
      !triple(p.target) ||
      !p.parameters ||
      ![0, 1, 2, 3].includes(p.view) ||
      !Array.from($("scale").options).some((o) => o.value === p.scale) ||
      !Object.keys(defaults).every(
        (k) =>
          (k === "ink" && p.settings?.[k] === undefined) ||
          typeof p.settings?.[k] === "boolean",
      ) ||
      !config.every(([k]) => Number.isFinite(p.parameters[k])) ||
      (p.source !== null && !/^data:[^,]*;base64,/.test(p.source))
    )
      throw Error("Invalid EB project.");
  }
  async function open(file) {
    if (!file || busy() || opening || $("publish").open || $("bench").open)
      return;
    opening = true;
    message("Opening " + file.name);
    try {
      const project = /\.json$/i.test(file.name)
        ? JSON.parse(await file.text())
        : null;
      if (project) validate(project);
      const data = project ? project.source : await asData(file);
      let object = subject;
      if (data) {
        const bytes = project
          ? await (await fetch(data)).arrayBuffer()
          : await file.arrayBuffer();
        if (new DataView(bytes).getUint32(0, true) !== 0x46546c67)
          throw Error("Choose a self-contained binary GLB.");
        object = await loadObject(bytes);
      }
      mount(object, data, project?.model || file.name);
      if (project) {
        reset(project.parameters);
        art.load(project.illustration);
        restore(
          Object.fromEntries(
            Object.keys(defaults).map((k) => [k, project.settings[k] ?? false]),
          ),
        );
        $("camera").selectedIndex = project.view;
        camera.position.fromArray(project.position);
        controls.target.fromArray(project.target);
        controls.update();
        $("scale").value = project.scale;
        resize();
        refresh();
      }
      message("Opened " + file.name);
    } catch (e) {
      message("Could not open. " + e.message);
    } finally {
      opening = false;
    }
  }
  $("import").onclick = $("loadModel").onclick = () => $("file").click();
  $("file").onchange = (e) => {
    open(e.target.files[0]);
    e.target.value = "";
  };
  const view = $("view");
  view.ondragover = (e) => {
    e.preventDefault();
    view.classList.add("drop");
  };
  view.ondragleave = () => view.classList.remove("drop");
  view.ondrop = (e) => {
    e.preventDefault();
    view.classList.remove("drop");
    open(e.dataTransfer.files[0]);
  };
  $("preset").onchange = () => {
    const p = $("preset").value;
    if (!p) return;
    restore({
      ...defaults,
      ink: snapshot().ink,
      ...(p === "Draft"
        ? { bake: false, bloom: false, ao: false, aa: false }
        : p === "Film"
          ? { dof: true }
          : {}),
    });
    $("scale").value = p === "Draft" ? ".75" : "1";
    resize();
    refresh();
    $("preset").value = "";
  };
  const output = createOutput({
    renderer,
    camera,
    controls,
    resize,
    sun,
    model: () => active,
    blocked: () => opening,
  });
  return { reset, metadata, ...output };
}
