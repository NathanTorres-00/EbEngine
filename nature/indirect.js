import { heightField } from "./heightField.js";
import * as T from "three/webgpu";
import { wgslFn, texture, sampler, uv, positionWorld, vec2 } from "three/tsl";
import bounce from "./bounce.wgsl?raw";

export function makeIndirect(ground, trees, light, time) {
  const { weather, projection, scale } = light.sky;
  const raw = heightField(ground, trees);
  const tex = new T.DataTexture(
    Uint16Array.from(raw, T.DataUtils.toHalfFloat),
    384,
    384,
    T.RGFormat,
    T.HalfFloatType,
  );
  tex.minFilter = tex.magFilter = T.LinearFilter;
  tex.needsUpdate = true;
  const field = texture(tex);
  const target = new T.RenderTarget(192, 192, {
    type: T.HalfFloatType,
    depthBuffer: false,
  });
  const mat = new T.NodeMaterial();
  mat.fragmentNode = wgslFn(bounce + projection)(
    uv(),
    field,
    sampler(field),
    weather,
    sampler(weather),
    time,
    scale,
    light.rays,
    light.cover,
  );
  const quad = new T.QuadMesh(mat);
  const coord = vec2(
    positionWorld.x.div(128).add(0.5),
    positionWorld.z.div(-128),
  );
  const sample = texture(target.texture, coord);
  const edge = coord.sub(0.5).abs();
  const fade = edge.x.max(edge.y).sub(0.5).mul(-12).clamp(0, 1);
  const gain = fade.mul(light.bounce);
  light.irradiance = sample.rgb.mul(gain).mul(light.sun);
  light.openness = sample.a.mul(gain).mul(0.44).clamp(0, 0.72).oneMinus();
  let last = -100;
  target.texture.name = "World bounce";
  light.updateGI = (renderer, force) => {
    if (light.bounce.value === 0 && last !== -100) return;
    if (!force && Math.abs(time.value - last) < 0.36) return;
    last = time.value;
    renderer.setRenderTarget(target);
    quad.render(renderer);
    renderer.setRenderTarget(null);
  };
}
