import * as T from "three/webgpu";
import {
  Fn,
  textureStore,
  texture,
  instanceIndex,
  uvec2,
  uniform,
  wgslFn,
} from "three/tsl";

// A two-level depth hierarchy. Reduce every pixel of the previous resolve
// (linear eye depth in alpha) to a conservative tile maximum. Skip on cuts,
// jitter-only margins are covered by one extra coarse tile on each side.
const reduce = wgslFn(`
fn farthest(depth:texture_2d<f32>,tile:vec2u)->f32{
 let size=textureDimensions(depth);
 let lo=tile*size/vec2u(96,54);
 let hi=(tile+1u)*size/vec2u(96,54);
 var z=0.;
 for(var y=lo.y;y<hi.y;y++){
  for(var x=lo.x;x<hi.x;x++){z=max(z,textureLoad(depth,vec2u(x,y),0).a);}
 }
 return z;
}`);
const test = wgslFn(`
fn visiblePatch(depth:texture_2d<f32>,v:mat4x4f,p:mat4x4f,b:vec4f)->bool{
 let eye=v*vec4f(b.xyz,1.);
 let near=-eye.z-b.w;
 if(near<1.){return true;}
 let scale=vec2f(p[0].x,p[1].y);
 let ndc=scale*eye.xy/-eye.z;
 let extent=(abs(ndc)+scale)*b.w/near;
 let mid=(ndc*vec2f(.5,-.5)+.5)*vec2f(96.,54.);
 let halfExtent=extent*vec2f(48.,27.);
 let lo=max(vec2i(0),vec2i(floor(mid-halfExtent))-1);
 let hi=min(vec2i(95,53),vec2i(ceil(mid+halfExtent))+1);
 for(var y=lo.y;y<=hi.y;y++){
  for(var x=lo.x;x<=hi.x;x++){
   if(textureLoad(depth,vec2i(x,y),0).r>=near-.5){return true;}
  }
 }
 return false;
}`);
export function hierarchy(history, camera) {
  const tiles = new T.StorageTexture(96, 54);
  tiles.type = T.FloatType;
  tiles.format = T.RedFormat;
  const kernel = Fn(() => {
    const coord = uvec2(instanceIndex.mod(96), instanceIndex.div(96));
    textureStore(tiles, coord, reduce(texture(history), coord)).toWriteOnly();
  })().compute(96 * 54);
  const view = uniform(camera.matrixWorldInverse),
    projection = uniform(camera.projectionMatrix);
  return { kernel, visible: (s) => test(texture(tiles), view, projection, s) };
}
