import * as T from "three/webgpu";
// Partition by triangle centroid. Vertex attributes remain shared so adjacent
// patches use bit-identical edges, including the displaced bank midpoints.
export function partitionSurface(mesh, cell = 12) {
  const g = mesh.geometry,
    pos = g.getAttribute("position"),
    ids = g.index.array;
  const batches = new Map(),
    p = new T.Vector3();
  for (let i = 0; i < ids.length; i += 3) {
    const a = ids[i],
      b = ids[i + 1],
      c = ids[i + 2];
    const z = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
    const scale = z < -90 ? 128 : z < -42 ? 40 : cell;
    const key =
      scale +
      ":" +
      Math.floor(pos.getX(a) / scale) +
      ":" +
      Math.floor(z / scale);
    if (!batches.has(key)) batches.set(key, { index: [], box: new T.Box3() });
    const batch = batches.get(key);
    batch.index.push(a, b, c);
    for (let j = 0; j < 3; j++)
      batch.box.expandByPoint(p.fromBufferAttribute(pos, ids[i + j]));
  }
  const parts = new T.Group();
  for (const { index, box } of batches.values()) {
    const part = new T.BufferGeometry();
    for (const [key, attr] of Object.entries(g.attributes))
      part.setAttribute(key, attr);
    part.setIndex(index);
    part.boundingBox = box.expandByScalar(0.5);
    part.boundingSphere = box.getBoundingSphere(new T.Sphere());
    parts.add(new T.Mesh(part, mesh.material));
  }
  mesh.parent.add(parts);
  return (enabled) => {
    mesh.visible = !enabled;
    parts.visible = enabled;
  };
}

// Compact spatially adjacent instances once. Indexed geometry and materials
// are shared, but each batch has its own aligned per-instance attributes.
export function partitionInstances(mesh, cell = 12) {
  const batches = new Map(),
    matrix = new T.Matrix4(),
    position = new T.Vector3();
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix);
    position.setFromMatrixPosition(matrix);
    const key =
      Math.floor(position.x / cell) + ":" + Math.floor(position.z / cell);
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key).push(i);
  }
  const parts = new T.Group();
  for (const ids of batches.values()) {
    const g = new T.BufferGeometry();
    g.setIndex(mesh.geometry.index);
    for (const [key, attr] of Object.entries(mesh.geometry.attributes)) {
      if (!attr.isInstancedBufferAttribute) {
        g.setAttribute(key, attr);
        continue;
      }
      const array = new attr.array.constructor(ids.length * attr.itemSize);
      ids.forEach((id, j) =>
        array.set(
          attr.array.subarray(id * attr.itemSize, (id + 1) * attr.itemSize),
          j * attr.itemSize,
        ),
      );
      g.setAttribute(key, new T.InstancedBufferAttribute(array, attr.itemSize));
    }
    const part = new T.InstancedMesh(g, mesh.material, ids.length);
    ids.forEach((id, j) => {
      mesh.getMatrixAt(id, matrix);
      part.setMatrixAt(j, matrix);
    });
    part.computeBoundingSphere();
    part.boundingSphere.radius += 0.55;
    parts.add(part);
  }
  mesh.parent.add(parts);
  return (enabled) => {
    mesh.visible = !enabled;
    parts.visible = enabled;
  };
}
