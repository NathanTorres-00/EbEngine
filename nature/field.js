import * as T from "three/webgpu";
import {
  mix,
  texture,
  uv,
  positionWorld,
  positionLocal,
  normalWorldGeometry,
  cameraPosition,
  vec2,
  vec3,
  vec4,
  float,
  uniform,
  attribute,
} from "three/tsl";

// Baked by bake-field.mjs. Leaf roots are sampled from the original crowns.
export async function fieldAssets() {
  const loader = new T.TextureLoader();
  async function part(key) {
    const leaf = key.endsWith("leaves");
    const maps = leaf
      ? ["diff", "alpha", "nor_gl"]
      : key.endsWith("branch")
        ? ["diff"]
        : ["diff", "nor_gl"];
    const base = "/field/" + key;
    const [bytes, ...textures] = await Promise.all([
      fetch(base + ".bin").then((r) => {
        if (!r.ok) throw Error("Missing " + base);
        return r.arrayBuffer();
      }),
      ...maps.map(async (id) => {
        const t = await loader.loadAsync(base + "-" + id + ".jpg");
        t.flipY = false;
        t.wrapS = t.wrapT = T.RepeatWrapping;
        t.anisotropy = 2;
        if (id === "diff") t.colorSpace = T.SRGBColorSpace;
        return t;
      }),
    ]);
    if (leaf) return { roots: new Float32Array(bytes), textures };
    const n = new Uint32Array(bytes, 0, 1)[0],
      buffer = new T.InterleavedBuffer(new Float32Array(bytes, 4, n * 8), 8);
    const geo = new T.BufferGeometry();
    for (const [name, size, start] of [
      ["position", 3, 0],
      ["normal", 3, 3],
      ["uv", 2, 6],
    ])
      geo.setAttribute(
        name,
        new T.InterleavedBufferAttribute(buffer, size, start),
      );
    geo.setIndex(new T.BufferAttribute(new Uint32Array(bytes, 4 + n * 32), 1));
    return { geo, textures };
  }
  return Object.fromEntries(
    await Promise.all(
      [
        "ash-body",
        "ash-branch",
        "ash-leaves",
        "coast-body",
        "coast-branch",
        "coast-leaves",
        "stone-body",
      ].map(async (k) => [k, await part(k)]),
    ),
  );
}

// Render just the moving canopy into a small sun-view mask. Terrain and
// understory share it, with the static forest mask covering distant trees.
export function sunMask(light) {
  const target = new T.RenderTarget(768, 768, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  });
  const casters = new T.Scene(),
    cam = new T.OrthographicCamera(-25, 25, 15, -15, 0.1, 120);
  const center = new T.Vector3(2, 2, -24);
  cam.position
    .copy(center)
    .add(new T.Vector3(-0.86, 1, -2.1).multiplyScalar(22));
  cam.lookAt(center);
  cam.updateMatrixWorld();
  const matrix = new T.Matrix4().multiplyMatrices(
    cam.projectionMatrix,
    cam.matrixWorldInverse,
  );
  const clip = uniform(matrix).mul(vec4(positionWorld, 1));
  const st = clip.xy.mul(vec2(0.5, -0.5)).add(0.5);
  const shade = texture(target.texture, st).bias(light.softMask.mul(2.5)).r;
  const edge = st.sub(0.5).abs();
  const fade = float(0.5).sub(edge.x.max(edge.y)).mul(28).clamp();
  const entries = [];
  light.castLeaves = (mesh, owner) => {
    const mat = new T.MeshBasicNodeMaterial({
      side: T.DoubleSide,
      depthTest: false,
      depthWrite: false,
    });
    mat.positionNode = mesh.material.positionNode;
    mat.opacityNode = mesh.material.opacityNode;
    mat.alphaTest = mesh.material.alphaTest;
    mat.colorNode = vec3(1);
    const copy = new T.Mesh(mesh.geometry, mat);
    copy.matrixAutoUpdate = false;
    casters.add(copy);
    entries.push({ mesh, owner, copy });
  };
  let last = -Infinity;
  target.texture.name = "Wind mask";
  light.renderMask = (renderer, t, force, size = 768) => {
    if (!light.moving.value || !light.foliage.value) return;
    if (!force && Math.abs(t - last) < 1 / 30 - 0.001) return;
    cam.position.copy(center).addScaledVector(light.direction.value, 55);
    cam.lookAt(center);
    cam.updateMatrixWorld();
    matrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    target.setSize(size, size);
    last = t;
    for (const { mesh, owner, copy } of entries) {
      copy.visible = owner.visible;
      if (!copy.visible) continue;
      mesh.updateWorldMatrix(true, false);
      copy.matrix.copy(mesh.matrixWorld);
      copy.matrixWorldNeedsUpdate = true;
    }
    const old = renderer.getClearColor(new T.Color()),
      alpha = renderer.getClearAlpha();
    renderer.setClearColor(0, 0);
    renderer.setRenderTarget(target);
    renderer.render(casters, cam);
    renderer.setRenderTarget(null);
    renderer.setClearColor(old, alpha);
  };
  return float(1).sub(
    shade
      .mul(light.moving)
      .mul(fade)
      .mul(light.foliage)
      .mul(0.79)
      .clamp(0, 0.94),
  );
}

function crown(roots, small) {
  const pos = [],
    uvs = [],
    ids = [],
    exposure = [];
  // A sun-space depth estimate shades leaves nested inside the crown.
  const depth = new Map(),
    theta = small ? -1.06 : 1.63;
  const key = (x, y, z) =>
    Math.round((Math.cos(theta) * x + Math.sin(theta) * z + 0.86 * y) * 5) *
      1000 +
    Math.round((-Math.sin(theta) * x + Math.cos(theta) * z + 2.1 * y) * 5);
  for (let j = 0; j < roots.length; j += 3) {
    const id = key(roots[j], roots[j + 1], roots[j + 2]);
    depth.set(id, Math.max(depth.get(id) ?? 0, roots[j + 1]));
  }
  let seed = 951;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let j = 0; j < roots.length; j += 3) {
    const x = roots[j],
      y = roots[j + 1],
      z = roots[j + 2];
    const a = rand() * 6.283,
      h = (small ? 0.17 : 0.064) * (0.61 + 0.7 * rand()),
      s = h * (small ? 0.45 : 0.34);
    const i = pos.length / 3,
      tilt = rand() * 1.8 - 0.6;
    const v = new T.Vector3(Math.cos(a), tilt, Math.sin(a))
      .normalize()
      .multiplyScalar(h);
    const w = new T.Vector3(-Math.sin(a), rand() * 1.45 - 0.72, Math.cos(a))
      .normalize()
      .multiplyScalar(s);
    const u = small ? 0 : Math.floor(rand() * 4) * 0.168;
    const level =
      (0.39 + 0.61 * Math.exp(-2.7 * (depth.get(key(x, y, z)) - y))) *
      (0.49 + 0.52 * rand()) *
      T.MathUtils.clamp((y - 0.28 * z) / (small ? 3.8 : 2.85), 0.28, 1.15);
    for (const [l, r] of [
      [-1, -1],
      [-1, 1],
      [0, -1],
      [0, 1],
      [1, -1],
      [1, 1],
    ]) {
      pos.push(
        x + v.x * l + w.x * r,
        y + v.y * l + w.y * r - l * l * h * 0.24,
        z + v.z * l + w.z * r,
      );
      uvs.push(
        u + (r + 1) * 0.5 * (small ? 0.44 : 0.17),
        (0.5 - l * 0.5) * (small ? 1 : 0.54),
      );
      exposure.push(level * (1 + l * 0.22));
    }
    ids.push(
      i,
      i + 1,
      i + 2,
      i + 2,
      i + 1,
      i + 3,
      i + 2,
      i + 3,
      i + 4,
      i + 4,
      i + 3,
      i + 5,
    );
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
  g.setAttribute("sunAccess", new T.Float32BufferAttribute(exposure, 1));
  g.setIndex(ids);
  g.computeVertexNormals();
  return g;
}
function surface(part, light, leaf = false) {
  const mat = new T.MeshBasicNodeMaterial({ side: T.DoubleSide });
  const maps = part.textures;
  const diffuse = texture(maps[0], uv()).rgb;
  const n = normalWorldGeometry;
  const bump =
    maps.length > 1 ? texture(maps.at(-1), uv()).rgb.sub(0.5) : vec3(0);
  const sun = n
    .add(bump.mul(leaf ? light.leafNormals.mul(0.84) : 0.67))
    .normalize()
    .dot(light.direction ?? vec3(-0.347, 0.403, -0.847));
  const sky = vec3(0.28, 0.35, 0.49).mul(light.openness).add(light.irradiance);
  if (leaf) {
    mat.alphaTest = 0.43;
    mat.opacityNode = texture(maps[1], uv()).r;
    const access = attribute("sunAccess", "float").clamp();
    const thickness = access.oneMinus().mul(0.85).add(0.2);
    const extinction = vec3(-1.15, -0.43, -1.8)
      .mul(thickness)
      .mul(light.leafVeil)
      .exp();
    const forward = positionWorld
      .sub(cameraPosition)
      .normalize()
      .dot(light.direction ?? vec3(-0.347, 0.403, -0.847))
      .max(0)
      .pow(5);
    const scatter = vec3(1.7, 2.3, 0.64)
      .mul(light.subsurface)
      .mul(forward.add(0.16))
      .mul(sun.negate().add(0.45).max(0));
    const direct = vec3(2.4, 2.17, 1.3).mul(
      sun
        .max(0)
        .add(0.25)
        .add(sun.negate().max(0).mul(light.transmission).mul(0.62)),
    );
    mat.colorNode = mix(vec3(0.105, 0.215, 0.034), diffuse, light.leafDetail)
      .mul(attribute("sunAccess", "float"))
      .mul(vec3(1.31, 1.47, 1.24))
      .mul(sky.add(direct.add(scatter).mul(light.direct)))
      .mul(extinction);
    mat.colorNode = mat.colorNode.mul(
      mix(1, bump.y.mul(0.8).add(1), light.leafNormals),
    );
  } else {
    mat.colorNode = diffuse.mul(
      sky.add(vec3(2.32, 1.98, 1.53).mul(sun.max(0)).mul(light.direct)),
    );
  }
  if (!leaf && maps.length > 1) {
    const moss = bump.y
      .add(diffuse.g.sub(diffuse.r))
      .smoothstep(-0.14, 0.24)
      .mul(n.y.mul(0.4).add(0.52))
      .mul(light.patina);
    mat.colorNode = mix(
      mat.colorNode,
      mat.colorNode.mul(vec3(0.65, 1.53, 0.6)).add(vec3(0.013, 0.03, 0.005)),
      moss,
    );
  }
  return mat;
}
export function specimenTrees(scene, trees, light, time, wind) {
  const group = new T.Group();
  scene.add(group);
  for (const [x, y, d, h] of trees) {
    const small = x < 0,
      kind = small ? "ash" : "coast";
    const tree = new T.Group();
    tree.position.set(x, y + 0.065, -d);
    tree.rotation.y = small ? -1.06 : 1.63;
    tree.scale.setScalar(h / (small ? 4.54 : 3.4));
    group.add(tree);
    for (const key of ["body", "branch", "leaves"]) {
      const part = light.assets[kind + "-" + key],
        leaf = key === "leaves";
      const mat = surface(part, light, leaf);
      if (leaf) {
        const flex = positionLocal.y.mul(0.26).pow(2);
        const wave = positionLocal.x
          .mul(2.1)
          .add(positionLocal.z.mul(2.9))
          .add(time.mul(1.74))
          .sin()
          .mul(wind)
          .mul(light.breeze(positionLocal))
          .mul(flex)
          .mul(0.063);
        mat.positionNode = positionLocal.add(
          vec3(wave, wave.mul(0.26), wave.mul(0.56)),
        );
      }
      const mesh = new T.Mesh(leaf ? crown(part.roots, small) : part.geo, mat);
      tree.add(mesh);
      if (leaf) light.castLeaves(mesh, group);
    }
  }
  return group;
}

export function outcrops(scene, ground, light) {
  const part = light.assets["stone-body"],
    mat = surface(part, light);
  let seed = 213;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const sediment = texture(
    light.cliffGrain,
    positionWorld.xz.add(positionWorld.y.mul(0.74)).mul(0.48),
  ).rgb;
  const moss = normalWorldGeometry.y.sub(0.31).mul(2).clamp();
  const baseShade = attribute("rockBase", "float");
  const contact = positionWorld.y
    .sub(baseShade)
    .mul(0.94)
    .add(0.24)
    .clamp(0.22, 1);
  mat.colorNode = mat.colorNode
    .mul(vec3(0.53, 0.7, 0.85))
    .mul(sediment.mul(3.2).add(0.41))
    .mul(contact)
    .mul(mix(vec3(1), vec3(0.73, 1.09, 0.56), moss));
  const heights = [];
  const mesh = new T.InstancedMesh(part.geo, mat, 48),
    tmp = new T.Object3D();
  for (let i = 0; i < 48; i++) {
    const side = i < 28 ? 1 : -1,
      u = rand(),
      x = side * (11 + u * 23),
      d = (side > 0 ? 47 : 62) + u * 9 + rand() * 5 + Math.sin(11 * u) * 1.1;
    const h =
      (2.15 + rand() * 4.6) *
      (0.38 + Math.sin(u * Math.PI)) *
      (i % 4 === 0 ? 0.35 : 1);
    heights.push(ground(x, d));
    tmp.position.set(x, ground(x, d) - 0.26 * h, -d);
    tmp.scale.set(1.1 + rand() * 2.6, h, 0.9 + rand() * 1.7);
    tmp.rotation.set(rand() * 0.38, rand() * 6.28, side * 0.32 + rand() * 0.29);
    tmp.updateMatrix();
    mesh.setMatrixAt(i, tmp.matrix);
  }
  part.geo.setAttribute(
    "rockBase",
    new T.InstancedBufferAttribute(new Float32Array(heights), 1),
  );
  scene.add(mesh);
  light.showCliffs = () => (mesh.visible = !!light.cliffs.value);
}
