import { streaming } from "./trail.js";
import { visibility } from "../engine/visibility.js";
import * as T from "three/webgpu";
import {
  uniform,
  mix,
  attribute,
  positionLocal,
  vec3,
  wgslFn,
  cameraPosition,
} from "three/tsl";

// Each instance carries one root and shape seed. The GPU grows a tapered
// ribbon, turns its broad side toward the viewer and bends it in a traveling gust.
const blade = wgslFn(`
fn growBlade(vertex:vec3f,root:vec4f,shape:vec4f,eye:vec3f,t:f32,wind:f32,displacement:f32,bearing:vec2f)->vec3f{
 let a=shape.x;
 let dir=vec2f(cos(a),sin(a));
 let v=vertex.y;
 let d=distance(eye,root.xyz);
 let toward=(eye.xz-root.xz)/max(.001,length(eye.xz-root.xz));
 let width=shape.y*(1.+.021*min(30.,d));
 let side=mix(vec2f(-toward.y,toward.x),dir,.33)*width*vertex.x;
 let wave=sin(root.x*.82+root.z*1.53+t*1.74)+.41*sin(dot(root.xz,vec2f(5.3,3.2))-t*3.23+a*.31);
 let bend=(dir*shape.z+wind*bearing*(.22+.22*wave))*v*v;
 let len=root.w*(1.-smoothstep(30.,46.,d));
 let dxz=side+len*bend;
 return root.xyz+vec3f(dxz.x,shape.w*displacement+len*(v-.28*dot(bend,bend)),dxz.y);
}`);

export function meadow(scene, ground, noise, light, time, wind, shade) {
  const material = new T.MeshBasicNodeMaterial({ side: T.DoubleSide });
  const root = attribute("bladeRoot", "vec4"),
    shape = attribute("bladeShape", "vec4");
  material.positionNode = blade(
    positionLocal,
    root,
    shape,
    cameraPosition,
    time,
    wind.mul(light.breeze(root.xyz)),
    light.displacement,
    light.bearing,
  ).add(
    light.push(root.xyz).mul(light.grassPress).mul(root.w).mul(positionLocal.y),
  );
  const patch = attribute("bladeAge", "float");
  const tint = attribute("bladeColor", "vec3");
  const pigment = mix(
    tint,
    vec3(0.29, 0.184, 0.048),
    patch.mul(light.senescence ?? 0),
  );
  const grade = attribute("gradient", "float");
  const glint = shape.x
    .cos()
    .mul(0.33)
    .add(0.67)
    .mul(grade)
    .mul(light.bladeLight ?? 0);
  const rim = vec3(0.055, 0.051, 0.006).mul(glint).mul(shade).mul(light.direct);
  material.colorNode = pigment.mul(attribute("gradient", "float")).mul(
    vec3(0.18, 0.28, 0.42)
      .mul(light.openness)
      .add(light.irradiance)
      .add(vec3(1.33, 1.26, 0.81).mul(light.direct).mul(shade)),
  );
  material.colorNode = material.colorNode.add(rim);
  light.debugGrass = uniform(0);
  const distance = root.xyz.distance(cameraPosition);
  const debug = mix(
    vec3(0.05, 0.82, 0.37),
    vec3(0.96, 0.25, 0.06),
    distance.smoothstep(10, 37),
  );
  material.colorNode = mix(material.colorNode, debug, light.debugGrass);
  let seed = 22771;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const tiles = new Map();
  for (let i = 0; i < 83500; i++) {
    const bankPatch = i % 3 === 0;
    const d = bankPatch
      ? 15 + random() * 16 + Math.sin(i) * 2
      : 1.5 + random() ** 1.42 * 39;
    const x = bankPatch
      ? -14 + random() * 16 + Math.sin(i * 0.738) * 2
      : (random() - 0.5) * Math.min(51, d * 2.12 + 2);
    if (Math.abs(x) > d * 1.08) continue;
    const y = ground(x, d);
    if (y < 0.105 || y < 4.27 - 0.39 * d) continue;
    const patch = noise(x * 0.84, d * 0.84),
      h = 0.094 + 0.24 * patch + 0.06 * random();
    const dry = 0.42 * noise(x * 0.4, d * 0.4) + 0.31 * random() + 0.19 * patch;
    const key = Math.floor(x / 6) + 64 * Math.floor(d / 6);
    if (!tiles.has(key))
      tiles.set(key, { roots: [], shapes: [], colors: [], ages: [] });
    const { roots, shapes, colors, ages } = tiles.get(key);
    const n = 4 + Math.floor(4 * patch);
    for (let j = 0; j < n; j++) {
      const a = random() * Math.PI * 2,
        r = random() * 0.138;
      const u = x + Math.cos(a) * r,
        v = d + Math.sin(a) * r;
      const base = light.surfaceY(u, v);
      if (base < 0.065) continue;
      roots.push(u, base - 0.013, -v, h * (0.46 + random() * 0.83));
      shapes.push(
        a,
        0.0043 + 0.0064 * random(),
        0.09 + 0.54 * random(),
        light.liftAt(u, v),
      );
      ages.push(T.MathUtils.smoothstep(dry + 0.19 * patch, 0.53, 1.03));
      const tone = 0.77 + 0.73 * random();
      colors.push(
        (0.024 + 0.27 * dry * dry) * tone,
        (0.088 + 0.19 * dry) * tone,
        (0.015 + 0.033 * dry) * tone,
      );
    }
  }
  const patches = [];
  for (const { roots, shapes, colors, ages } of tiles.values()) {
    if (!roots.length) continue;
    const g = new T.InstancedBufferGeometry();
    g.setAttribute(
      "position",
      new T.Float32BufferAttribute(
        [-1, 0, 0, 1, 0, 0, -0.63, 0.61, 0, 0.63, 0.61, 0, 0, 1, 0],
        3,
      ),
    );
    g.setAttribute(
      "gradient",
      new T.Float32BufferAttribute([0.14, 0.14, 0.84, 0.92, 1.64], 1),
    );
    g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
    for (const [name, data, size] of [
      ["bladeRoot", roots, 4],
      ["bladeAge", ages, 1],
      ["bladeShape", shapes, 4],
      ["bladeColor", colors, 3],
    ])
      g.setAttribute(
        name,
        new T.InstancedBufferAttribute(new Float32Array(data), size),
      );
    const box = new T.Box3()
      .setFromBufferAttribute(g.attributes.bladeRoot)
      .expandByScalar(0.8);
    g.boundingSphere = box.getBoundingSphere(new T.Sphere());
    const mesh = new T.Mesh(g, material);
    mesh.layers.set(1);
    scene.add(mesh);
    patches.push({ mesh, count: roots.length / 4 });
  }
  streaming(scene, light, material, patches[0].mesh.geometry);
  light.updateMeadow = visibility(patches);
}
