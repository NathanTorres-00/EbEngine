import * as T from "three/webgpu";
import {
  attribute,
  positionLocal,
  vec3,
  mix,
  normalWorldGeometry,
} from "three/tsl";

// The scans repeat and their UV origin is at the lower left.
export function heightSampler(data, n) {
  const at = (x, y) =>
    data[4 * ((((y % n) + n) % n) * n + (((x % n) + n) % n))] / 255;
  return (u, v) => {
    const x = u * n - 0.5,
      y = (1 - v) * n - 0.5,
      i = Math.floor(x),
      j = Math.floor(y),
      a = x - i,
      b = y - j;
    return (
      (1 - b) * ((1 - a) * at(i, j) + a * at(i + 1, j)) +
      b * ((1 - a) * at(i, j + 1) + a * at(i + 1, j + 1))
    );
  };
}
export async function loadRelief() {
  const scans = await Promise.all(
    ["grass_path_2", "rock_01"].map(async (name) => {
      const image = new Image();
      image.src = "/scans/" + name + "_disp_1k.jpg";
      await image.decode();
      // Prefilter to the vertex spacing before sampling on the CPU.
      const canvas = document.createElement("canvas");
      const n = (canvas.width = canvas.height = 128);
      const ctx = canvas.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(image, 0, 0, n, n);
      return heightSampler(ctx.getImageData(0, 0, n, n).data, n);
    }),
  );
  return { soil: scans[0], rock: scans[1] };
}

// Follow the same diagonal as the valley mesh, even where rows widen.
export function gridSampler(pos, stride, values) {
  const last = pos.count / stride - 1;
  return (x, d) => {
    let lo = 0,
      hi = last;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (-pos.getZ(m * stride) < d) lo = m;
      else hi = m;
    }
    const i = lo * stride,
      j = hi * stride;
    const v = (d + pos.getZ(i)) / (pos.getZ(i) - pos.getZ(j));
    const span = -pos.getX(i) * (1 - v) - pos.getX(j) * v;
    if (v < 0 || v > 1 || Math.abs(x) >= span) return 0;
    const k = Math.floor((x / span + 1) * 0.5 * (stride - 1));
    const a = i + k,
      c = j + k;
    const delta = x - (1 - v) * pos.getX(a) - v * pos.getX(c);
    const bottom = pos.getX(c + 1) - pos.getX(c);
    if (delta <= v * bottom)
      return (
        (1 - v) * values[a] +
        v * values[c] +
        (delta / bottom) * (values[c + 1] - values[c])
      );
    return (
      (1 - v) * values[a] +
      v * values[c + 1] +
      ((delta - v * bottom) / (pos.getX(a + 1) - pos.getX(a))) *
        (values[a + 1] - values[a])
    );
  };
}

export function displace(g, mat, amount, offset) {
  const pos = g.attributes.position;
  const h = new Float32Array(pos.count);
  const target = pos.clone();
  for (let i = 0; i < h.length; i++) {
    h[i] = offset(pos.getX(i), pos.getY(i), pos.getZ(i));
    target.setY(i, pos.getY(i) + h[i]);
  }
  const endpoint = new T.BufferGeometry();
  endpoint.setAttribute("position", target);
  endpoint.setIndex(g.index);
  endpoint.computeVertexNormals();
  g.setAttribute("lift", new T.BufferAttribute(h, 1));
  g.setAttribute("raisedNormal", endpoint.attributes.normal);
  g.computeBoundingSphere();
  endpoint.computeBoundingSphere();
  g.boundingSphere.union(endpoint.boundingSphere);
  mat.positionNode = positionLocal.add(
    vec3(0, attribute("lift", "float").mul(amount), 0),
  );
  return {
    h,
    normal: mix(
      normalWorldGeometry,
      attribute("raisedNormal", "vec3"),
      amount,
    ).normalize(),
  };
}

// Update only the small shared cobble meshes on a slider change. All instances
// reuse their topology. The shared indexed vertices also smooth normals at face boundaries.
export function shapeStone(g, sample) {
  const pos = g.attributes.position,
    base = pos.array.slice();
  const factor = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    factor.push(
      0.29 * (sample(x * 0.48 + y * 0.19, z * 0.48 + y * 0.38) - 0.5) +
        0.075 * Math.sin(7 * x + 4 * z) * Math.cos(6 * y - 2 * x),
    );
  }
  let last;
  return (amount) => {
    if (last === amount) return;
    last = amount;
    for (let i = 0; i < pos.count; i++) {
      const k = 1 + amount * factor[i];
      pos.setXYZ(i, k * base[3 * i], k * base[3 * i + 1], k * base[3 * i + 2]);
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
    g.computeBoundingSphere();
  };
}

// Split only exposed near-field triangles. Original grid vertices and boundary
// edges stay fixed, so the coarse root sampler and neighbouring faces still fit.
export function refineBanks(g, mat, normal, amount, sample) {
  const pos = g.attributes.position,
    index = g.index.array;
  const selected = new Set(),
    edges = new Map();
  const key = (a, b) => Math.min(a, b) * pos.count + Math.max(a, b);
  function edge(a, b) {
    const k = key(a, b);
    if (edges.has(k)) edges.get(k).inner = true;
    else edges.set(k, { a, b, index: pos.count + edges.size, inner: false });
  }
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i],
      b = index[i + 1],
      c = index[i + 2];
    const x = pos.getX(a),
      d = -pos.getZ(a),
      y = pos.getY(a);
    if (d < 11 || d > 37 || Math.abs(x) > 15 || y < 0.013 || y > 1.09) continue;
    selected.add(i);
    edge(a, b);
    edge(b, c);
    edge(c, a);
  }
  const count = pos.count + edges.size;
  const heights = new Float32Array(count);
  const indices = [];
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i],
      b = index[i + 1],
      c = index[i + 2];
    if (!selected.has(i)) {
      indices.push(a, b, c);
      continue;
    }
    const ab = edges.get(key(a, b)).index,
      bc = edges.get(key(b, c)).index,
      ca = edges.get(key(c, a)).index;
    indices.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }
  for (const name of ["position", "normal", "raisedNormal", "lift"]) {
    const attr = g.getAttribute(name),
      n = attr.itemSize,
      expanded = new Float32Array(count * n);
    expanded.set(attr.array);
    for (const { a, b, index: i } of edges.values()) {
      for (let j = 0; j < n; j++)
        expanded[i * n + j] =
          (attr.array[a * n + j] + attr.array[b * n + j]) * 0.5;
    }
    g.setAttribute(name, new T.BufferAttribute(expanded, n));
  }
  g.deleteAttribute("natural");
  g.deleteAttribute("paint");
  g.setIndex(indices);
  const p = g.attributes.position.clone();
  for (const { index: i, inner } of edges.values()) {
    if (!inner) continue;
    const x = p.getX(i),
      d = -p.getZ(i),
      y = p.getY(i);
    const h =
      (sample(2.76 * x, 2.76 * d) - 0.47) *
      0.054 *
      T.MathUtils.smoothstep(y, 0, 0.06);
    heights[i] = h;
    p.setY(i, y + h);
  }
  const endpoint = new T.BufferGeometry();
  endpoint.setAttribute("position", p);
  endpoint.setIndex(g.index);
  endpoint.computeVertexNormals();
  const delta = endpoint.attributes.normal.array;
  for (let i = 0; i < delta.length; i++)
    delta[i] -= g.attributes.normal.array[i];
  g.setAttribute("fineLift", new T.BufferAttribute(heights, 1));
  g.setAttribute("fineSlope", new T.BufferAttribute(delta, 3));
  mat.positionNode = mat.positionNode.add(
    vec3(0, attribute("fineLift", "float").mul(amount), 0),
  );
  return normal.add(attribute("fineSlope", "vec3").mul(amount)).normalize();
}
