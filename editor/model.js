export const defaults = {
  name: "River Valley",
  empty: false,
  items: [],
  env: null,
  sky: false,
  intensity: 1,
  angle: 0,
  background: "#263037",
  fill: 1,
  key: 2,
};
export const types = [
  "Box",
  "Sphere",
  "Cylinder",
  "Plane",
  "Tree",
  "Grass",
  "Flowers",
  "Point",
  "Spot",
  "Area",
  "Group",
  "Sculpt",
  "Scatter",
  "Model",
];
export function item(kind, id, position = [0, 0, 0]) {
  if (!types.includes(kind)) throw Error("Unknown object type");
  return {
    id,
    kind,
    name: kind,
    parent: null,
    position,
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    visible: true,
    color: "#b1c2af",
    metal: 0,
    rough: 0.58,
    normal: 1,
    ao: 1,
    relief: 0,
    coat: 0,
    transmit: 0,
    power: 35,
    angle: 45,
    temperature: 6500,
    wind: 1,
    maps: {},
    ...(["Point", "Spot", "Area"].includes(kind) ? { color: "#fff2d7" } : {}),
  };
}
export function descendants(items, ids) {
  const found = new Set(ids);
  for (let last = -1; last !== found.size; ) {
    last = found.size;
    for (const obj of items) if (found.has(obj.parent)) found.add(obj.id);
  }
  return found;
}
export function validate(doc) {
  if (
    !doc ||
    doc.version !== 1 ||
    !Array.isArray(doc.scene?.items) ||
    typeof doc.scene.name !== "string" ||
    typeof doc.scene.empty !== "boolean" ||
    !Array.isArray(doc.assets)
  )
    throw Error("Choose an EB Studio project");
  if (
    doc.bookmarks !== undefined &&
    (!Array.isArray(doc.bookmarks) ||
      !doc.bookmarks.every(
        (m) =>
          typeof m?.name === "string" &&
          Array.isArray(m.pose) &&
          m.pose.length === 8 &&
          m.pose.every(Number.isFinite) &&
          m.pose[5] > 0 &&
          m.pose[5] < 180,
      ))
  )
    throw Error("Invalid camera path");
  const ids = new Map();
  for (const a of doc.assets) {
    if (
      typeof a.id !== "string" ||
      !a.id ||
      ids.has(a.id) ||
      typeof a.name !== "string" ||
      typeof a.data !== "string" ||
      !a.data.startsWith("data:") ||
      !["volume", "texture", "model", "environment"].includes(a.kind)
    )
      throw Error("Invalid embedded asset");
    ids.set(a.id, a.kind);
  }
  const items = doc.scene.items;
  const index = new Map(items.map((o) => [o.id, o]));
  if (index.size !== items.length) throw Error("Duplicate object IDs");
  for (const o of items) {
    if (
      !types.includes(o.kind) ||
      !Number.isSafeInteger(o.id) ||
      o.id <= 0 ||
      !o.maps ||
      typeof o.maps !== "object" ||
      Object.values(o.maps).some((id) => id && ids.get(id) !== "texture") ||
      typeof o.name !== "string"
    )
      throw Error("Invalid scene object");
    for (const v of [o.position, o.scale, o.rotation])
      if (!Array.isArray(v) || v.length !== 3 || !v.every(Number.isFinite))
        throw Error("Invalid transform");
    const path = new Set([o.id]);
    for (let id = o.parent; id != null; id = index.get(id).parent) {
      if (!index.has(id) || path.has(id))
        throw Error("Invalid object hierarchy");
      path.add(id);
    }
    if (
      ["Sculpt", "Scatter"].includes(o.kind) &&
      (!Number.isFinite(o.radius) ||
        o.radius <= 0 ||
        !Number.isFinite(o.strength) ||
        !Array.isArray(o.points) ||
        (o.kind === "Scatter" &&
          (!Number.isInteger(o.density) ||
            o.density < 1 ||
            o.density > 40 ||
            o.density * o.points.length > 8000)) ||
        !o.points.every(
          (p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite),
        ))
    )
      throw Error("Invalid brush layer");
  }
  return doc;
}
export function channel(name) {
  const id = name
    .toLowerCase()
    .replace(/\.[^.]+$/, "")
    .replace(/[-_.]/g, " ");
  for (const [key, re] of Object.entries({
    normalMap: /normal|nor gl|nrm/,
    roughnessMap: /rough/,
    metalnessMap: /metal/,
    aoMap: /\bao\b|occlusion/,
    displacementMap: /height|displ/,
    emissiveMap: /emiss/,
    map: /albedo|base.?col|diff/,
  }))
    if (re.test(id)) return key;
  return "map";
}
export function deform(x, z, height, layers) {
  for (const o of layers)
    if (o.visible) {
      for (const [px, py, pz] of o.points) {
        const t = Math.max(0, 1 - Math.hypot(x - px, z - pz) / o.radius),
          w = t * t * (3 - 2 * t) * o.strength;
        if (o.mode === "Flatten" || o.mode === "Smooth")
          height += (py - height) * Math.min(1, w);
        else height += (o.mode === "Lower" ? -1 : 1) * w;
      }
    }
  return height;
}
