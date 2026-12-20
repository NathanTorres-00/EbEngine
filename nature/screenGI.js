import * as T from "three/webgpu";
import { rtt, texture, uniform, wgslFn, uv, sampler } from "three/tsl";
import { ssgi } from "three/addons/tsl/display/SSGINode.js";

// Keep the bounce in linear HDR. Reproject into last frame's jittered camera,
// rejecting off-screen samples and occlusion changes via the stored view depth.
const denoise = wgslFn(`
fn filterBounce(st:vec2f,z:f32,gi:texture_2d<f32>,previous:texture_2d<f32>,s:sampler,inv:mat4x4f,reproject:mat4x4f,history:f32,edgeWeight:f32)->vec4f{
 let d=-z;
 if(d>100.){return vec4f(0.,0.,0.,d);}
 let size=vec2i(textureDimensions(gi));
 let p=vec2i(st*vec2f(size));
 var sum=vec3f(0.);
 var upper=vec3f(0.);var weights=0.;
 let center=textureLoad(gi,p,0).rgb;
 for(var i=-1;i<=1;i++){
   for(var j=-1;j<=1;j++){
    let q=clamp(p+vec2i(i,j),vec2i(0),size-1);
    let c=min(textureLoad(gi,q,0).rgb,vec3f(.68));
    let w=select(1.,4.,i==0&&j==0)/(1.+edgeWeight*28.*length(c-center));
    sum+=c*w;weights+=w;
    upper=max(upper,c);
   }
 }
 let current=sum/weights;
 let view=inv*vec4f(st*vec2f(2.,-2.)+vec2f(-1.,1.),1.,1.);
 let clip=reproject*vec4f(view.xyz*(z/view.z),1.);
 let lastUV=clip.xy/max(.0001,clip.w)*vec2f(.5,-.5)+.5;
 if(history<=0.||clip.w<=0.||any(lastUV<=vec2f(0.))||any(lastUV>=vec2f(1.))){return vec4f(current,d);}
 let prior=textureSampleLevel(previous,s,lastUV,0.);
 let dz=abs(prior.a-clip.w)/max(1.,d);
 let accept=1.-smoothstep(.012,.055,dz);
 return vec4f(mix(current,clamp(prior.rgb,vec3f(0.),upper+.025),history*accept),d);
}`);
const composite = wgslFn(`
fn applyBounce(c:vec3f,z:f32,b:vec4f,amount:f32,solo:f32)->vec3f{
 let gate=(1.-smoothstep(.035,.18,abs(-z-b.a)/max(1.,-z)))*(1.-smoothstep(45.,98.,-z));
 let bounce=b.rgb*amount*gate;
 let reflectivity=clamp(sqrt(max(c,vec3f(0.))),vec3f(.13),vec3f(.8));
 return mix(c+bounce*reflectivity,bounce*2.,solo);
}`);
const scale = 0.25;
export function screenGI(renderer, camera, source, light) {
  const trace = ssgi(
    source.getTextureNode(),
    source.getTextureNode("depth"),
    null,
    camera,
  );
  trace.resolutionScale = scale;
  trace.sliceCount.value = 1;
  trace.stepCount.value = 8;
  trace.giIntensity.value = 6;
  trace.radius.value = 3;
  trace.thickness.value = 0.36;
  trace.backfaceLighting.value = 0.38;
  const history = new T.RenderTarget(1, 1, {
    type: T.HalfFloatType,
    depthBuffer: false,
  });
  const prior = texture(history.texture),
    weight = uniform(0);
  const transform = uniform(new T.Matrix4()),
    last = new T.Matrix4();
  const z = source.getViewZNode();
  const filtered = rtt(
    denoise(
      uv(),
      z,
      trace.getGINode(),
      prior,
      sampler(prior),
      uniform(camera.projectionMatrixInverse),
      transform,
      weight,
      light.spatialGI,
    ),
    null,
    null,
    { resolutionScale: scale, depthBuffer: false },
  );
  filtered.value.name = "GI filter";
  let valid = false;
  return {
    apply: (c) => composite(c, z, filtered, light.ssgi, light.giOnly),
    prepare(state, reset) {
      if (!state.ssgi) {
        valid = false;
        return;
      }
      const w = Math.max(1, Math.floor(renderer.domElement.width * scale)),
        h = Math.max(1, Math.floor(renderer.domElement.height * scale));
      if (history.width !== w || history.height !== h) {
        history.setSize(w, h);
        renderer.initRenderTarget(history);
        valid = false;
      }
      trace.radius.value = state.traceRadius;
      trace.thickness.value = state.thickness;
      trace.backfaceLighting.value = state.backs;
      trace.stepCount.value = state.giSteps;
      trace.useTemporalFiltering = state.giHistory > 1;
      transform.value.multiplyMatrices(last, camera.matrixWorld);
      weight.value = valid && !reset ? 1 - 1 / state.giHistory : 0;
    },
    save() {
      renderer.copyTextureToTexture(filtered.value, history.texture);
      last.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      valid = true;
    },
  };
}
