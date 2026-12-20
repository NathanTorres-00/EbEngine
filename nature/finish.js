import * as T from "three/webgpu";
import { uniform, texture, wgslFn, rtt } from "three/tsl";

// A static camera gets a new subpixel sample each frame. Reject fast local
// changes (river glints, leaf silhouettes) even when the camera is stationary.
const resolve = wgslFn(`
fn resolveHistory(rgb:vec3f,prior:vec3f,weight:f32)->vec4f{
 let change=abs(rgb-prior);
 let motion=max(change.r,max(change.g,change.b));
 let useHistory=weight*(1.-smoothstep(.085,.44,motion));
 return vec4f(mix(rgb,prior,useHistory),1.);
}`);

const grade = wgslFn(`
fn response(color:vec3f,film:f32,ev:f32,knee:f32)->vec3f{
 let c=max(vec3f(0.),color*exp2(ev));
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

export function finish(renderer, camera, light, sourceColors, screen) {
  const history = new T.RenderTarget(1, 1, {
    depthBuffer: false,
    type: T.HalfFloatType,
  });
  const weight = uniform(0);
  const prior = texture(history.texture);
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
        ? rtt(resolve(source, prior.rgb, weight), null, null, {
            depthBuffer: false,
          })
        : null;
      pipeline.outputNode = grade(
        result ? result.rgb : source,
        light.film,
        light.ev,
        light.knee,
      );
      pipelines.set(key, { pipeline, result });
    }
    return pipelines.get(key);
  }
  return (state, changed, exporting) => {
    const width = renderer.domElement.width,
      height = renderer.domElement.height;
    const key = [
      ...camera.quaternion.toArray(),
      camera.fov,
      width,
      height,
      exporting,
    ].join();
    const reset = changed || last !== key;
    last = key;
    const jitter = temporalStep(index, state.history, reset);
    index = jitter.index;
    weight.value = jitter.weight;
    const id =
      Number(state.blur > 0) +
      2 * Number(state.contact > 0) +
      4 * Number(state.mist > 0);
    const { pipeline, result } = chain(id, state.history > 1, state.ssgi > 0);
    if (result && (history.width !== width || history.height !== height)) {
      history.setSize(width, height);
      renderer.initRenderTarget(history);
    }
    camera.updateMatrixWorld();
    if (jitter.weight) {
      camera.projectionMatrix.elements[8] += (2 * jitter.x) / width;
      camera.projectionMatrix.elements[9] += (2 * jitter.y) / height;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    }
    screen.prepare(state, light.resetGI || lastExport !== exporting);
    lastExport = exporting;
    light.resetGI = false;
    pipeline.render();
    if (state.ssgi) screen.save();
    if (jitter.weight) camera.updateProjectionMatrix();
    if (result) renderer.copyTextureToTexture(result.value, history.texture);
  };
}
