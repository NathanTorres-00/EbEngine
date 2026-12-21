import * as T from "three/webgpu";
import {
  rtt,
  sampler,
  texture,
  uv,
  uniform,
  wgslFn,
  positionWorld,
} from "three/tsl";
import optical from "./transmission.wgsl?raw";
import air from "./air.wgsl?raw";

// Composite three scales of overhead cloud once, so each ray step needs one tap.
const weatherLayer = wgslFn(`
fn weatherLayer(uv:vec2f,clouds:texture_2d<f32>,filtering:sampler)->vec4f{
 let q=(uv-.5)*vec2f(320.,288.);
 let a=textureSampleLevel(clouds,filtering,fract(q/vec2f(80.,72.)+vec2f(.03,.46)),0.).x;
 let b=textureSampleLevel(clouds,filtering,fract(vec2f(q.y,-q.x)/vec2f(36.,32.)+vec2f(.19,.35)),0.).x;
 let c=textureSampleLevel(clouds,filtering,fract(q/vec2f(16.,24.)+vec2f(.24,.16)),0.).x;
 // Wind-sheared openings in the cloud deck.
 let d=textureSampleLevel(clouds,filtering,fract(vec2f(q.x/20.-q.y/48.,q.y/144.)+vec2f(.45,.55)),0.).x;
 let l=smoothstep(.08,.88,a)*(.28+.72*b)*(.42+.58*c);
 let gaps=smoothstep(.29,.94,d);
 let clear=mix(l*(.31+.69*gaps),max(l,gaps),.4);
 return vec4f(clear,clear,clear,1.);
}`);
// Project each sample down the same sun vector, in world units.
const projection = `
fn beam(p:vec3f,t:f32,scale:f32,clouds:texture_2d<f32>,filtering:sampler,solar:vec3f)->f32{
 var q=(p.xz-solar.xz*p.y/max(.16,solar.y)+vec2f(sin(t*.008)*16.,0.))/scale;
 let outside=smoothstep(0.,38.,p.z);
 q+=outside*vec2f(22.*sin(p.z*.043)+13.*sin(p.x*.054+p.z*.031),17.*sin(p.x*.026));
 let flux=textureSampleLevel(clouds,filtering,fract(q/vec2f(320.,288.)+.5),0.).x;
 let billows=sin(q.x*.034+1.6*sin(q.y*.046))+sin(q.y*.063+.8*cos(q.x*.057));
 return mix(.127+1.83*flux,.44+.45*smoothstep(-.8,1.3,billows)+.31*flux,outside);
}`;
export function daylight(renderer, field, dims, controls, time, light) {
  const map = new T.RenderTarget(512, 512, { depthBuffer: false });
  const layer = new T.RenderTarget(1536, 1536, { depthBuffer: false });
  const mat = new T.NodeMaterial();
  mat.fragmentNode = wgslFn(optical)(
    uv(),
    field,
    sampler(field),
    dims,
    controls,
    light.direction,
  );
  const quad = new T.QuadMesh(mat);
  const composite = new T.NodeMaterial();
  const cloud = texture(map.texture);
  composite.fragmentNode = weatherLayer(uv(), cloud, sampler(cloud));
  const deck = new T.QuadMesh(composite);
  const weather = texture(layer.texture);
  const direct = wgslFn(projection)(
    positionWorld,
    time,
    controls.y,
    weather,
    sampler(weather),
    light.direction,
  )
    .mul(light.weather.mul(-0.72).add(1))
    .mul(light.direction.y.mul(2.4).clamp(0.32, 1));
  return {
    direct,
    weather,
    projection,
    scale: controls.y,
    bake() {
      renderer.setRenderTarget(map);
      quad.render(renderer);
      renderer.setRenderTarget(layer);
      deck.render(renderer);
    },
    volume(source, camera, light) {
      const scatter = wgslFn(air + projection)(
        uv(),
        source.getViewZNode(),
        uniform(camera.matrixWorld),
        uniform(camera.projectionMatrixInverse),
        weather,
        sampler(weather),
        time,
        controls.y,
        light.mist,
        light.sun,
        light.steps,
        light.direction,
        light.fogBank,
        light.weather,
      );
      return rtt(scatter, null, null, {
        resolutionScale: 0.4,
        depthBuffer: false,
      });
    },
  };
}
