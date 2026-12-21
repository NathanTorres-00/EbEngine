import raySource from "./ray.wgsl?raw";
import { dynamics } from "./flow.js";
import { gravelMap } from "./materials.js";
import waveSource from "./waves.wgsl?raw";
import waterSource from "./river.wgsl?raw";
import * as T from "three/webgpu";
import {
  texture,
  screenUV,
  cameraPosition,
  positionWorld,
  vec2,
  vec3,
  vec4,
  positionLocal,
  uniform,
  wgslFn,
  sampler,
} from "three/tsl";

const chop = wgslFn(`
fn ripple(p:vec3f,t:f32,anime:f32)->vec3f{
 let point=p.xz;
 let near=1.-smoothstep(35.,170.,abs(p.z));
 let rippleA=sin(p.z*12.3+t*2.4+sin(p.x*.94+t*.6)*1.7+sin(p.x*2.6+p.z*.83)*.43);
 let rippleB=sin(p.z*20.2+p.x*2.4-t*1.8+cos(p.x*3.7-p.z*1.3+t)*.9);
 let rippleC=sin(p.x*6.+p.z*39.+1.5*sin(p.x*1.35+t*1.9));
 let ripple=rippleA*.52+rippleB*.28+rippleC*.2;
 let glint=smoothstep(.8,.98,ripple)*near;
 return vec3f(near*(rippleB*.0013+rippleC*.001),ripple*.012*near,glint*(.43+anime*.4));
}`);
export async function river(
  scene,
  time,
  anime,
  wind,
  landscape,
  bed,
  light,
  environment,
) {
  const target = new T.RenderTarget(1120, 630, { type: T.HalfFloatType });
  target.texture.name = "Reflection";
  const mirror = new T.PerspectiveCamera();
  const surface = new T.MeshBasicNodeMaterial();
  const r = chop(positionWorld, time, anime).mul(wind);
  const reflected = texture(
    target.texture,
    vec2(screenUV.x, screenUV.y.oneMinus()).add(r.xy),
  ).rgb;
  const color = vec3(0.012, 0.16, 0.19).add(vec3(0, 0.16, 0.23).mul(anime));
  surface.colorNode = reflected.mul(0.62).add(color.mul(0.52)).add(r.z);
  const physical = new T.MeshBasicNodeMaterial();
  physical.side = T.DoubleSide;
  const { state, atlas } = await dynamics(scene, bed, light, time);
  const coord = vec2(
    positionWorld.x.div(64).add(0.5),
    positionWorld.z.div(-96),
  );
  const field = texture(atlas.value, coord);
  const wake = texture(state.value, coord);
  const flow = field.xy.mul(light.flow);
  const vert = texture(
    state.value,
    vec2(positionLocal.x.div(64).add(0.5), positionLocal.y.add(150).div(96)),
  ).level(0);
  physical.positionNode = positionLocal.add(
    vec3(0, 0, vert.r.mul(light.waveHeight)),
  );
  light.radianceCache = texture(new T.DataTexture(new Uint8Array(4), 1, 1));
  light.radianceCache.value.needsUpdate = true;
  light.priorView = uniform(new T.Matrix4());
  light.rayWeight = uniform(0);
  const skyMap = texture(environment);
  const gravel = texture(gravelMap());
  const bathymetry = texture(bed);
  const depth = texture(
    bed,
    vec2(positionWorld.x.div(64).add(0.5), positionWorld.z.div(-96)),
  ).r;
  const local = wgslFn(`
fn wakeNormal(coord:vec2f,image:texture_2d<f32>,s:sampler)->vec3f{
 let d=1./vec2f(textureDimensions(image));
 let x=textureSampleLevel(image,s,coord+vec2f(d.x,0.),0.).r-textureSampleLevel(image,s,coord-vec2f(d.x,0.),0.).r;
 let z=textureSampleLevel(image,s,coord+vec2f(0.,d.y),0.).r-textureSampleLevel(image,s,coord-vec2f(0.,d.y),0.).r;
 return vec3f(-x*.23,z*.56,0.);
}`)(coord, state, sampler(state));
  const drift = flow.mul(time.mul(1.6).sin().mul(0.045));
  const current = wgslFn(
    waveSource.replace("fn current(", "fn surfaceCurrent("),
  )(positionWorld.sub(vec3(drift.x, 0, drift.y)), time)
    .mul(wind)
    .add(local.mul(light.waveHeight));
  const rippled = texture(
    target.texture,
    vec2(screenUV.x, screenUV.y.oneMinus()).add(
      current.xy.mul(vec2(1.9, 1.34)),
    ),
  ).rgb;
  physical.colorNode = wgslFn(waterSource + waveSource + raySource)(
    positionWorld,
    cameraPosition,
    rippled,
    depth,
    current,
    light.direct,
    light.reflection,
    bathymetry,
    sampler(bathymetry),
    light.trace,
    light.caustic,
    time,
    wind,
    gravel,
    sampler(gravel),
    wake,
    field,
    vec4(light.foam, light.sediment, light.opticalDepth, light.waterScatter),
    vec4(light.mirrorRough, light.waterBelow, light.flowOnly, light.flow),
    light.direction,
    light.radianceCache,
    sampler(light.radianceCache),
    light.priorView,
    vec4(light.rayWeight, light.mirrorRough, light.glossSteps, light.thickness),
    skyMap,
    sampler(skyMap),
  );
  const water = new T.Mesh(new T.PlaneGeometry(370, 330, 256, 256), surface);
  // Pack vertices around the simulated channel, with coarse distant edges.
  const verts = water.geometry.attributes.position;
  for (let i = 0; i < verts.count; i++) {
    const u = (i % 257) / 256,
      v = Math.floor(i / 257) / 256;
    const x = u === 0 ? -185 : u === 1 ? 185 : (u - 0.5) * 64;
    const d = v === 0 ? -15 : v === 1 ? 315 : v * 96;
    verts.setXY(i, x, d - 150);
  }
  water.rotation.x = -Math.PI / 2;
  water.position.z = -150;
  light.waterMesh = water;
  scene.add(water);
  let old = "",
    last = -99;
  return function reflect(renderer, cam, force, exporting, scale = 1) {
    target.setSize(Math.round(1120 * scale), Math.round(630 * scale));
    water.material = landscape.visible ? physical : surface;
    const key = [
      scale,
      ...cam.position.toArray(),
      ...cam.quaternion.toArray(),
      cam.aspect,
      cam.fov,
    ].join();
    if (
      key === old &&
      !force &&
      Math.abs(time.value - last) < (exporting ? 0.1 : 0.5)
    )
      return;
    old = key;
    last = time.value;
    mirror.copy(cam);
    mirror.layers.disable(1);
    mirror.position.y *= -1;
    const gaze = cam.getWorldDirection(new T.Vector3());
    gaze.y *= -1;
    mirror.lookAt(mirror.position.clone().add(gaze));
    water.visible = false;
    renderer.setRenderTarget(target);
    renderer.render(scene, mirror);
    renderer.setRenderTarget(null);
    water.visible = true;
  };
}
