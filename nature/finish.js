import * as T from "three/webgpu";
import { uniform, texture, wgslFn, rtt, uv, sampler } from "three/tsl";

// A static camera gets a new subpixel sample each frame. Reject fast local
// changes (river glints, leaf silhouettes) even when the camera is stationary.
// Reconstruct the previous UV from linear view depth. Alpha holds linear
// depth so newly revealed banks and leaf edges reject stale color.
const resolve = wgslFn(`
fn resolveHistory(rgb:vec3f,z:f32,st:vec2f,prior:texture_2d<f32>,s:sampler,inv:mat4x4f,prev:mat4x4f,weight:f32,reject:f32)->vec4f{
 let ray=inv*vec4f(st*vec2f(2.,-2.)+vec2f(-1.,1.),1.,1.);
 let clip=prev*vec4f(ray.xyz*(z/ray.z),1.);
 let old=clip.xy/max(.0001,clip.w)*vec2f(.5,-.5)+.5;
 if(weight<=0.||clip.w<=0.||any(old<=vec2f(0.))||any(old>=vec2f(1.))){return vec4f(rgb,-z);}
 let sample=textureSampleLevel(prior,s,old,0.);
 let dz=abs(sample.a-clip.w)/max(1.,-z);
 let delta=abs(rgb-sample.rgb);
 let change=max(delta.r,max(delta.g,delta.b))*reject;
 let trust=(1.-smoothstep(.012,.05,dz))*(1.-smoothstep(.055,.31,change));
 let limit=vec3f(.14);
 return vec4f(mix(rgb,clamp(sample.rgb,rgb-limit,rgb+limit),weight*trust),-z);
}`);

const grade = wgslFn(`
fn response(color:vec3f,film:f32,ev:f32,knee:f32,grade:vec4f)->vec3f{
 let white=color*vec3f(1.+grade.x*.19,1.,1.-grade.x*.21);
 let sat=mix(vec3f(dot(white,vec3f(.2126,.7152,.0722))),white,grade.y);
 let c=max(vec3f(0.),((sat-.18)*grade.z+.18)*exp2(ev+grade.w));
 let x=pow(c,vec3f(1.13))*1.34;
 let peak=max(x.r,max(x.g,x.b));
 let headroom=1.-knee;
 let compressed=knee+headroom*(1.-exp(-max(peak-knee,0.)/headroom));
 let mapped=x*min(1.,compressed/max(.00001,peak));
 let Y=dot(mapped,vec3f(.2126,.7152,.0722));
 let graded=mix(mapped,vec3f(Y),.07+.48*smoothstep(.77,2.,peak));
 return mix(c,graded,film);
}`);

export function temporalStep(index, frames, reset) {
  if (reset || frames < 2) return { index: 0, weight: 0, x: 0, y: 0 };
  const i = index % 8;
  // Eight centered, rotated subpixel positions in sixteenths of a pixel.
  const [x, y] = [
    [1, -3],
    [-1, 3],
    [5, 1],
    [-5, -1],
    [3, 7],
    [-3, -7],
    [7, -5],
    [-7, 5],
  ][i];
  return {
    index: index + 1,
    weight: 1 - 1 / Math.min(index + 2, frames),
    x: x / 16,
    y: y / 16,
  };
}

export function finish(renderer, camera, light, sourceColors, screen, depth) {
  const history = new T.RenderTarget(1, 1, {
    depthBuffer: false,
    type: T.HalfFloatType,
  });
  light.historyDepth = history.texture;
  const weight = uniform(0);
  const prior = texture(history.texture);
  const inverse = uniform(camera.projectionMatrixInverse),
    previous = uniform(new T.Matrix4()),
    lastVP = new T.Matrix4(),
    reject = uniform(1);
  let angle = "";
  const pipelines = new Map();
  let lastExport,
    last = "",
    index = 0;
  function chain(id, accumulate, enabled) {
    const key = id * 4 + Number(accumulate) + 2 * Number(enabled);
    if (!pipelines.has(key)) {
      const pipeline = new T.RenderPipeline(renderer);
      const source = enabled
        ? screen.apply(sourceColors[id])
        : sourceColors[id];
      const result = accumulate
        ? rtt(
            resolve(
              source,
              depth,
              uv(),
              prior,
              sampler(prior),
              inverse,
              previous,
              weight,
              reject,
            ),
            null,
            null,
            {
              depthBuffer: false,
            },
          )
        : null;
      if (result) result.value.name = "Temporal + composite";
      pipeline.outputNode = grade(
        result ? result.rgb : source,
        light.film,
        light.ev,
        light.knee,
        light.grade,
      );
      pipelines.set(key, { pipeline, result });
    }
    return pipelines.get(key);
  }
  return (state, changed, exporting, q) => {
    const width = renderer.domElement.width,
      height = renderer.domElement.height;
    const key = [q.scale, camera.fov, width, height, exporting].join();
    const turn = [
      ...camera.position.toArray(),
      ...camera.quaternion.toArray(),
    ].join();
    const reset = changed || last !== key || (!q.reproject && turn !== angle);
    angle = turn;
    reject.value = q.rejection;
    last = key;
    const jitter = temporalStep(index, state.history, reset);
    index = jitter.index;
    weight.value = jitter.weight;
    const id =
      Number(state.blur > 0 || light.optics.value.x > 0) +
      2 * Number(state.contact > 0) +
      4 * Number(state.mist > 0);
    const { pipeline, result } = chain(id, state.history > 1, state.ssgi > 0);
    if (result && (history.width !== width || history.height !== height)) {
      history.setSize(width, height);
      renderer.initRenderTarget(history);
    }
    camera.updateMatrixWorld();
    if (jitter.weight) {
      camera.projectionMatrix.elements[8] += (2 * jitter.x) / (width * q.scale);
      camera.projectionMatrix.elements[9] +=
        (2 * jitter.y) / (height * q.scale);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    }
    light.radianceCache.value = history.texture;
    if (!result && history.width === 1) renderer.initRenderTarget(history);
    light.priorView.value.copy(lastVP);
    light.rayWeight.value = result && !reset ? state.tracedGloss : 0;
    previous.value.multiplyMatrices(lastVP, camera.matrixWorld);
    light.previousLens.value.copy(
      reset ? camera.projectionMatrix : previous.value,
    );
    lastVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    screen.prepare(state, light.resetGI || lastExport !== exporting);
    lastExport = exporting;
    light.resetGI = false;
    pipeline.render();
    if (state.ssgi) screen.save();
    if (jitter.weight) camera.updateProjectionMatrix();
    if (result) renderer.copyTextureToTexture(result.value, history.texture);
  };
}
