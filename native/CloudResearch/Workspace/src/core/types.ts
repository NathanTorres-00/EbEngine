// EB Engine 3.0 prototype project model (types only).
// Units: metres, degrees for rotations, millimetres for lens and filmback, seconds,
// frames at project fps, Kelvin for colour temperature, EV for exposure.

export type Id = string;
export type Vec3 = [number, number, number];

export type WorkspaceId =
  | "world" | "model" | "material" | "simulate" | "animate"
  | "cinema" | "light" | "composite" | "develop" | "render";

export type ObjectKind =
  | "group" | "mesh" | "terrain" | "water" | "scatter" | "camera" | "light" | "empty";

export type Primitive = "box" | "sphere" | "cylinder" | "cone" | "plane" | "torus" | "rock" | "tree";

export interface Transform {
  position: Vec3;
  rotation: Vec3; // Euler XYZ, degrees
  scale: Vec3;
}

export interface Lens {
  sensor: number;   // filmback width, mm (16:9 gate as in 2.0)
  focal: number;    // mm
  fstop: number;    // f-number
  focus: number;    // focus distance, m
  shutter: number;  // shutter angle, degrees
  dof: boolean;
  focusTarget: Id | null; // object tracked for focus, or null
}

export interface LightComponent {
  type: "point" | "spot" | "area";
  power: number;        // watts (prototype units)
  temperature: number;  // K
  radius: number;       // m (soft size)
  cone: number;         // spot cone, degrees
}

export interface MeshComponent {
  primitive: Primitive;
  segments: number;
  bevel: number;           // m, simulated modifier
  subdivision: number;     // levels, simulated modifier
  modifiers: Modifier[];
}

export interface Modifier {
  id: Id;
  type: "bevel" | "subdivide" | "array" | "mirror" | "noise";
  enabled: boolean;
  amount: number;
}

export interface ScatterComponent {
  kind: "trees" | "rocks" | "meadow";
  count: number;
  seed: number;
  minScale: number;
  maxScale: number;
  slopeLimit: number;   // degrees
  riverClearance: number; // m
}

export interface SimComponent {
  type: "rigid" | "particles" | "wind" | "water";
  enabled: boolean;
  mass: number;
  drag: number;
}

export interface SceneObject {
  id: Id;
  name: string;
  kind: ObjectKind;
  parent: Id | null;
  transform: Transform;
  visible: boolean;
  locked: boolean;
  material: Id | null;
  mesh?: MeshComponent;
  camera?: Lens;
  light?: LightComponent;
  scatter?: ScatterComponent;
  sim?: SimComponent;
  tags: string[];
}

export interface Material {
  id: Id;
  name: string;
  baseColor: string;    // sRGB hex
  roughness: number;
  metallic: number;
  specular: number;
  transmission: number;
  subsurface: number;
  wetness: number;
  emission: number;
  displacement: number;
  opacity: number;
  layers: MaterialLayer[];
  procedural: "none" | "noise" | "strata" | "bark" | "moss";
  proceduralScale: number;
}

export interface MaterialLayer {
  id: Id;
  name: string;
  mask: "slope" | "height" | "noise" | "wetness" | "constant";
  amount: number;
  color: string;
  roughness: number;
}

export interface WorldSettings {
  seed: number;
  terrain: { size: number; height: number; roughness: number; erosion: number; resolution: number };
  river: { enabled: boolean; width: number; depth: number; meander: number; flow: number };
  water: { level: number; clarity: number };
  weather: { wind: number; windDirection: number; cloud: number; rain: number; fog: number };
}

export interface LightSettings {
  timeOfDay: number;    // hours, local solar time
  dayOfYear: number;    // 1..365
  latitude: number;     // degrees
  northOffset: number;  // degrees, rotates the sun path
  sunIntensity: number; // multiplier on physically derived illuminance
  skyIntensity: number;
  exposure: number;     // EV100 used when autoExposure is false
  autoExposure: boolean;
  turbidity: number;
  shadows: boolean;
  gi: "off" | "probes" | "hybrid" | "path";
}

export interface Shot {
  id: Id;
  name: string;
  camera: Id;
  start: number;     // first frame (inclusive)
  end: number;       // last frame (inclusive)
  rig: "free" | "dolly" | "crane" | "orbit";
  rigAmount: number; // m for dolly/crane, degrees for orbit
  rigRadius: number; // m, orbit radius
  ease: "linear" | "ease" | "ease-in" | "ease-out";
  notes: string;
  color: string;
}

export type Interp = "linear" | "ease" | "step" | "bezier";

export interface Key {
  frame: number;
  value: number;
  interp: Interp;
}

export interface Track {
  id: Id;
  target: Id;               // object id
  path: string;             // e.g. "transform.position.0", "camera.focal"
  keys: Key[];
  layer: string;
}

export interface CinemaSettings {
  activeCamera: Id | null;
  shots: Shot[];
  guides: { thirds: boolean; center: boolean; safe: boolean; golden: boolean; aspect: "16:9" | "2.39:1" | "1.85:1" | "4:3" | "1:1" };
  previewInCamera: boolean;
}

export interface AnimationSettings {
  fps: number;
  start: number;
  end: number;
  tracks: Track[];
  layers: string[];
  loop: boolean;
}

export interface SimulateSettings {
  caches: Record<string, CacheState>;
  substeps: number;
  windResponse: number;
}

export interface CacheState {
  status: "empty" | "valid" | "stale" | "building";
  frames: number;
  inputs: string;  // hash of inputs it was built from
  builtAt: string | null;
}

export interface CompositeSettings {
  exposure: number;
  contrast: number;
  saturation: number;
  temperature: number;
  tint: number;
  lift: number;
  gamma: number;
  gain: number;
  vignette: number;
  grain: number;
  bloom: number;
  lut: "none" | "eb-film" | "eb-bleach" | "eb-cool";
  compare: boolean;
}

export type RenderMode = "realtime" | "hybrid" | "path";

export interface RenderJob {
  id: Id;
  name: string;
  mode: RenderMode;
  width: number;
  height: number;
  fps: number;
  start: number;
  end: number;
  spp: number;
  shot: Id | null;
  status: "queued" | "running" | "done" | "cancelled" | "failed";
  progress: number;       // 0..1, simulated
  estimateSeconds: number;
  estimateBasis: string;
  createdAt: string;
  finishedAt: string | null;
}

export interface RenderSettings {
  mode: RenderMode;           // final output mode
  viewportMode: RenderMode;   // independent from final (CLOUD_AGENT_PROMPT §19)
  viewportQuality: number;    // 0.25..1 resolution scale
  width: number;
  height: number;
  fps: number;
  spp: { hybrid: number; path: number };
  denoise: boolean;
  preset: "draft" | "review" | "final" | "custom";
  format: "png-sequence" | "exr-sequence" | "prores-4444" | "h264";
  queue: RenderJob[];
  history: RenderJob[];
}

export interface ProjectMeta {
  name: string;
  created: string;
  modified: string;
  app: string;
  template: string;
}

export interface Project {
  schema: "eb.project";
  version: number;
  meta: ProjectMeta;
  objects: Record<Id, SceneObject>;
  order: Id[];                 // global sibling order (hierarchy order is order filtered by parent)
  materials: Record<Id, Material>;
  materialOrder: Id[];
  world: WorldSettings;
  light: LightSettings;
  cinema: CinemaSettings;
  animation: AnimationSettings;
  simulate: SimulateSettings;
  composite: CompositeSettings;
  render: RenderSettings;
  nextId: number;
}

export type Path = (string | number)[];

export type Op =
  | { op: "set"; path: Path; before: unknown; after: unknown; existed: boolean }
  | { op: "splice"; path: Path; index: number; removed: unknown[]; inserted: unknown[] };
