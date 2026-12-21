import { RectAreaLightTexturesLib } from "three/addons/lights/RectAreaLightTexturesLib.js";
import * as T from "three/webgpu";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import { deform } from "./model.js";
export const lights = ["Point", "Spot", "Area"];
const brush = (o) => o.kind === "Sculpt" || o.kind === "Scatter";
function surface(color) {
  return new T.MeshPhysicalMaterial({ color, roughness: 0.65 });
}
function primitives(kind) {
  const group = new T.Group();
  const part = (geo, tint, y = 0, x = 0, z = 0) => {
    const mesh = new T.Mesh(geo, surface(tint));
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };
  if (kind === "Tree") {
    part(new T.CylinderGeometry(0.06, 0.13, 2, 8), 0x62472e, 1);
    for (let i = 0; i < 4; i++)
      part(
        new T.ConeGeometry(0.96 - i * 0.17, 1.75 - i * 0.2, 11),
        [0x23462b, 0x315936, 0x38673e, 0x477e43][i],
        1.42 + i * 0.53,
      );
  } else if (kind === "Flowers" || kind === "Grass") {
    for (let i = 0; i < 7; i++) {
      const x = Math.sin(i * 2.4) * i * 0.026,
        z = Math.cos(i * 2.4) * i * 0.026,
        h = 0.2 + 0.12 * Math.sin(i * 11) ** 2;
      const stem = part(new T.ConeGeometry(0.024, h, 4), 0x639438, h / 2, x, z);
      stem.rotation.z = x * 3;
      if (kind === "Flowers")
        part(
          new T.IcosahedronGeometry(0.04, 0),
          i % 3 ? 0xffedbb : 0xc5a2fa,
          h,
          x - h * 0.5 * Math.sin(x * 3),
          z,
        );
    }
  } else if (kind === "Plane")
    part(new T.BoxGeometry(4, 0.05, 4), 0xffffff, -0.025);
  else if (kind === "Box") part(new T.BoxGeometry(1, 1, 1), 0xffffff, 0.5);
  else if (kind === "Sphere")
    part(new T.SphereGeometry(0.6, 48, 28), 0xffffff, 0.6);
  else if (kind === "Cylinder")
    part(new T.CylinderGeometry(0.55, 0.55, 1.3, 36), 0xffffff, 0.65);
  return group;
}
function scatter(o) {
  const group = new T.Group(),
    base = primitives(o.species);
  const dummy = new T.Object3D();
  let seed = o.id;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const offsets = o.points.flatMap(([x, y, z]) =>
    Array.from({ length: o.density }, () => {
      const a = rnd() * 6.28,
        r = o.radius * Math.sqrt(rnd());
      return [
        x + Math.cos(a) * r,
        z + Math.sin(a) * r,
        0.7 + 0.6 * rnd(),
        rnd() * 6.28,
      ];
    }),
  );
  for (const part of base.children) {
    part.updateMatrix();
    const mesh = new T.InstancedMesh(
      part.geometry,
      part.material,
      offsets.length,
    );
    group.add(mesh);
    mesh.userData.plant = true;
    mesh.userData.place = (floor) => {
      offsets.forEach(([x, z, size, angle], i) => {
        dummy.position.set(x, floor(x, z), z);
        dummy.rotation.y = angle;
        dummy.scale.setScalar(size);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix.multiply(part.matrix));
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    };
  }
  return group;
}
function temperature(k) {
  const t = k / 100;
  return new T.Color().setRGB(
    ...[
      t <= 66 ? 255 : 329.7 * (t - 60) ** -0.133,
      t <= 66 ? 99.47 * Math.log(t) - 161 : 288 * (t - 60) ** -0.0755,
      t >= 66 ? 255 : t <= 19 ? 0 : 138.5 * Math.log(t - 10) - 305,
    ].map((v) => Math.min(255, Math.max(0, v)) / 255),
  );
}
export function world(ctx, lib, edit) {
  const { camera, scene, light, renderer, view, navigation } = ctx;
  const canvas = renderer.domElement;
  const nature = new T.Group();
  nature.add(...scene.children.slice());
  scene.add(nature);
  const root = new T.Group(),
    grid = new T.GridHelper(100, 100, 0x677976, 0x383e44);
  grid.position.y = -0.003;
  const hemi = new T.HemisphereLight(0xe0efff, 0x907660, 1);
  const key = new T.DirectionalLight(0xffefd6, 2);
  const gizmo = new TransformControls(camera, canvas),
    helper = gizmo.getHelper();
  helper.traverse((m) => m.layers.set(1));
  gizmo.getRaycaster().layers.enable(1);
  gizmo.setSize(0.68);
  scene.add(root, hemi, key, helper, grid);
  const nodes = new Map(),
    target = new T.Vector3(),
    ndc = new T.Vector2(),
    ray = new T.Raycaster();
  ray.layers.enable(1);
  const original = light.floorAt,
    terrain = light.terrain,
    pos = terrain.attributes.position,
    base = pos.array.slice();
  let lastSculpt = "",
    previous = [],
    gizmoStart,
    activeBrush,
    down,
    dragged = false,
    empty = false;
  const floor = (x, z) => (empty ? 0 : light.floorAt(x, z));
  function updateTerrain(data) {
    const layers = data.items.filter((o) => o.kind === "Sculpt");
    const signature = JSON.stringify([data.empty, layers]);
    if (lastSculpt === signature) return;
    if (layers.length || lastSculpt.includes("Sculpt")) {
      for (let i = 0; i < pos.count; i++)
        pos.setY(
          i,
          deform(base[3 * i], base[3 * i + 2], base[3 * i + 1], layers),
        );
      pos.needsUpdate = true;
      terrain.computeVertexNormals();
      terrain.computeBoundingSphere();
    }
    lastSculpt = signature;
    light.floorAt = data.empty
      ? () => 0
      : layers.length
        ? (x, z) => deform(x, z, original(x, z), layers)
        : original;
  }
  function build(o) {
    const node = new T.Group();
    if (o.kind === "Model") {
      const model = lib.instantiate(o.asset);
      node.add(model);
      const clips = lib.get(o.asset).animations;
      if (clips.length) {
        const mixer = new T.AnimationMixer(model);
        mixer.clipAction(clips[0]).play();
        node.userData.mixer = mixer;
      }
    } else if (lights.includes(o.kind)) {
      if (o.kind === "Area")
        T.RectAreaLightNode.setLTC(RectAreaLightTexturesLib.init());
      const source =
        o.kind === "Point"
          ? new T.PointLight()
          : o.kind === "Spot"
            ? new T.SpotLight()
            : new T.RectAreaLight(0xffffff, 1, 2, 2);
      node.add(source);
      if (source.target) {
        source.target.position.set(0, -1, 0);
        node.add(source.target);
      }
      const handle = new T.Mesh(
        new T.OctahedronGeometry(0.14),
        new T.MeshBasicMaterial({ color: 0xffca70, wireframe: true }),
      );
      handle.layers.set(1);
      node.add(handle);
      node.userData.source = source;
      node.userData.handle = handle;
    } else if (o.kind === "Scatter") node.add(scatter(o));
    else if (o.kind !== "Group" && o.kind !== "Sculpt")
      node.add(primitives(o.kind));
    node.userData.id = o.id;
    const mats = new Map();
    node.traverse((child) => {
      if (child.isMesh && !node.userData.source) {
        for (const m of [].concat(child.material))
          mats.set(m, {
            color: m.color.clone(),
            metal: m.metalness,
            rough: m.roughness,
            maps: Object.fromEntries(
              [
                "map",
                "normalMap",
                "metalnessMap",
                "roughnessMap",
                "aoMap",
                "displacementMap",
                "emissiveMap",
              ].map((k) => [k, m[k]]),
            ),
          });
      }
    });
    node.userData.mats = mats;
    return node;
  }
  function update(node, o) {
    node.position.fromArray(o.position);
    node.rotation.set(...o.rotation);
    node.scale.fromArray(o.scale);
    node.visible = o.visible;
    const source = node.userData.source;
    if (source) {
      source.intensity = o.power;
      source.color.set(o.color).multiply(temperature(o.temperature));
      if (o.kind === "Spot") source.angle = (o.angle * Math.PI) / 180;
    }
    for (const [m, base] of node.userData.mats) {
      if (o.kind === "Model" && !o.override) {
        m.color.copy(base.color);
        m.metalness = base.metal;
        m.roughness = base.rough;
      } else {
        m.color.copy(base.color).multiply(new T.Color(o.color));
        m.metalness = o.metal;
        m.roughness = o.rough;
      }
      if (m.isMeshPhysicalMaterial) {
        m.clearcoat = o.coat;
        m.transmission = o.transmit;
      }
      m.normalScale?.setScalar(o.normal);
      m.displacementScale = o.relief;
      m.aoMapIntensity = o.ao;
      for (const [slot, initial] of Object.entries(base.maps)) {
        const map = lib.get(o.maps[slot])?.value || initial;
        if (map !== m[slot]) {
          m[slot] = map;
          m.needsUpdate = true;
        }
      }
      if (o.maps.emissiveMap) m.emissive?.set(0xffffff);
    }
  }
  function discard(node) {
    node.removeFromParent();
    for (const m of node.userData.mats.keys()) m.dispose();
    node.userData.handle?.material.dispose();
    if (!node.userData.imported)
      for (const part of node.children)
        if (!part.userData.id)
          part.traverse((child) => {
            child.geometry?.dispose();
            if (child.isInstancedMesh) child.dispose();
          });
  }
  function sync(data) {
    empty = data.empty;
    nature.visible = !empty;
    grid.visible = empty;
    scene.environment = lib.get(data.env)?.value || null;
    scene.environmentIntensity = data.intensity;
    scene.environmentRotation.y = scene.backgroundRotation.y =
      (data.angle * Math.PI) / 180;
    scene.background = empty
      ? data.sky && scene.environment
        ? scene.environment
        : new T.Color(data.background)
      : null;
    hemi.intensity = data.fill;
    key.intensity = data.key;
    updateTerrain(data);
    for (const [id, node] of nodes) {
      const o = data.items.find((i) => i.id === id);
      if (!o || node.userData.signature !== signature(o)) {
        discard(node);
        nodes.delete(id);
      }
    }
    for (const o of data.items) {
      if (!nodes.has(o.id)) {
        const node = build(o);
        node.userData.signature = signature(o);
        node.userData.imported = o.kind === "Model";
        nodes.set(o.id, node);
      }
      const node = nodes.get(o.id);
      update(node, o);
      node.traverse((c) => c.userData.place?.(floor));
    }
    for (const o of data.items) {
      const n = nodes.get(o.id),
        parent = nodes.get(o.parent) || root;
      if (n.parent !== parent) parent.add(n);
    }
    // A converted forest instance remains excluded even when its replacement is hidden.
    const cards = light.forestCards;
    for (const [id, m] of previous) cards.setMatrixAt(id, m);
    const dirty = previous.length;
    previous = [];
    for (const o of data.items)
      if (
        Number.isInteger(o.tree) &&
        o.tree >= 0 &&
        o.tree < cards.instanceMatrix.count
      ) {
        const m = new T.Matrix4();
        cards.getMatrixAt(o.tree, m);
        previous.push([o.tree, m]);
        cards.setMatrixAt(o.tree, new T.Matrix4().makeScale(0, 0, 0));
      }
    if (dirty || previous.length) cards.instanceMatrix.needsUpdate = true;
    attach();
    ctx.invalidate();
  }
  function signature(o) {
    return JSON.stringify([
      o.kind,
      o.asset,
      o.species,
      o.density,
      o.radius,
      o.points,
    ]);
  }
  function attach() {
    const o = edit.selected();
    if (
      o &&
      !brush(o) &&
      nodes.has(o.id) &&
      edit.tool() === "object" &&
      !navigation.active() &&
      o.visible
    )
      gizmo.attach(nodes.get(o.id));
    else gizmo.detach();
  }
  function readTransform(node, o) {
    o.position = node.position.toArray();
    o.rotation = node.rotation.toArray().slice(0, 3);
    o.scale = node.scale.toArray();
  }
  function ground(node, align) {
    const p = node.getWorldPosition(new T.Vector3());
    p.y = floor(p.x, p.z);
    if (align) {
      const x = floor(p.x - 0.2, p.z) - floor(p.x + 0.2, p.z),
        z = floor(p.x, p.z - 0.2) - floor(p.x, p.z + 0.2);
      node.quaternion.setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        new T.Vector3(x, 0.4, z).normalize(),
      );
      node.quaternion.premultiply(
        node.parent.getWorldQuaternion(new T.Quaternion()).invert(),
      );
    }
    node.position.copy(node.parent.worldToLocal(p));
  }
  gizmo.addEventListener("mouseDown", () => {
    gizmoStart = edit.snapshot();
    dragged = true;
  });
  gizmo.addEventListener("objectChange", () => {
    ctx.invalidate();
  });
  gizmo.addEventListener("mouseUp", () => {
    const o = edit.selected();
    if (!o || !gizmoStart) return;
    if (edit.settings.snapGround && gizmo.mode === "translate")
      ground(gizmo.object, edit.settings.align);
    readTransform(gizmo.object, o);
    edit.commit(gizmoStart);
    gizmoStart = null;
  });
  function setRay(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(
      ((e.clientX - r.left) * 2) / r.width - 1,
      1 - ((e.clientY - r.top) * 2) / r.height,
    );
    ray.setFromCamera(ndc, camera);
  }
  function point(e, limit = 105) {
    if (!e) {
      const direction = camera.getWorldDirection(target);
      if (empty)
        return direction.multiplyScalar(6).add(camera.position).clone();
      // Place on visible terrain. Prefer dry, central locations in the lower third.
      const side = new T.Vector3(-direction.z, 0, direction.x).normalize();
      let best = Infinity,
        position;
      for (const d of [5, 7, 10, 14, 18, 22, 27, 35, 45, 60, 80])
        for (const dx of [0, -0.2, 0.2, -0.36, 0.36]) {
          const p = direction
            .clone()
            .multiplyScalar(d)
            .add(camera.position)
            .addScaledVector(side, dx * d);
          p.y = floor(p.x, p.z);
          const projected = p.clone().project(camera);
          if (projected.z > 1 || projected.z < 0) continue;
          const score =
            Math.abs(projected.x) * 0.36 +
            Math.abs(projected.y + 0.48) +
            d * 0.007 +
            (p.y < 0 ? 2 : 0);
          if (score < best) {
            best = score;
            position = p;
          }
        }
      return (
        position || direction.multiplyScalar(7).add(camera.position).clone()
      );
    }
    setRay(e);
    for (let t = 0.15; t < limit; t += 0.18) {
      const p = ray.ray.at(t, target),
        y = floor(p.x, p.z);
      if (p.y <= y) return new T.Vector3(p.x, y, p.z);
    }
    return ray.ray.at(6, new T.Vector3());
  }
  function stamp(e) {
    const p = point(e);
    const { points, mode, radius } = activeBrush;
    if (
      points.length &&
      p.distanceTo(new T.Vector3(...points.at(-1))) < radius * 0.32
    )
      return;
    if (mode === "Flatten" && points.length) p.y = points[0][1];
    if (mode === "Smooth")
      p.y =
        (floor(p.x + radius, p.z) +
          floor(p.x - radius, p.z) +
          floor(p.x, p.z + radius) +
          floor(p.x, p.z - radius)) /
        4;
    points.push(p.toArray());
    edit.hint(points.length + " stamps · Release to apply");
  }
  canvas.addEventListener("pointerdown", (e) => {
    if (ctx.busy() || navigation.active() || e.shiftKey || e.button !== 0)
      return;
    down = [e.clientX, e.clientY];
    dragged = gizmo.dragging;
    if (edit.tool() === "brush") {
      activeBrush = { ...edit.settings, points: [] };
      stamp(e);
    }
  });
  canvas.addEventListener("pointermove", (e) => {
    if (activeBrush) stamp(e);
  });
  canvas.addEventListener("pointercancel", () => {
    down = null;
    activeBrush = null;
  });
  canvas.addEventListener("pointerup", (e) => {
    if (activeBrush) {
      edit.paint(activeBrush);
      activeBrush = null;
      down = null;
      return;
    }
    const start = down;
    down = null;
    if (
      !start ||
      navigation.active() ||
      dragged ||
      Math.hypot(start[0] - e.clientX, start[1] - e.clientY) > 4 ||
      ctx.busy()
    )
      return;
    setRay(e);
    const hit = ray.intersectObject(root, true).find((h) => {
      for (let n = h.object; n; n = n.parent) if (!n.visible) return false;
      return true;
    });
    if (hit) {
      let n = hit.object;
      while (n && !n.userData.id) n = n.parent;
      if (n) return edit.select(n.userData.id, e.metaKey || e.ctrlKey);
    }
    if (!empty && edit.tool() === "trees") {
      const cards = light.forestCards;
      const h = ray.intersectObject(cards, false)[0];
      if (h) {
        const mat = new T.Matrix4(),
          p = new T.Vector3(),
          scale = new T.Vector3();
        cards.getMatrixAt(h.instanceId, mat);
        mat.decompose(p, new T.Quaternion(), scale);
        p.y = floor(p.x, p.z);
        return edit.extract(h.instanceId, p, scale.y);
      }
      return edit.hint("Click a distant forest tree");
    }
    if (!empty) {
      const p = point(e);
      edit.section(
        ray.ray.direction.y > 0 ? "Sky" : p.y <= 0 ? "River" : "Terrain",
      );
    } else edit.section("World");
  });
  function focus() {
    const n = nodes.get(edit.selected()?.id);
    if (!n) return;
    const box = new T.Box3().setFromObject(n);
    const p = box.isEmpty()
      ? n.getWorldPosition(target)
      : box.getCenter(target);
    const d = Math.max(2, box.getSize(new T.Vector3()).length() * 1.2);
    navigation.stop();
    ctx.pose([
      p.x,
      p.y + d * 0.26,
      p.z + d,
      0,
      -14.57,
      48,
      0,
      Math.min(60, Math.round(d)),
    ]);
    ctx.invalidate();
  }
  function frame(t, exporting) {
    key.position.copy(light.direction.value);
    helper.visible =
      !!gizmo.object &&
      !exporting &&
      !navigation.active() &&
      edit.tool() === "object" &&
      !document.querySelector("main.clean");
    gizmo.enabled = helper.visible && !ctx.busy();
    grid.visible = empty && !exporting;
    for (const node of nodes.values()) {
      const o = node.userData;
      if (o.handle) o.handle.visible = !exporting && !navigation.active();
      o.mixer?.setTime(t);
    }
  }
  return {
    sync,
    frame,
    focus,
    ground,
    readTransform,
    nodes,
    update,
    gizmo,
    attach,
    point,
    floor,
    empty: () => empty,
    manipulating: () => !!activeBrush || gizmo.dragging || !!gizmoStart,
  };
}
