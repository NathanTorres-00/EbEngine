import { trail } from "./trail.js";
import { highlands, uplandForest } from "./range.js";
import { forestFloor } from "./floor.js";
import { partitionSurface, partitionInstances } from "../engine/partition.js";
import { sunMask, outcrops } from "./field.js";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { meadow } from "./meadow.js";
import { refineBanks, displace, gridSampler, shapeStone } from "./relief.js";
import { groundContacts } from "./contacts.js";
import { flora } from "./plants.js";
import { surfaceMap } from "./materials.js";
import surfaceSource from "./surface.wgsl?raw";
import { makeIndirect } from "./indirect.js";
import { growTrees } from "./canopy.js";
import * as T from "three/webgpu";
import {
  attribute,
  positionWorld,
  positionLocal,
  texture,
  cameraPosition,
  normalWorldGeometry,
  vec3,
  vec2,
  float,
  wgslFn,
  mix,
} from "three/tsl";
import { forest } from "./woods.js";
import groundSource from "./ground.wgsl?raw";

// Continuous cloud cover shared by grass, canopy, cobbles and ground.
const sunlight = wgslFn(`
fn sunlight(p:vec3f,t:f32)->f32 {
 let q=p.xz+vec2f(.08*t,0.);
 let hills=sin(.163*q.x+.073*q.y+.93*sin(.24*q.y))*.31+sin(.32*q.y-.1*q.x)*.19;
 let broad=sin(.116*q.y+.1*q.x+.82*sin(.195*q.x-.037*q.y))*.5;
 return .07+1.13*smoothstep(-.44,.34,broad+hills+.16);
}`);
const soil = wgslFn(groundSource + surfaceSource);
export function naturalValley({
  scene,
  terrain,
  stride,
  groundMat,
  ridges,
  light,
  ground,
  bank,
  noise,
  rand,
  time,
  wind,
}) {
  trail(light, time);
  light.direct = mix(
    sunlight(positionWorld, time),
    light.beam,
    light.cover,
  ).mul(light.sun);
  const trees = [];
  // Cluster stands by elevation and keep the floodplain open.
  for (let i = 0; i < 25000; i++) {
    const d = 27 + rand() * 194,
      x = (rand() - 0.5) * d * 2.38;
    const b = bank(x, d);
    if (b < 1.3) continue;
    const stand =
      noise(x * 0.072, d * 0.063) * 0.64 + noise(x * 0.24, d * 0.23) * 0.36;
    if (
      stand < 0.48 + 0.21 * Math.max(0, Math.min(1, (101 - d) / 54)) ||
      (d < 60 && Math.abs(x) < d * 0.31)
    )
      continue;
    const y = ground(x, d),
      h = (1.13 + rand() ** 1.7 * 4.83) * Math.min(1, d / 82);
    trees.push([x, y - h * 0.105, d, h, rand() < 0.045]);
  }
  for (const [x, d, h] of [
    [-10, 23, 5.3],
    [-11.9, 23.5, 2.9],
    [18, 28, 6.9],
    [16.7, 30, 3.5],
    [4, 40, 2.6],
    [2.5, 42, 1.8],
    [-4.2, 38, 3.9],
    [5, 51, 2.8],
    [-14, 60, 3.4],
  ]) {
    if (ground(x, d) > 0.17) trees.push([x, ground(x, d) - 0.12, d, h, true]);
  }
  for (let i = 0; i < 1600; i++) {
    const d = 13 + rand() * 86,
      x = (rand() - 0.5) * d * 1.6,
      b = bank(x, d);
    if (b < 0.65 || b > 6 || noise(x * 0.39, d * 0.26) < 0.55) continue;
    const y = ground(x, d);
    if (y > 0.12) trees.push([x, y - 0.13, d, 0.24 + rand() ** 2 * 0.89, true]);
  }
  makeIndirect(ground, trees, light, time);
  const near = trees
    .filter(([x, y, d, h]) => d < 54 && h > 1.14 && Math.abs(x) < d * 1.2)
    .sort((a, b) => a[2] - b[2])
    .slice(0, 40);
  const nearby = new Set(near);
  const { shade: staticShade, cards } = forest(
    scene,
    [...trees.filter((t) => !nearby.has(t)), ...near],
    float(0),
    light,
  );
  const shade = staticShade.mul(sunMask(light));
  light.cliffGrain = light.maps.rock.diffuse;
  outcrops(scene, ground, light);
  growTrees(scene, near, light, time, wind, cards);

  const contacts = groundContacts();
  for (const [x, , d, h] of near)
    contacts.stamp(x, d, h * 0.092, h * 0.31, 0.9);
  const soilMap = surfaceMap();
  const xy = positionWorld.xz.add(positionWorld.y.mul(0.57));
  const material = texture(soilMap, xy.mul(0.49))
    .mul(0.68)
    .add(texture(soilMap, xy.mul(0.076)).mul(0.32));
  const soilUV = xy.mul(0.36).add(xy.yx.mul(1.74).sin().mul(0.027));
  const stoneUV = positionWorld.xz.add(positionWorld.y.mul(0.77)).mul(0.94);
  const surfaceArgs = [
    cameraPosition,
    material,
    light.pbr,
    light.wet,
    light.rough,
    ...light.maps.soil(soilUV),
    ...light.maps.rock(stoneUV),
    light.scanned,
    light.soilOcclusion,
    light.direction,
    light.strata,
    light.snowpack,
  ];
  const relief = displace(terrain, groundMat, light.displacement, (x, y, z) => {
    if (y <= 0.015) return 0;
    const u = x + 0.57 * y,
      v = z + 0.57 * y;
    const grain = light.height.soil(
      0.36 * u + 0.027 * Math.sin(1.74 * v),
      0.36 * v + 0.027 * Math.sin(1.74 * u),
    );
    const boulder = light.height.rock(
      0.94 * (x + 0.77 * y),
      0.94 * (z + 0.77 * y),
    );
    const damp = 1 - T.MathUtils.smoothstep(y, 0.12, 0.55);
    const gate =
      T.MathUtils.smoothstep(y, 0.015, 0.12) *
      (1 - T.MathUtils.smoothstep(-z, 36, 85));
    return (
      gate *
      ((grain - 0.49) * 0.115 +
        (boulder - 0.53) * 0.145 * damp +
        (noise(x * 1.2, -z * 1.2) - 0.5) * 0.103)
    );
  });
  light.liftAt = gridSampler(terrain.attributes.position, stride, relief.h);
  light.surfaceY = gridSampler(
    terrain.attributes.position,
    stride,
    Float32Array.from(relief.h, (_, i) => terrain.attributes.position.getY(i)),
  );
  forestFloor(scene, near, light, shade);
  // Bank refinement appends midpoints. Only regular grid rows belong to the outer seam.
  const gridPosition = terrain.attributes.position;
  const surfaceNormal = refineBanks(
    terrain,
    groundMat,
    relief.normal,
    light.micro,
    light.height.rock,
  );
  groundMat.colorNode = soil(
    positionWorld,
    surfaceNormal,
    shade,
    light.direct,
    light.texture,
    0,
    light.irradiance,
    light.openness,
    ...surfaceArgs,
  );
  const mask = texture(
    contacts.map,
    positionWorld.xz.mul(vec2(1 / 64, -1 / 64)).add(vec2(0.5, 0)),
  ).r;
  groundMat.colorNode = groundMat.colorNode.mul(
    float(1).sub(
      mask
        .mul(light.footprint)
        .mul(light.direct.mul(0.47).add(0.42))
        .clamp(0, 0.9),
    ),
  );
  for (const mesh of ridges) {
    const raised = displace(
      mesh.geometry,
      mesh.material,
      light.displacement,
      (x, y, z) => {
        const erosion = 1 - Math.abs(2 * noise(x * 0.17, z * 0.15) - 1);
        return (
          T.MathUtils.smoothstep(y, 0, 23) *
          -z *
          0.029 *
          (erosion - 0.59 + 0.55 * (noise(x * 0.39, z * 0.5) - 0.5))
        );
      },
    );
    const pos = mesh.geometry.attributes.position;
    const endpoint = new T.BufferGeometry(),
      adjusted = pos.clone();
    const delta = Float32Array.from(
      mesh.material.userData.eroded,
      (y, i) => y - pos.getY(i),
    );
    delta.forEach((v, i) => adjusted.setY(i, pos.getY(i) + v));
    endpoint.setAttribute("position", adjusted);
    endpoint.setIndex(mesh.geometry.index);
    endpoint.computeVertexNormals();
    mesh.geometry.setAttribute(
      "erosionOffset",
      new T.BufferAttribute(delta, 1),
    );
    mesh.geometry.setAttribute("sedimentNormal", endpoint.attributes.normal);
    mesh.material.positionNode = mesh.material.positionNode.add(
      vec3(0, attribute("erosionOffset", "float").mul(light.erosion), 0),
    );
    mesh.material.colorNode = soil(
      positionWorld,
      mix(
        raised.normal,
        attribute("sedimentNormal", "vec3"),
        light.erosion,
      ).normalize(),
      1,
      light.sun,
      light.texture,
      1,
      vec3(0),
      1,
      ...surfaceArgs,
    );
  }
  const outer = new T.MeshBasicNodeMaterial();
  outer.colorNode = soil(
    positionWorld,
    normalWorldGeometry,
    1,
    light.direct,
    light.texture,
    0,
    light.irradiance,
    light.openness,
    ...surfaceArgs,
  );
  highlands(scene, gridPosition, stride, light, ground, noise, outer);
  uplandForest(scene, light, cards, noise);
  light.terrain = terrain;
  light.forestCards = cards;
  const terrainVisibility = partitionSurface(
    scene.children.find((m) => m.geometry === terrain),
  );
  const groupsVisibility = [];
  light.spatial = (terrain, rocks) => {
    terrainVisibility(terrain);
    groupsVisibility.forEach((set) => set(rocks));
  };
  const updates = [];
  light.updateStones = (amount) => {
    for (const update of updates) update(amount);
  };
  // Soft gravel transitions and angular, partly buried cobbles.
  const stones = [];
  for (let i = 0; i < 26000; i++) {
    const d = 11 + rand() * 54,
      x = (rand() - 0.5) * d * 1.7;
    if (Math.abs(bank(x, d)) > 1.94) continue;
    const r = 0.036 + rand() ** 6 * 0.34;
    if (ground(x, d) > -0.06) contacts.stamp(x, d, r * 1.46, r * 0.81, 0.91);
    stones.push([x, ground(x, d) - 0.03, -d, r]);
  }
  light.stones = stones;
  flora(scene, ground, bank, noise, light, shade, time, wind, near, stones);
  // Reserve the finer mesh for large stones near the camera path.
  const groups = [[], []];
  for (const [x, y, z, r] of stones) {
    groups[Number(r > 0.14 && z > -38)].push([
      x,
      y,
      z,
      r,
      rand(),
      rand(),
      rand(),
      rand(),
      rand(),
    ]);
  }
  for (const [detail, group] of groups.entries()) {
    const poly = new T.IcosahedronGeometry(1, detail ? 5 : 1);
    poly.deleteAttribute("uv");
    poly.deleteAttribute("normal");
    const rock = mergeVertices(poly);
    poly.dispose();
    const pos = rock.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const f =
        0.9 + 0.21 * noise(pos.getX(i) * 3, pos.getY(i) * 2 + pos.getZ(i));
      pos.setXYZ(i, pos.getX(i) * f, pos.getY(i) * f, pos.getZ(i) * f);
    }
    rock.computeVertexNormals();
    updates.push(shapeStone(rock, light.height.rock));
    const mat = new T.MeshBasicNodeMaterial(),
      rocks = new T.InstancedMesh(rock, mat, group.length);
    const tmp = new T.Object3D(),
      tints = [];
    group.forEach(([x, y, z, r, height, rx, ry, rz, tone], i) => {
      tmp.position.set(x, y, z);
      tmp.scale.set(r, r * (0.28 + 0.52 * height), r * 0.74);
      tmp.rotation.set(rx * 0.32, ry * 6, rz * 0.4);
      tmp.updateMatrix();
      rocks.setMatrixAt(i, tmp.matrix);
      tints.push(0.24 + tone * 0.79);
    });
    rock.setAttribute(
      "tone",
      new T.InstancedBufferAttribute(new Float32Array(tints), 1),
    );
    rock.setAttribute(
      "bedLift",
      new T.InstancedBufferAttribute(
        Float32Array.from(group, ([x, , z]) => light.liftAt(x, -z)),
        1,
      ),
    );
    mat.positionNode = positionLocal.add(
      vec3(0, attribute("bedLift", "float").mul(light.displacement), 0),
    );
    const lit = normalWorldGeometry
      .dot(light.direction)
      .max(0)
      .mul(light.direct);
    mat.colorNode = vec3(0.29, 0.24, 0.18)
      .mul(attribute("tone", "float"))
      .mul(lit.add(light.openness.mul(0.32)).add(light.irradiance))
      .mul(positionWorld.y.mul(6).add(0.19).clamp(0.15, 1));
    const rockSurface = wgslFn(
      `
fn rockSurface(p:vec3f,eye:vec3f,n:vec3f,texel:vec4f,wet:f32,rough:f32,l:f32,b:vec3f,tone:f32,color:vec4f,relief:vec4f,arm:vec4f,scan:f32,solar:vec3f)->vec3f{
 let k=wet*(1.-smoothstep(.035,.265,p.y));
 let N=normalize(n+(texel.rgb-.5)*.73);
 let stone=mix(vec3f(.087,.084,.086),vec3f(.42,.357,.275),tone)*(.48+texel.b)*(1.-.54*k);
 let bump=normalize(N+vec3f(relief.x-.5,0.,relief.y-.5)*scan*1.38);
 let granite=color.rgb*(.58+tone)*arm.r*(1.-.61*k);
 return dielectric(mix(stone,granite,scan),bump,normalize(eye-p),rough*mix(.74,arm.g,scan)-k*.46,l,(b+vec3f(.22,.29,.41))*clamp(p.y*5.+.29,.2,1.),solar);
}` + surfaceSource,
    )(
      positionWorld,
      cameraPosition,
      normalWorldGeometry,
      material,
      light.wet,
      light.rough,
      light.direct,
      light.irradiance,
      attribute("tone", "float"),
      ...light.maps.rock(stoneUV),
      light.scanned,
      light.direction,
    );
    mat.colorNode = mix(mat.colorNode, rockSurface, light.pbr);
    scene.add(rocks);
    groupsVisibility.push(partitionInstances(rocks));
  }
  // Group bent blades into irregular tussocks. Width increases with distance
  // so individual blades merge into a filtered meadow at the horizon.
  meadow(scene, ground, noise, light, time, wind, shade);
  const roots = [];
  let lift = 0;
  const coords = [],
    rgb = [],
    bend = [],
    ids = [];
  function vertex(x, y, z, c, f, w) {
    coords.push(x, y, z);
    rgb.push(c[0] * f, c[1] * f, c[2] * f);
    bend.push(w);
    roots.push(lift);
  }
  for (let i = 0; i < 47000; i++) {
    const d = 1.6 + rand() ** 2 * 63,
      x = (rand() - 0.5) * (2.35 * d + 2);
    const y = ground(x, d);
    if (y < 0.07 || y < 4.35 - 0.39 * d || Math.abs(x) > 1.13 * d) continue;
    lift = light.liftAt(x, d);
    contacts.stamp(x, d, 0.127, 0.105, 0.52);
    const clump = noise(x * 1.7, d * 1.7),
      patch = noise(x * 0.4, d * 0.4);
    const reed = y < 0.28;
    const h = (0.055 + 0.2 * clump + 0.15 * rand()) * (reed ? 1.72 : 0.84);
    const dry = rand() * 0.52 + 0.48 * patch;
    const col = [
      0.035 + dry ** 2 * 0.32,
      0.096 + 0.235 * dry,
      0.016 + 0.05 * dry,
    ];
    const w = 0.0016 + d * 0.00031;
    for (let k = 0; k < (d < 9 ? 9 : 5); k++) {
      const u = x + (rand() - 0.5) * 0.33,
        v = -d + rand() * 0.32,
        l = h * (0.44 + rand() * 0.77);
      const a = (rand() - 0.43) * l * 1.4,
        s = rand() * 0.7 + 0.51;
      const j = bend.length;
      vertex(u - w, y - 0.023, v, col, 0.115, 0);
      vertex(u + w, y - 0.023, v, col, 0.115, 0);
      vertex(u + a * 0.26 - w * 0.41, y + l * 0.61, v, col, s * 0.75, l * 0.15);
      vertex(u + a * 0.26 + w * 0.41, y + l * 0.61, v, col, s * 0.86, l * 0.15);
      vertex(u + a, y + l, v + 0.05, col, s * 1.52, l);
      ids.push(j, j + 1, j + 2, j + 2, j + 1, j + 3, j + 2, j + 3, j + 4);
      if (k === 0 && rand() < 0.062) {
        const seed = [0.75, 0.51, 0.21],
          q = bend.length;
        vertex(u + a - w * 1.25, y + l * 0.96, v + 0.05, seed, 0.4, l);
        vertex(u + a + w * 1.25, y + l, v + 0.05, seed, 0.92, l);
        vertex(u + a * 1.15, y + l * 1.15, v + 0.05, seed, 1.3, l);
        ids.push(q, q + 1, q + 2);
      }
    }
  }
  const g = new T.BufferGeometry();
  for (const [name, data, size] of [
    ["position", coords, 3],
    ["pigment", rgb, 3],
    ["sway", bend, 1],
    ["rootLift", roots, 1],
  ])
    g.setAttribute(name, new T.Float32BufferAttribute(data, size));
  g.setIndex(ids);
  const grass = new T.MeshBasicNodeMaterial({ side: T.DoubleSide });
  const wave = positionLocal.x
    .mul(1.6)
    .add(positionLocal.z.mul(2.8))
    .add(time.mul(1.4))
    .sin()
    .mul(0.18)
    .add(0.13);
  grass.positionNode = positionLocal.add(
    vec3(
      wave.mul(wind).mul(attribute("sway", "float")),
      attribute("rootLift", "float").mul(light.displacement),
      0,
    ),
  );
  grass.colorNode = attribute("pigment", "vec3").mul(
    vec3(0.17, 0.27, 0.48)
      .mul(light.openness)
      .add(light.irradiance)
      .add(vec3(1.36, 1.24, 0.92).mul(light.direct).mul(shade)),
  );
  // Small tuft geometry falls below a pixel in the distant reflection.
  const tufts = new T.Mesh(g, grass);
  tufts.layers.set(1);
  scene.add(tufts);
  // Sample the same channel bed for shallow water absorption.
  const pixels = new Uint8Array(512 * 768);
  for (let i = 0; i < pixels.length; i++) {
    pixels[i] = Math.min(
      255,
      Math.max(
        0,
        -ground(((i % 512) + 0.5) / 8 - 32, (Math.floor(i / 512) + 0.5) / 8) *
          200,
      ),
    );
  }
  const bed = new T.DataTexture(pixels, 512, 768, T.RedFormat);
  bed.minFilter = bed.magFilter = T.LinearFilter;
  bed.needsUpdate = true;
  return bed;
}
