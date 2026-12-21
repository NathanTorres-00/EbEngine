import { daylight } from "./daylight.js";
import * as T from "three/webgpu";
import {
  texture3D,
  sampler,
  uniform,
  uv,
  wgslFn,
  texture,
  positionWorld,
  cameraPosition,
  vec2,
  vec4,
  atan,
  asin,
} from "three/tsl";
import skySource from "./sky.wgsl?raw";

export function decodeVolume(buffer) {
  const header = new DataView(buffer);
  if (header.getUint32(0) !== 0x45425631) throw Error("Invalid EB volume");
  const dims = [4, 8, 12].map((offset) => header.getUint32(offset, true));
  if (
    dims.some((n) => n < 1 || n > 352) ||
    buffer.byteLength !== 16 + 2 * dims[0] * dims[1] * dims[2]
  )
    throw Error("Invalid volume dimensions");
  const field = new T.Data3DTexture(new Uint8Array(buffer, 16), ...dims);
  field.format = T.RGFormat;
  field.minFilter = field.magFilter = T.LinearFilter;
  field.needsUpdate = true;
  return { field, dims };
}
export function skyWorld(renderer, scene, buffer, time, light) {
  let volume = decodeVolume(buffer);
  const map = new T.RenderTarget(5120, 1440, {
    depthBuffer: false,
    type: T.HalfFloatType,
  });
  map.texture.name = "Cloud bake";
  map.texture.wrapS = T.RepeatWrapping;
  const density = texture3D(volume.field);
  const dims = uniform(new T.Vector3());
  const controls = uniform(new T.Vector4());
  const hdr = uniform(0);
  const material = new T.NodeMaterial();
  material.fragmentNode = wgslFn(skySource)(
    uv(),
    density,
    sampler(density),
    dims,
    controls,
    hdr,
    light.direction,
    vec4(light.cloudBounce, light.silver, light.skyBlue, light.weather),
  );
  const sun = daylight(renderer, density, dims, controls, time, light);
  const quad = new T.QuadMesh(material);
  const direction = positionWorld.sub(cameraPosition).normalize();
  const coord = vec2(
    atan(direction.x, direction.z.negate())
      .add(time.mul(0.0014).sin().mul(0.18))
      .div(Math.PI * 2)
      .add(0.5),
    asin(direction.y)
      .negate()
      .add(Math.PI / 2)
      .div(Math.PI / 2 + 0.16),
  );
  const domeMat = new T.MeshBasicNodeMaterial({
    side: T.BackSide,
    depthWrite: false,
    fog: false,
  });
  domeMat.colorNode = texture(map.texture, coord).rgb.pow(2.2);
  const dome = new T.Mesh(new T.SphereGeometry(2300, 64, 32), domeMat);
  dome.frustumCulled = false;
  dome.onBeforeRender = (_renderer, _scene, cam) => {
    dome.position.copy(cam.position);
    dome.updateMatrixWorld();
  };
  dome.renderOrder = -20;
  scene.add(dome);
  function bake(s) {
    hdr.value = Number(s.photo);
    dims.value.set(...volume.dims).divideScalar(volume.dims[0]);
    controls.value.set(s.anime, s.cloudSize, s.density, s.quality);
    sun.bake();
    renderer.setRenderTarget(map);
    quad.render(renderer);
    renderer.setRenderTarget(null);
  }
  return {
    sun,
    environment: map.texture,
    bake,
    info: () => volume.dims.join(" × "),
    replace(data) {
      const next = decodeVolume(data);
      density.value = next.field;
      volume.field.dispose();
      volume = next;
    },
  };
}
