// Model output selects from this vocabulary. Only registered numeric controls
// and predefined scene operations can reach the editor.
const directions = {
  morning: [/dawn|morning|sunrise/, { hour: 7.5, bounce: 1.35, ev: 0.22 }],
  sunset: [
    /sunset|golden hour|evening|dusk/,
    { hour: 17, silver: 0.75, ev: 0.18 },
  ],
  midday: [/noon|midday/, { hour: 12, sun: 1 }],
  mist: [/mist|fog/, { fogBank: 0.7, mist: 1.35 }],
  clearAir: [/clear air|no fog|remove mist/, { fogBank: 0, haze: 0.001 }],
  overcast: [/overcast|cloudy/, { weather: 0.75, density: 1.55 }],
  blueSky: [/blue sky|sunny/, { skyBlue: 0.85, weather: 0, density: 0.7 }],
  brighter: [/bright|lighten/, { ev: 0.4 }],
  darker: [/dark|dim/, { ev: -0.35 }],
  bounce: [/bounce|indirect/, { bounce: 1.55, ssgi: 1.4 }],
  calm: [/calm|tranquil|peaceful/, { flow: 0.45, waveHeight: 0.35, foam: 0.2 }],
  rapids: [/rapid|rough water/, { flow: 1.5, waveHeight: 1.2, foam: 0.85 }],
  breeze: [/breeze|windy/, { wind: 1.45, gusts: 0.8 }],
  stillAir: [/still air|no wind/, { wind: 0, gusts: 0 }],
  wet: [/wet|\brain\b/, { wet: 1, rough: 0.65 }],
  flowers: [/flower/, { lupines: 1, daisies: 1, plants: 1 }],
  lush: [/lush|green/, { senescence: 0.1, plants: 1, bladeLight: 0.95 }],
  cinematic: [/cinematic|film/, { film: 0.9, knee: 0.66 }],
  focus: [/focus|depth of field/, { blur: 1.5 }],
  optimize: [
    /optimi[sz]|60\s*fps|faster|performance/,
    { adaptive: true, lockScale: false, budget: 11, mirrorScale: 0.65 },
  ],
  profile: [/profil|bottleneck|benchmark|measure/, {}],
  tree: [/(?:add|place).*tree/, {}, "Tree"],
  lamp: [/(?:add|place).*(?:lamp|\blight\b)/, {}, "Point"],
  stones: [/(?:add|place).*(?:rock|stone)/, {}, "Stone"],
  meadowPath: [
    /camera path|fly.through|through the meadow|meadow shot|rack focus/,
    { segment: 8, trackPoint: 0 },
    "Path",
  ],
  metallic: [/metallic|chrome finish/, {}, "Metallic"],
  matte: [/matte/, {}, "Matte"],
  libraryModel: [/(?:place|add).*model/, {}, "Model"],
};
export function plan(
  text,
  model,
  schema,
  models = [],
  empty = false,
  selected = null,
) {
  const keys = new Set(model.filter((k) => Object.hasOwn(directions, k)));
  const patch = {},
    objects = [];
  const exact = text.trim().startsWith("{");
  if (exact) return { patch: JSON.parse(text), objects, measure: false };
  const direct = schema.find((c) =>
    [c.label, c.id].some((k) =>
      text
        .toLowerCase()
        .replace(/^set /i, "")
        .startsWith(k.toLowerCase() + " "),
    ),
  );
  const number = text.match(
    /(?:^|\s)(-?\d+(?:\.\d+)?|true|false|on|off)$/i,
  )?.[1];
  if (direct && number)
    return {
      patch: {
        [direct.id]:
          direct.type === "boolean"
            ? /^(true|on|1)$/i.test(number)
            : Number(number),
      },
      objects,
      measure: false,
    };
  // Prefer literal edit targets when the model proposes an unrelated action.
  const explicit = Object.entries(directions)
    .filter(([, [re]]) => re.test(text.toLowerCase()))
    .map(([k]) => k);
  if (explicit.length && !explicit.some((k) => keys.has(k))) keys.clear();
  for (const k of explicit) keys.add(k);
  if (explicit.some((k) => directions[k][2])) {
    for (const k of keys)
      if (!explicit.includes(k) && k !== "profile") keys.delete(k);
  }
  if (/no fog|remove mist/i.test(text)) keys.delete("mist");
  if (/no wind/i.test(text)) keys.delete("breeze");
  if (/60\s*fps|optimi[sz]/i.test(text)) keys.add("optimize");
  if (/profil|bottleneck|benchmark|measure/i.test(text)) keys.add("profile");
  if (/no fog|remove mist/i.test(text)) keys.add("clearAir");
  if (/no wind/i.test(text)) keys.add("stillAir");
  for (const k of keys) {
    const [, values, kind] = directions[k];
    if (!empty || k === "optimize") Object.assign(patch, values);
    if (kind === "Path") {
      if (!empty) objects.push({ kind, name: "Meadow path · 3 keyframes" });
    } else if (kind === "Metallic" || kind === "Matte") {
      if (
        selected &&
        ["Sphere", "Cylinder", "Box", "Plane", "Model"].includes(selected.kind)
      ) {
        for (const [property, value] of Object.entries(
          kind === "Matte"
            ? { rough: 0.95, metal: 0 }
            : { rough: 0.18, metal: 1 },
        )) {
          objects.push({
            kind: "Material",
            target: selected.id,
            name: selected.name + " · " + property,
            property,
            value,
            before: selected[property],
          });
        }
      }
    } else if (kind === "Model") {
      const a =
        models.find((m) =>
          text.toLowerCase().includes(m.name.toLowerCase().split(".")[0]),
        ) || models.at(-1);
      if (a) objects.push({ kind, asset: a.id, name: a.name });
    } else if (kind) objects.push({ kind, name: kind });
  }
  return {
    patch,
    objects,
    measure: keys.has("profile") || keys.has("optimize"),
  };
}
