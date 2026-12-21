import * as T from "three/webgpu";
import {
  uniform,
  texture,
  cameraProjectionMatrix,
  cameraViewMatrix,
  positionLocal,
  positionView,
  vec4,
  vec2,
} from "three/tsl";

// Project both ends with the current camera. Camera velocity is added separately.
export function motionField(renderer, camera) {
  const scene = new T.Scene(),
    material = new T.MeshBasicNodeMaterial();
  const target = new T.RenderTarget(1, 1, {
    type: T.HalfFloatType,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
  });
  target.texture.name = "Object velocity";
  const map = texture(target.texture),
    settings = uniform(new T.Vector2());
  const prior = uniform(new T.Matrix4()).onObjectUpdate(
    ({ object }) => object.userData.prior,
  );
  const old = cameraProjectionMatrix
    .mul(cameraViewMatrix)
    .mul(prior)
    .mul(vec4(positionLocal, 1));
  const now = cameraProjectionMatrix.mul(vec4(positionView, 1));
  material.side = T.DoubleSide;
  material.fragmentNode = vec4(
    old.xy
      .div(old.w.max(0.001))
      .sub(now.xy.div(now.w.max(0.001)))
      .mul(vec2(0.5, -0.5)),
    positionView.z.negate(),
    1,
  );
  const proxies = new WeakMap(),
    clear = new T.Color();
  function cache(mesh) {
    if (
      !mesh.isMesh ||
      mesh.isSkinnedMesh ||
      mesh.isInstancedMesh ||
      mesh.material?.visible === false
    )
      return;
    let copy = proxies.get(mesh);
    if (!copy) {
      copy = new T.Mesh(mesh.geometry, material);
      copy.matrixAutoUpdate = false;
      copy.userData.prior = new T.Matrix4();
      proxies.set(mesh, copy);
    }
    if (copy.parent) return;
    copy.userData.prior.copy(mesh.matrixWorld);
    copy.userData.source = mesh;
    scene.add(copy);
  }
  const bounds = uniform(new T.Vector4()),
    projected = new T.Box3(),
    clip = new T.Matrix4(),
    viewProjection = new T.Matrix4();
  function update(cine, fps, exporting) {
    settings.value.set(0, 0);
    if (!cine?.expose(fps, cache) || !scene.children.length) return false;
    // A conservative projected rectangle keeps the neighbourhood search
    // local. Fall back to the full viewport for near-plane intersections.
    const { width, height } = renderer.domElement;
    const region = bounds.value.set(1, 1, 0, 0);
    camera.updateMatrixWorld();
    viewProjection.multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    );
    for (const proxy of scene.children) {
      proxy.matrix.copy(proxy.userData.source.matrixWorld);
      const geometry = proxy.geometry;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      clip.multiplyMatrices(camera.matrixWorldInverse, proxy.matrix);
      projected.copy(geometry.boundingBox).applyMatrix4(clip);
      if (projected.max.z >= -camera.near) {
        region.set(0, 0, 1, 1);
        continue;
      }
      clip.multiplyMatrices(viewProjection, proxy.matrix);
      projected.copy(geometry.boundingBox).applyMatrix4(clip);
      region.x = Math.min(region.x, 0.5 + 0.5 * projected.min.x);
      region.y = Math.min(region.y, 0.5 - 0.5 * projected.max.y);
      region.z = Math.max(region.z, 0.5 + 0.5 * projected.max.x);
      region.w = Math.max(region.w, 0.5 - 0.5 * projected.min.y);
    }
    const divisor = exporting ? 1 : 2;
    target.setSize(Math.ceil(width / divisor), Math.ceil(height / divisor));
    const before = renderer.getRenderTarget(),
      alpha = renderer.getClearAlpha();
    renderer.getClearColor(clear);
    try {
      renderer.setClearColor(0, 0);
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, camera);
      settings.value.set(cine.motion().strength, cine.motion().radius);
    } finally {
      renderer.setRenderTarget(before);
      renderer.setClearColor(clear, alpha);
      scene.clear();
    }
    return true;
  }
  return {
    map,
    settings,
    bounds,
    update,
    init: () => renderer.initRenderTarget(target),
  };
}
