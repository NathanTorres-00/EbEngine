import { heightField } from "./heightField.js";
import * as T from "three/webgpu";
import {
  wgslFn,
  texture,
  sampler,
  uv,
  positionWorld,
  vec2,
  vec4,
  uniform,
  mix,
} from "three/tsl";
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
  const target = new T.RenderTarget(128, 384, {
    type: T.HalfFloatType,
    depthBuffer: false,
  });
  const previous = target.clone();
  const prior = texture(previous.texture);
  const progression = uniform(new T.Vector4());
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
    prior,
    sampler(prior),
    vec4(light.layers, light.feedback, light.bleed, light.leak),
    progression,
    light.direction,
  );
  const quad = new T.QuadMesh(mat);
  const coord = vec2(
    positionWorld.x.div(128).add(0.5),
    positionWorld.z.div(-128),
  );
  // A terrain-relative atlas avoids spending probes in empty sky. Keep taps
  // inside each slice so hardware filtering cannot bleed between elevations.
  const groundY = texture(tex, coord).r;
  const height = positionWorld.y.sub(groundY).sub(0.27).max(0);
  const level = height.div(1.44).sqrt().min(1.999);
  const lo = level.floor();
  const st = coord.y.clamp(0.004, 0.996);
  const tap = (l) => texture(target.texture, vec2(coord.x, st.add(l).div(3)));
  const sample = mix(tap(lo), tap(lo.add(1)), level.fract());
  const edge = coord.sub(0.5).abs();
  const fade = edge.x.max(edge.y).sub(0.5).mul(-12).clamp(0, 1);
  const gain = fade.mul(light.bounce);
  light.irradiance = sample.rgb.mul(gain).mul(light.sun);
  light.openness = sample.a.mul(gain).mul(0.44).clamp(0, 0.72).oneMinus();
  let last = -100,
    frame = 0;
  target.texture.name = "World bounce";
  light.updateGI = (renderer, force) => {
    if (light.bounce.value === 0 && last !== -100) return;
    if (!force && Math.abs(time.value - last) < 0.36) return;
    if (force || time.value < last) frame = 0;
    const history = light.converge.value;
    progression.value.set(
      history > 0 ? (frame % 16) * 0.392699 : 0,
      Number(frame > 0),
      light.skylight.value,
      Math.min(history, frame / (frame + 1)),
    );
    if (!frame) renderer.initRenderTarget(previous);
    frame++;
    last = time.value;
    renderer.setRenderTarget(target);
    quad.render(renderer);
    renderer.setRenderTarget(null);
    renderer.copyTextureToTexture(target.texture, previous.texture);
  };
}
