import { flotsam } from "./trail.js";
import * as T from "three/webgpu";
import { texture, sampler, uniform, wgslFn, uv } from "three/tsl";

// Derive a steady stream function by integrating cross-channel discharge.
// Its perpendicular gradient steers flow along the banks and around stones.
export function channel(pixels, stones = [], w = 256, h = 384) {
  const depth = new Float32Array(w * h),
    psi = new Float32Array(w * h),
    out = new Float32Array(w * h * 4);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const k = j * w + i;
      depth[k] = pixels[j * 2 * w * 2 + 2 * i] * 0.005;
    }
  for (const [x, y, z, r] of stones) {
    if (y + r * 0.6 < -0.05 || r < 0.09) continue;
    const u = (x + 32) * 4,
      v = -z * 4,
      a = Math.max(1, r * 4);
    for (
      let j = Math.max(0, Math.floor(v - a));
      j <= Math.min(h - 1, v + a);
      j++
    )
      for (
        let i = Math.max(0, Math.floor(u - a));
        i <= Math.min(w - 1, u + a);
        i++
      ) {
        const k = j * w + i;
        depth[k] *= Math.min(1, ((i - u) ** 2 + (j - v) ** 2) / (a * a));
      }
  }
  for (let j = 0; j < h; j++) {
    let sum = 0;
    for (let i = 0; i < w; i++) {
      const k = j * w + i;
      sum += depth[k] ** 1.4;
      psi[k] = sum;
    }
    if (sum > 0) for (let i = 0; i < w; i++) psi[j * w + i] /= sum;
  }
  for (let j = 1; j < h - 1; j++)
    for (let i = 1; i < w - 1; i++) {
      const k = j * w + i,
        d = depth[k];
      if (d < 0.012) continue;
      const gain = 4 / Math.max(0.13, d),
        vx = (psi[k + w] - psi[k - w]) * gain,
        vz = (psi[k + 1] - psi[k - 1]) * gain;
      const speed = Math.max(1, Math.hypot(vx, vz) / 1.6);
      out.set(
        [
          vx / speed,
          vz / speed,
          d,
          Math.min(
            1,
            Math.abs(depth[k + w] - depth[k - w]) * 4 +
              Math.abs(depth[k + 1] - depth[k - 1]) * 2,
          ),
        ],
        k * 4,
      );
    }
  return out;
}
const step = wgslFn(`
fn evolve(st:vec2f,state:texture_2d<f32>,s:sampler,bed:texture_2d<f32>,impulse:vec4f,clock:f32,speed:f32)->vec4f{
 let field=textureSampleLevel(bed,s,st,0.);
 if(field.b<.012){return vec4f(0.);}
 let cell=1./vec2f(textureDimensions(state));
 let coord=st-vec2f(field.x,-field.y)*speed*cell*(4./30.);
 let old=textureSampleLevel(state,s,coord,0.);
 let dx=vec2f(cell.x,0.);let dy=vec2f(0.,cell.y);
 let lap=textureSampleLevel(state,s,coord+dx,0.).r+textureSampleLevel(state,s,coord-dx,0.).r+textureSampleLevel(state,s,coord+dy,0.).r+textureSampleLevel(state,s,coord-dy,0.).r-4.*old.x;
 let delta=(st-impulse.xy)*vec2f(64.,96.);
 let impact=impulse.z*exp(-dot(delta,delta)*13.);
 let breakage=field.a*min(1.,length(field.xy)*speed)*smoothstep(.02,.12,field.b)*(1.-smoothstep(.15,.41,field.b));
 let forcing=breakage*sin(clock*6.2+st.x*242.+st.y*367.);
 let v=(old.g+lap*min(.31,field.b*9.81*16./900.)-.002*old.r)*.957+forcing*.00054+impact*.051;
 let foam=clamp(old.b*.977+.032*breakage*breakage+impact*.67,0.,1.);
 return vec4f(clamp(old.r+v,-.09,.09),v,foam,min(1.,old.a*.992+impact));
}`);
export async function cachedChannel(pixels, stones) {
  if (!window.nativeEB || !globalThis.indexedDB) return channel(pixels, stones);
  let field;
  try {
    const keyBytes = new Uint8Array(
      await new Blob([pixels, JSON.stringify(stones)]).arrayBuffer(),
    );
    const hash = new Uint8Array(
      await crypto.subtle.digest("SHA-256", keyBytes),
    );
    const key =
      "river-v1-" +
      Array.from(hash, (v) => v.toString(16).padStart(2, "0")).join("");
    // IndexedDB supports the desktop app's private origin.
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open("EB river fields", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("fields");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    try {
      const store = db.transaction("fields", "readwrite").objectStore("fields");
      field = await new Promise((resolve, reject) => {
        const req = store.get(key);
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          if (
            req.result instanceof Float32Array &&
            req.result.length === 256 * 384 * 4
          ) {
            resolve(req.result);
            return;
          }
          const value = channel(pixels, stones);
          store.put(value, key);
          resolve(value);
        };
      });
    } finally {
      db.close();
    }
  } catch {
    /* A cache failure must never block startup. */
  }
  return field || channel(pixels, stones);
}
export async function dynamics(scene, bed, light, time) {
  const data = await cachedChannel(bed.image.data, light.stones);
  flotsam(scene, light, time, data);
  const map = new T.DataTexture(
    Uint16Array.from(data, T.DataUtils.toHalfFloat),
    256,
    384,
    T.RGBAFormat,
    T.HalfFloatType,
  );
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  const atlas = texture(map);
  const output = new T.RenderTarget(256, 384, {
      depthBuffer: false,
      type: T.HalfFloatType,
    }),
    history = output.clone();
  output.texture.name = "River waves";
  const state = texture(history.texture),
    impulse = uniform(new T.Vector4());
  const mat = new T.NodeMaterial();
  mat.fragmentNode = step(
    uv(),
    state,
    sampler(state),
    atlas,
    impulse,
    time,
    light.flow,
  );
  const quad = new T.QuadMesh(mat);
  let last,
    initialized = false;
  const drops = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshBasicNodeMaterial({ color: 0xcde8ef }),
    64,
  );
  drops.frustumCulled = false;
  drops.visible = false;
  drops.layers.set(1);
  scene.add(drops);
  const helper = new T.Object3D();
  let event;
  light.splashAt = (x, z, strength = 1) => {
    if (!light.wakes.value) return false;
    const u = x / 64 + 0.5,
      v = -z / 96;
    if (
      u < 0 ||
      u >= 1 ||
      v < 0 ||
      v >= 1 ||
      data[4 * (Math.floor(v * 384) * 256 + Math.floor(u * 256)) + 2] < 0.01
    )
      return false;
    impulse.value.set(u, v, light.splash.value * strength, 0);
    event = { x, z, t: time.value };
    return true;
  };
  light.updateWater = (renderer, exporting) => {
    const t = time.value;
    drops.visible = false;
    if (!initialized || t < last || (!light.wakes.value && last != null)) {
      renderer.initRenderTarget(history);
      renderer.setRenderTarget(history);
      const back = renderer.getClearColor(new T.Color()),
        alpha = renderer.getClearAlpha();
      renderer.setClearColor(0, 0);
      renderer.clear();
      renderer.setClearColor(back, alpha);
      renderer.setRenderTarget(null);
      initialized = true;
      last = undefined;
      event = null;
      impulse.value.z = 0;
    }
    if (!light.wakes.value) return;
    if (
      event &&
      light.drops.value &&
      t >= event.t &&
      t - event.t < 0.85 &&
      !exporting
    ) {
      const age = t - event.t;
      drops.visible = true;
      for (let i = 0; i < 64; i++) {
        const angle = 2.4 * i,
          r = (0.16 + ((i * 37) % 67) / 57) * age,
          y = age * (1.2 + ((i * 13) % 47) * 0.059) - 4.905 * age * age;
        helper.position.set(
          event.x + Math.cos(angle) * r,
          y,
          event.z + Math.sin(angle) * r,
        );
        const size = y > 0 ? 0.009 * light.drops.value : 0;
        helper.scale.set(size, size * 1.65, size);
        helper.updateMatrix();
        drops.setMatrixAt(i, helper.matrix);
      }
      drops.instanceMatrix.needsUpdate = true;
    }
    last ??= t - 1 / 30;
    const ticks = Math.min(3, Math.floor((t - last) * 30 + 0.00001));
    if (!ticks) return;
    renderer.setRenderTarget(output);
    for (let i = 0; i < ticks; i++) {
      quad.render(renderer);
      renderer.copyTextureToTexture(output.texture, history.texture);
      impulse.value.z = 0;
    }
    renderer.setRenderTarget(null);
    last = t - last > 0.2 ? t : last + ticks / 30;
  };
  return { state, atlas };
}
