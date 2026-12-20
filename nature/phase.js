// Each entry owns its label, initial value and numeric domain.
export const groups = [
  [
    "Light transport",
    {
      tracedGloss: ["Water screen rays", 0.6],
      glossSteps: ["Reflection steps", 8, 4, 16, 1],
      layers: ["Vertical probes", 1],
      feedback: ["Secondary bounce", 0.65],
      bleed: ["Bounce saturation", 1.2, 0, 2],
      skylight: ["Sky fill", 0.55],
      leak: ["Leak rejection", 0.75],
      converge: ["Probe history", 0.7, 0, 0.9],
      spatialGI: ["Edge-aware GI", 0.8],
      traceRadius: ["Trace radius", 3, 0.5, 6, 0.5],
      thickness: ["Surface thickness", 0.3, 0.05, 1],
      backs: ["Backface light", 0.32, 0, 1, 0.01],
    },
  ],
  [
    "Vegetation & surfaces",
    {
      bladeLight: ["Blade translucency", 0.8],
      senescence: ["Dry grass patches", 0.65],
      leafVeil: ["Canopy absorption", 0.7],
      leafNormals: ["Leaf normal detail", 0.8],
      patina: ["Moss & lichen", 0.75],
      soilOcclusion: ["Soil cavity shade", 0.65],
      softMask: ["Shadow softness", 0.55],
      roots: ["Exposed roots", 1, 0, 1, 1],
      litter: ["Leaf litter & twigs", 1, 0, 1, 1],
    },
  ],
  [
    "River dynamics",
    {
      flow: ["Current speed", 0.85, 0, 2],
      wakes: ["Wave solver", 1, 0, 1, 1],
      waveHeight: ["Surface relief", 0.75, 0, 1.5],
      foam: ["Drifting foam", 0.45],
      sediment: ["Suspended silt", 0.5],
      splash: ["Impact strength", 0.85, 0, 1.5],
      drops: ["Splash particles", 0.85, 0, 1.5],
      opticalDepth: ["Absorption", 0.85, 0, 2],
      waterScatter: ["Water scattering", 0.5],
      mirrorRough: ["Reflection roughness", 0.3],
      waterBelow: ["Underwater optics", 1],
      flowOnly: ["Show currents", 0, 0, 1, 1],
    },
  ],
  [
    "Daylight & landscape",
    {
      hour: ["Solar hour", 10.5, 6.5, 17.5, 0.25],
      cloudBounce: ["Cloud scattering", 0.7],
      silver: ["Silver lining", 0.45],
      skyBlue: ["Sky depth", 0.65],
      weather: ["Overcast", 0.05],
      fogBank: ["Valley mist", 0.35],
      erosion: ["Slope erosion", 0.65],
      strata: ["Rock strata", 0.85],
      snowpack: ["Snow line coverage", 0.65],
      gusts: ["Wind gusts", 0.6],
    },
  ],
];
export const phaseDefaults = Object.fromEntries(
  groups.flatMap(([, fields]) =>
    Object.entries(fields).map(([key, [, v]]) => [key, v]),
  ),
);
export const phaseParameters = groups.flatMap(([, fields], i) =>
  Object.entries(fields).map(
    ([k, [label, , min = 0, max = 1, step = 0.05]]) => [
      k,
      label,
      min,
      max,
      step,
      "phase" + i,
    ],
  ),
);
export function installPhase() {
  const root = document.createElement("section");
  root.id = "phase";
  document.getElementById("materials").before(root);
  root.innerHTML = groups
    .map(
      ([label], i) =>
        '<details id="phase' +
        i +
        '"><summary>' +
        label +
        "</summary></details>",
    )
    .join("");
  document
    .getElementById("phase2")
    .insertAdjacentHTML(
      "beforeend",
      '<p>Shift-click the river to disturb the surface. Try Shoreline or Submerged.</p><button id="splashTest">Drop a stone</button>',
    );
}
