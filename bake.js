import * as T from "three/webgpu";
import { texture3D, uniform, vec3, vec4, getViewPosition, uv } from "three/tsl";

// Trace a single diffuse bounce against a low-detail proxy of the static gallery.
// One thread per probe. No scene readback or per-frame ray traversal.
export async function bakeGallery(device, camera, depth) {
  const start = performance.now();
  const boxes = [
    [-12, -0.3, -14, 12, 0, 12],
    [4.75, 0, -15, 5.25, 10, 10],
    [-9, 0, -13.2, 9, 10, -12.8],
    [-1, 0.01, -1, 1, 0.95, 1],
  ];
  for (const z of [-3.9, -7.3, -10.7]) {
    boxes.push(
      [-4, 0, z, -2.1, 8, z + 0.56],
      [2.5, 0, z, 5, 8, z + 0.56],
      [-2.1, 5, z, 2.5, 8, z + 0.56],
    );
  }
  for (let i = -1; i < 5; i++) {
    const z = 3 - i * 3.4;
    boxes.push(
      [-3.94, 0, z - 0.425, -3.26, 8, z + 0.425],
      [-3.8, 7.27, z - 0.425, 4.8, 7.73, z + 0.425],
    );
  }
  const code = `
  struct Block {lo:vec3f,hi:vec3f}
  @group(0) @binding(0) var<storage,read> blocks:array<Block>;
  @group(0) @binding(1) var<storage,read_write> field:array<vec4f>;
  fn trace(p:vec3f,d:vec3f)->vec4f{
    var hit=vec4f(0,0,0,32);
    let inv=1./d;
    for(var i=0u;i<${boxes.length}u;i++){
      let a=(blocks[i].lo-p)*inv; let b=(blocks[i].hi-p)*inv;
      let l=min(a,b);let h=max(a,b);
      let t=max(l.x,max(l.y,l.z));
      if(t>0.001 && t<hit.w && t<=min(h.x,min(h.y,h.z))){
        hit=vec4f(-sign(d)*step(vec3f(t),l),t);
      }
    }
    return hit;
  }
  @compute @workgroup_size(4,4,4)
  fn main(@builtin(global_invocation_id) id:vec3u){
    let pos=(vec3f(id)+.5)*.5+vec3f(-5,-1,-13);
    let sun=normalize(vec3f(-7,7,6));
    var energy=vec3f(0.);
    for(var i=0u;i<96u;i++){
      let a=f32(i)*2.399963+.017;
      let y=(f32(i)+.5)/48.-1.;
      let r=sqrt(1.-y*y);
      let d=vec3f(r*cos(a),y,r*sin(a));
      let hit=trace(pos,d);
      let cosine=dot(hit.xyz,sun);
      if(cosine>0.){
        let p=pos+d*hit.w+hit.xyz*.01;
        if(trace(p,sun).w>31.){
          let pigment=select(vec3f(.66,.48,.32),vec3f(.49,.37,.24),p.y<.05);
          energy+=pigment*cosine;
        }
      }
    }
    field[id.x+20u*(id.y+20u*id.z)]=vec4f(energy/96.,1.);
  }`;
  const module = device.createShaderModule({ code });
  const pipeline = await device.createComputePipelineAsync({
    layout: "auto",
    compute: { module, entryPoint: "main" },
  });
  const coords = new Float32Array(
    boxes.flatMap(([a, b, c, d, e, f]) => [a, b, c, 0, d, e, f, 0]),
  );
  const bytes = 20 * 20 * 40 * 16;
  const geo = device.createBuffer({
    size: coords.byteLength,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
  });
  const field = device.createBuffer({
    size: bytes,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
  });
  const read = device.createBuffer({
    size: bytes,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
  });
  try {
    device.queue.writeBuffer(geo, 0, coords);
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(
      0,
      device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [geo, field].map((buffer, binding) => ({
          binding,
          resource: { buffer },
        })),
      }),
    );
    pass.dispatchWorkgroups(5, 5, 10);
    pass.end();
    encoder.copyBufferToBuffer(field, 0, read, 0, bytes);
    device.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const data = Uint16Array.from(
      new Float32Array(read.getMappedRange()),
      T.DataUtils.toHalfFloat,
    );
    if (!data.some((v, i) => i % 4 !== 3 && v > 0))
      throw Error("Empty gallery light bake");
    const volume = new T.Data3DTexture(data, 20, 20, 40);
    volume.type = T.HalfFloatType;
    volume.minFilter = volume.magFilter = T.LinearFilter;
    volume.needsUpdate = true;
    const view = getViewPosition(
      uv(),
      depth.r,
      uniform(camera.projectionMatrixInverse),
    );
    const world = uniform(camera.matrixWorld).mul(vec4(view, 1)).xyz;
    const coord = world.add(vec3(5, 1, 13)).div(vec3(10, 10, 20));
    return {
      node: texture3D(volume, coord).rgb.mul(
        depth.r.lessThan(0.99999).select(1, 0),
      ),
      ms: performance.now() - start,
    };
  } finally {
    geo.destroy();
    field.destroy();
    read.destroy();
  }
}
