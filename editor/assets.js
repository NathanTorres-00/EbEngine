import { decodeVolume } from "../nature/sky.js";
import * as T from "three/webgpu";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { KTX2Loader } from "three/addons/loaders/KTX2Loader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { MeshoptSimplifier } from "three/addons/libs/meshopt_simplifier.module.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { channel } from "./model.js";
const dataURL = (file) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
const ext = (name) => name.split(".").pop().toLowerCase();
const images = ["jpg", "jpeg", "png", "webp", "ktx2"];
export async function ingest(files, options) {
  const out = [];
  for (let file of files) {
    let type = ext(file.name);
    const auth =
      window.nativeEB && ["blend", "vdb"].includes(type)
        ? { "x-eb-conversion": await window.nativeEB.conversion() }
        : {};
    if (type === "vdb") {
      const res = await fetch("/__eb/vdb", {
        method: "POST",
        headers: { ...auth, "Content-Type": "application/x-openvdb" },
        body: file,
      });
      if (!res.ok)
        throw Error(
          res.status === 422
            ? await res.text()
            : "Use the local dev server for OpenVDB conversion.",
        );
      file = new File([await res.blob()], file.name + ".ebv");
      type = "ebv";
    }
    if (type === "blend") {
      const r = await fetch("/__eb/blend", {
        method: "POST",
        headers: { ...auth, "Content-Type": "application/x-blender" },
        body: file,
      });
      if (!r.ok || !r.headers.get("Content-Type")?.includes("gltf"))
        throw Error(
          r.status === 422
            ? await r.text()
            : "Use the local dev server for Blender conversion.",
        );
      file = new File([await r.blob()], file.name + ".glb");
      type = "glb";
    }
    const kind = images.includes(type)
      ? "texture"
      : ["hdr", "exr"].includes(type)
        ? "environment"
        : ["vdb", "ebv"].includes(type)
          ? "volume"
          : ["glb", "gltf", "obj", "fbx"].includes(type)
            ? "model"
            : null;
    if (!kind) continue;
    const refs = {};
    if (["gltf", "obj", "fbx"].includes(type))
      for (const f of files)
        if (
          f !== file &&
          (images.includes(ext(f.name)) || ["bin", "mtl"].includes(ext(f.name)))
        )
          refs[f.name] = await dataURL(f);
    out.push({
      id: crypto.randomUUID(),
      name: file.name,
      kind,
      data: await dataURL(file),
      refs,
      options: { ...options },
    });
  }
  if (!out.length)
    throw Error("Choose a supported model, texture, HDRI or volume.");
  return out;
}
export function library(renderer) {
  const cache = new Map(),
    draco = new DRACOLoader().setDecoderPath("/decoders/draco/gltf/"),
    ktx = new KTX2Loader()
      .setTranscoderPath("/decoders/basis/")
      .detectSupport(renderer);
  async function prepare(asset) {
    const { data, name, refs, kind, options = {} } = asset;
    if (cache.has(asset.id)) return cache.get(asset.id);
    if (
      !data.startsWith("data:") ||
      Object.values(refs || {}).some((d) => !d.startsWith("data:"))
    )
      throw Error("Assets must be embedded");
    const type = ext(name);
    const manager = new T.LoadingManager();
    manager.setURLModifier((url) => {
      if (/^(blob:|data:)/.test(url) || url.startsWith("/decoders/"))
        return url;
      const mapped = refs?.[decodeURIComponent(url.split("/").at(-1))];
      if (typeof mapped !== "string")
        throw Error("Include dependency " + url + " with your model");
      return mapped;
    });
    let value,
      thumb,
      triangles = 0,
      animations = [];
    if (kind === "model") {
      const bytes = await (await fetch(data)).arrayBuffer();
      if (type === "obj") {
        const { OBJLoader } = await import("three/addons/loaders/OBJLoader.js");
        const loader = new OBJLoader(manager);
        const mtl = Object.keys(refs).find((k) => ext(k) === "mtl");
        if (mtl) {
          const { MTLLoader } =
            await import("three/addons/loaders/MTLLoader.js");
          loader.setMaterials(
            new MTLLoader(manager).parse(
              await (await fetch(refs[mtl])).text(),
              "",
            ),
          );
        }
        value = loader.parse(new TextDecoder().decode(bytes));
      } else if (type === "fbx") {
        const { FBXLoader } = await import("three/addons/loaders/FBXLoader.js");
        value = new FBXLoader(manager).parse(bytes, "");
        animations = value.animations;
      } else {
        const result = await new GLTFLoader(manager)
          .setMeshoptDecoder(MeshoptDecoder)
          .setDRACOLoader(draco)
          .setKTX2Loader(ktx)
          .parseAsync(bytes, "");
        value = result.scene;
        animations = result.animations;
      }
      const bbox = new T.Box3().setFromObject(value);
      if (bbox.isEmpty()) throw Error("Model has no visible geometry");
      const size = bbox.getSize(new T.Vector3()),
        center = bbox.getCenter(new T.Vector3());
      const root = new T.Group();
      root.add(value);
      if (options.fit) {
        const scale = 2 / Math.max(0.001, size.x, size.y, size.z);
        value.position.sub(new T.Vector3(center.x, bbox.min.y, center.z));
        root.scale.setScalar(scale);
      }
      const parts = [];
      value.traverse((m) => {
        if (m.isMesh) {
          parts.push(m);
          triangles +=
            (m.geometry.index?.count ?? m.geometry.attributes.position.count) /
            3;
        }
      });
      if (options.lod || options.reduce) await MeshoptSimplifier.ready;
      for (const mesh of parts) {
        const g = mesh.geometry,
          p = g.attributes.position;
        if (
          !g.index ||
          mesh.isSkinnedMesh ||
          p.isInterleavedBufferAttribute ||
          g.index.count < 1200 ||
          g.groups.length > 1 ||
          g.morphAttributes.position ||
          !MeshoptSimplifier.supported
        )
          continue;
        const reduced = (ratio) => {
          const [idx] = MeshoptSimplifier.simplify(
            new Uint32Array(g.index.array),
            p.array,
            3,
            Math.floor((g.index.count * ratio) / 3) * 3,
            0.06,
            ["LockBorder"],
          );
          const copy = g.clone();
          copy.clearGroups();
          copy.setIndex(new T.BufferAttribute(idx, 1));
          return copy;
        };
        if (options.reduce) mesh.geometry = reduced(0.65);
        if (options.lod && !animations.length && !mesh.children.length) {
          const proxy = new T.LOD(),
            parent = mesh.parent,
            low = mesh.clone();
          low.geometry = reduced(0.22);
          parent.add(proxy);
          proxy.addLevel(mesh, 0);
          proxy.addLevel(low, options.distance || 24, 0.12);
        }
      }
      value = root;
      thumb = thumbnail(root);
    } else if (kind === "environment") {
      const Loader =
        type === "hdr"
          ? (await import("three/addons/loaders/HDRLoader.js")).HDRLoader
          : (await import("three/addons/loaders/EXRLoader.js")).EXRLoader;
      value = await new Loader().loadAsync(data);
      value.mapping = T.EquirectangularReflectionMapping;
    } else if (kind === "texture") {
      value =
        type === "ktx2"
          ? await ktx.loadAsync(data)
          : await new T.TextureLoader().loadAsync(data);
      if (type !== "ktx2") {
        thumb = data;
        const img = value.image,
          max = Math.max(img.width, img.height);
        if (options.cap && max > options.cap) {
          const c = document.createElement("canvas");
          c.width = Math.max(1, Math.round((img.width * options.cap) / max));
          c.height = Math.max(1, Math.round((img.height * options.cap) / max));
          c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
          value.image = c;
          value.needsUpdate = true;
        }
      }
      if (["map", "emissiveMap"].includes(channel(name)))
        value.colorSpace = T.SRGBColorSpace;
    } else if (kind === "volume") {
      const bytes = await (await fetch(data)).arrayBuffer();
      decodeVolume(bytes).field.dispose();
      value = new File([bytes], name);
    } else throw Error("Unknown asset kind");
    const entry = { value, thumb, triangles, animations };
    cache.set(asset.id, entry);
    return entry;
  }
  return {
    prepare,
    retain(assets) {
      const keep = new Set(assets.map((a) => a.id));
      const unused = new Set();
      for (const [id, { value }] of cache) {
        if (keep.has(id)) continue;
        cache.delete(id);
        if (value.isTexture) unused.add(value);
        value.traverse?.((node) => {
          if (node.geometry) unused.add(node.geometry);
          for (const material of [node.material].flat().filter(Boolean)) {
            unused.add(material);
            for (const t of Object.values(material))
              if (t?.isTexture) unused.add(t);
          }
        });
      }
      for (const resource of unused) resource.dispose();
    },
    get: (id) => cache.get(id),
    instantiate: (id) => {
      const a = cache.get(id);
      if (!a) throw Error("Missing model");
      const copy = clone(a.value);
      copy.traverse((m) => {
        if (m.isMesh) {
          const convert = (mat) =>
            mat.isMeshStandardMaterial
              ? mat.clone()
              : new T.MeshStandardMaterial({
                  map: mat.map ?? null,
                  color: mat.color || 0xffffff,
                  side: mat.side,
                });
          m.material = Array.isArray(m.material)
            ? m.material.map(convert)
            : convert(m.material);
        }
      });
      return copy;
    },
  };
}
function thumbnail(root) {
  root.updateMatrixWorld(true);
  const c = document.createElement("canvas");
  c.width = 144;
  c.height = 100;
  const ctx = c.getContext("2d"),
    box = new T.Box3().setFromObject(root),
    center = box.getCenter(new T.Vector3()),
    scale = 86 / Math.max(...box.getSize(new T.Vector3()).toArray(), 0.01);
  const rot = new T.Euler(0.23, -0.6, 0),
    faces = [];
  root.traverse((m) => {
    if (!m.isMesh) return;
    const {
        index,
        attributes: { position: p },
      } = m.geometry,
      n = index?.count ?? p.count;
    const point = (i) =>
      new T.Vector3()
        .fromBufferAttribute(p, index ? index.getX(i) : i)
        .applyMatrix4(m.matrixWorld)
        .sub(center)
        .applyEuler(rot)
        .multiplyScalar(scale);
    for (
      let i = 0;
      i + 2 < n && faces.length < 20000;
      i += 3 * Math.max(1, Math.ceil(n / 36000))
    ) {
      const a = point(i),
        b = point(i + 1),
        d = point(i + 2),
        v = b.clone().sub(a).cross(d.clone().sub(a)).normalize();
      faces.push([a, b, d, Math.abs(v.dot(new T.Vector3(0.4, 0.7, 0.55)))]);
    }
  });
  faces.sort((a, b) => a[0].z - b[0].z);
  for (const [a, b, d, v] of faces) {
    ctx.fillStyle = "hsl(158 12% " + (32 + 58 * v) + "%)";
    ctx.beginPath();
    ctx.moveTo(72 + a.x, 50 - a.y);
    ctx.lineTo(72 + b.x, 50 - b.y);
    ctx.lineTo(72 + d.x, 50 - d.y);
    ctx.fill();
  }
  return c.toDataURL();
}
