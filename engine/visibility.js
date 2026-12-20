import { hierarchy } from "./occlusion.js";
import * as T from "three/webgpu";
import {
  Fn,
  uniform,
  storage,
  instanceIndex,
  uint,
  float,
  vec4,
  smoothstep,
  select,
} from "three/tsl";

// Each patch retains its own packed blade attributes. Indirect commands trim
// their random prefixes without moving vertex data or reading GPU counts back.
export function visibility(patches) {
  const n = patches.length,
    bounds = new Float32Array(n * 4),
    counts = new Uint32Array(n);
  patches.forEach(({ mesh, count }, i) => {
    const s = mesh.geometry.boundingSphere;
    bounds.set([...s.center.toArray(), s.radius], 4 * i);
    counts[i] = count;
  });
  const spheres = storage(
    new T.StorageBufferAttribute(bounds, 4),
    "vec4",
    n,
  ).toReadOnly();
  const sizes = storage(
    new T.StorageBufferAttribute(counts, 1),
    "uint",
    n,
  ).toReadOnly();
  const indirect = new T.IndirectStorageBufferAttribute(n * 5, 1);
  const commands = storage(indirect, "uint", 5 * n);
  const planes = Array.from({ length: 6 }, () => uniform(new T.Vector4()));
  const eye = uniform(new T.Vector3()),
    density = uniform(1),
    lod = uniform(1),
    projection = uniform(1),
    limit = uniform(46);
  const makeKernel = (depth) =>
    Fn(() => {
      const i = instanceIndex,
        s = spheres.element(i),
        d = s.xyz.distance(eye).sub(s.w);
      let visible = d.lessThan(limit);
      for (const plane of planes)
        visible = visible.and(
          plane.dot(vec4(s.xyz, 1)).greaterThanEqual(s.w.negate()),
        );
      if (depth) visible = visible.and(depth.visible(s));
      const fraction = float(1).sub(
        smoothstep(10, 37, d.mul(projection)).mul(lod),
      );
      const count = uint(float(sizes.element(i)).mul(density).mul(fraction));
      const base = i.mul(5);
      commands.element(base).assign(uint(9));
      commands.element(base.add(1)).assign(select(visible, count, uint(0)));
      for (let k = 2; k < 5; k++) commands.element(base.add(k)).assign(uint(0));
    })().compute(n);
  const kernel = makeKernel(null);
  const hierarchies = new WeakMap();
  const frustum = new T.Frustum(),
    matrix = new T.Matrix4();
  let previous;
  return (
    camera,
    amount,
    renderer,
    settings = { gpuCull: false, lod: 0.83, range: 46 },
    history,
  ) => {
    camera.updateMatrixWorld();
    const gpu = settings.gpuCull;
    frustum.setFromProjectionMatrix(
      matrix.multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      ),
      T.WebGPUCoordinateSystem,
    );
    const projected = settings.screenLOD
      ? T.MathUtils.clamp(
          ((Math.tan((camera.fov * Math.PI) / 360) /
            Math.tan((48 * Math.PI) / 360)) *
            1080) /
            renderer.domElement.height,
          0.5,
          1.8,
        )
      : 1;
    projection.value = projected;
    const strength = settings.lod,
      max = settings.range;
    if (gpu) {
      eye.value.copy(camera.position);
      density.value = amount;
      lod.value = strength;
      limit.value = max;
      frustum.planes.forEach(({ normal, constant }, i) =>
        planes[i].value.set(...normal.toArray(), constant),
      );
      if (settings.occlusion && history) {
        if (!hierarchies.has(history)) {
          const depth = hierarchy(history, camera);
          hierarchies.set(history, [depth.kernel, makeKernel(depth)]);
        }
        for (const dispatch of hierarchies.get(history))
          renderer.compute(dispatch);
      } else renderer.compute(kernel);
    }
    let blades = 0,
      tiles = 0;
    for (let i = 0; i < n; i++) {
      const { mesh, count } = patches[i],
        g = mesh.geometry,
        s = g.boundingSphere;
      if (previous !== gpu) {
        g.setIndirect(gpu ? indirect : null, i * 20);
        mesh.frustumCulled = !gpu;
      }
      const d = s.distanceToPoint(camera.position);
      const instances = Math.floor(
        count *
          amount *
          (1 - strength * T.MathUtils.smoothstep(d * projected, 10, 37)),
      );
      const visible = d < max && instances > 0 && frustum.intersectsSphere(s);
      // Three's indirect statistics use the CPU instance count. Mirror the
      // estimate for diagnostics; actual GPU draw count is never read back.
      if (visible) {
        blades += instances;
        tiles++;
      }
      g.instanceCount = gpu ? Math.max(1, visible ? instances : 0) : instances;
      mesh.visible = gpu ? amount > 0 : d < max && instances > 0;
    }
    previous = gpu;
    return { blades, tiles, culled: n - tiles };
  };
}
