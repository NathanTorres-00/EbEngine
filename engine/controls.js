export const specs = {
  adaptive: ["Adaptive quality", true],
  ceiling: ["Scene scale", 0.85, 0.5, 1, 0.05],
  floor: ["Scale floor", 0.75, 0.5, 1, 0.05],
  budget: ["GPU budget · ms", 12, 8, 16, 0.5],
  msaa: ["Scene MSAA 4×", false],
  reproject: ["Motion reprojection", true],
  rejection: ["Motion rejection", 1, 0, 2, 0.05],
  refine: ["Refine on hold", true],
  lockScale: ["Lock resolution", false],
  lockGI: ["Lock GI steps", false],
  lockMask: ["Lock wind mask", false],
  debugLOD: ["Show grass LOD", false],
  terrainTiles: ["Terrain tiles", false],
  rockTiles: ["Rock clusters", true],
  screenLOD: ["Screen-space LOD", true],
  gpuCull: ["GPU grass culling", false],
  occlusion: ["Depth culling · GPU", false],
  lod: ["Grass LOD", 0.93, 0, 1, 0.01],
  range: ["Grass range", 39, 25, 46, 1],
  mirrorScale: ["Reflection scale", 0.75, 0.5, 1, 0.05],
  maskSize: ["Wind mask", 512, 256, 1024, 128],
};
export const presets = {
  economy: {
    ceiling: 0.7,
    floor: 0.55,
    budget: 9,
    range: 32,
    mirrorScale: 0.5,
    maskSize: 384,
  },
  interactive: { ceiling: 0.8, floor: 0.65, budget: 11, range: 36 },
  cinematic: {
    msaa: true,
    ceiling: 1,
    adaptive: false,
    mirrorScale: 1,
    maskSize: 1024,
    lod: 0.75,
    range: 46,
  },
  production: {
    msaa: true,
    ceiling: 1,
    adaptive: false,
    mirrorScale: 1,
    maskSize: 1024,
    lod: 0,
    range: 46,
  },
  unbatched: { terrainTiles: false, rockTiles: false, screenLOD: false },
  native: { msaa: true, adaptive: false, ceiling: 1 },
  balanced: { adaptive: true, ceiling: 0.85 },
  original: {
    msaa: true,
    terrainTiles: false,
    rockTiles: false,
    screenLOD: false,
    adaptive: false,
    ceiling: 1,
    msaa: ["Scene MSAA 4×", false],
    reproject: false,
    gpuCull: false,
    lod: 0.83,
    range: 46,
    mirrorScale: 1,
    maskSize: 768,
  },
  msaa: { msaa: true },
  gpu: { gpuCull: true, occlusion: false },
  depth: { gpuCull: true, occlusion: true },
  cpu: { gpuCull: false, occlusion: false },
};
export function bindSettings(onchange) {
  const state = {},
    root = document.querySelector("#tuning");
  root.innerHTML =
    '<div class="line">Profile<select id="qualityProfile"><option value="economy">Economy</option><option value="interactive">Interactive</option><option value="balanced">Balanced</option><option value="native">Native</option><option value="cinematic">Cinematic</option><option value="production">Production</option><option value="original">1.9 settings</option><option value="custom">Custom</option></select></div><output id="qualityStatus"></output><details><summary>Adaptive &amp; temporal</summary></details><details><summary>Geometry &amp; shadows</summary></details>';
  const groups = root.querySelectorAll("details");
  let container = groups[0];
  const selector = root.querySelector("select");
  selector.onchange = () => {
    const key = selector.value;
    if (key === "custom") return;
    reset();
    apply(presets[key]);
    selector.value = key;
  };

  for (const [key, [label, value, min, max, step]] of Object.entries(specs)) {
    if (key === "debugLOD") container = groups[1];
    const toggle = typeof value === "boolean";
    container.insertAdjacentHTML(
      "beforeend",
      toggle
        ? '<label class="line">' +
            label +
            '<input id="' +
            key +
            '" type="checkbox"></label>'
        : '<label class="slider">' +
            label +
            '<output></output><input id="' +
            key +
            '" type="range" min="' +
            min +
            '" max="' +
            max +
            '" step="' +
            step +
            '"></label>',
    );
    const el = document.getElementById(key);
    el.oninput = () => {
      if (key === "gpuCull")
        document.getElementById("occlusion").disabled = !el.checked;
      selector.value = "custom";
      state[key] = toggle ? el.checked : +el.value;
      if (!toggle) el.previousElementSibling.value = el.value;
      onchange();
    };
    el.ondblclick = () => apply({ [key]: value });
  }
  function apply(patch) {
    for (const [key, value] of Object.entries(patch)) {
      const el = document.getElementById(key);
      if (typeof value === "boolean") el.checked = value;
      else el.value = value;
      el.oninput();
    }
  }
  const reset = () => {
    apply(Object.fromEntries(Object.entries(specs).map(([k, v]) => [k, v[1]])));
    selector.value = "balanced";
  };
  reset();
  return {
    state,
    apply,
    reset,
    preset: (name) => {
      if (!Object.hasOwn(presets, name)) throw Error("Unknown profile");
      reset();
      apply(presets[name]);
      if (selector.querySelector('[value="' + name + '"]'))
        selector.value = name;
    },
  };
}
