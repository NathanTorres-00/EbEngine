import * as T from "three/webgpu";

// Four staggered rows of buildings outside the gallery. Windows and seams
// share a procedural facade atlas so the entire skyline takes two draws.
export function skyline() {
  let seed = 784;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 768;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#484151";
  ctx.fillRect(0, 0, 256, 768);
  for (let i = 0; i < 10; i++)
    for (let j = 0; j < 32; j++) {
      ctx.fillStyle =
        rnd() < 0.14 ? "#fff2cc" : rnd() < 0.42 ? "#363648" : "#756370";
      ctx.fillRect(3 + i * 25, 4 + j * 24, 19, 14);
      ctx.fillStyle = "#99766a";
      ctx.fillRect(3 + i * 25, 2 + j * 24, 19, 1);
    }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const group = new T.Group(),
    geo = new T.BoxGeometry();
  const towers = new T.InstancedMesh(geo, new T.MeshBasicMaterial({ map }), 96);
  const roof = new T.InstancedMesh(
    geo,
    new T.MeshBasicMaterial({ color: 0x493755 }),
    96,
  );
  const block = new T.Object3D();
  for (let i = 0; i < 96; i++) {
    const layer = Math.floor(i / 24),
      x = -16 - layer * 8 - rnd() * 2,
      z = ((i % 24) - 12) * 3.5 + rnd() * 1.4;
    const height = 12 + rnd() * 8 + layer * 1.45 + (rnd() < 0.13 ? 4 : 0);
    const w = 1.8 + rnd() * 1.8;
    block.scale.set(w, height, w * 0.83);
    block.position.set(x, height / 2 - 16, z);
    block.updateMatrix();
    towers.setMatrixAt(i, block.matrix);
    towers.setColorAt(i, new T.Color().setScalar(0.72 + rnd() * 1.4));
    block.scale.set(w * 0.58, 0.3 + rnd(), w * 0.58);
    block.position.y = height - 16 + block.scale.y * 0.5;
    block.updateMatrix();
    roof.setMatrixAt(i, block.matrix);
  }
  group.add(towers, roof);
  return group;
}
