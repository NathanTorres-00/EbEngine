import { Muxer, ArrayBufferTarget } from "mp4-muxer";
import { Vector3 } from "three/webgpu";
const $ = (id) => document.getElementById(id);
export function download(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "EB-" + name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export function createOutput({
  renderer,
  camera,
  controls,
  resize,
  sun,
  model,
  blocked,
  landscape = false,
  cameraPath,
  cinema,
}) {
  const dialog = $("publish"),
    button = $("renderFile"),
    status = $("outputStatus");
  const canvas = renderer.domElement;
  let job = null,
    batch = false;
  const queue = [];
  const ids = ["format", "dimensions", "shot", "duration"];
  if (landscape) {
    ids.push("fps15", "samples15");
    if (window.nativeEB) $("format").add(new Option("PNG sequence"));
    $("shot").onchange = format;
  }
  const queueUI = document.createElement("details");
  if (window.nativeEB && landscape) {
    queueUI.innerHTML =
      '<summary>Render queue</summary><p>Queue output settings for this view.</p><div></div><button id="enqueue">Add settings</button> <button id="runQueue">Run queue</button>';
    button.before(queueUI);
    const list = queueUI.querySelector("div");
    function refresh() {
      list.replaceChildren();
      for (const [index, row] of queue.entries()) {
        const remove = document.createElement("button");
        remove.textContent =
          row.format +
          " · " +
          row.dimensions +
          (row.format !== "PNG"
            ? " · " + row.shot + " " + row.fps15 + " fps"
            : " · " + row.samples15 + " samples") +
          "  ×";
        remove.onclick = () => {
          if (!batch) {
            queue.splice(index, 1);
            refresh();
          }
        };
        list.append(remove);
      }
      $("runQueue").disabled = batch || !queue.length;
      $("enqueue").disabled = batch;
    }
    $("enqueue").onclick = () => {
      if (job || batch) return;
      queue.push(Object.fromEntries(ids.map((id) => [id, $(id).value])));
      refresh();
    };
    $("runQueue").onclick = async () => {
      if (batch || job || !queue.length) return;
      if (await window.nativeEB.folder()) {
        batch = true;
        refresh();
        next();
      }
    };
    queueUI.refresh = refresh;
    refresh();
  }
  function next() {
    if (!batch || !dialog.open) return;
    for (const id of ids) $(id).value = queue[0][id];
    format();
    button.click();
  }
  async function deliver(s, blob, name, message) {
    if (!batch) {
      download(blob, name);
      end(message);
      return;
    }
    try {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      if (s !== job) return;
      const file = await window.nativeEB.writeRender(
        bytes,
        name.split(".").pop(),
      );
      if (s !== job) return;
      queue.shift();
      end(queue.length ? "Saved " + file : "Queue complete · " + file, true);
      if (queue.length) requestAnimationFrame(next);
    } catch (e) {
      if (s === job) end(e.message);
    }
  }
  function format() {
    if (landscape) {
      const available = !!cinema()?.duration();
      $("timeline15").disabled = !available;
      if (!available && $("shot").value === "Timeline")
        $("shot").value = "Still breeze";
      $("refine15").hidden = $("format").value !== "PNG";
      $("duration").parentElement.hidden = $("shot").value === "Timeline";
    }
    $("video").hidden = $("format").value === "PNG";
    button.textContent = "Render " + $("format").value;
    status.textContent = "";
  }
  $("output").onclick = () => {
    if (!blocked()) {
      cinema?.()?.stop();
      if (cinema?.()?.duration()) $("shot").value = "Timeline";
      format();
      dialog.showModal();
    }
  };
  $("format").onchange = format;
  $("dismiss").onclick = () => dialog.close();
  dialog.onclose = () => {
    batch = false;
    if (job) end("Cancelled");
  };
  function end(text, advance = false) {
    if (!advance || !queue.length) batch = false;
    queueUI.refresh?.();
    if (!job) return;
    const s = job;
    job = null;
    if (s.encoder && s.encoder.state !== "closed") s.encoder.close();
    s.path?.restore();
    camera.position.copy(s.position);
    camera.lookAt(controls.target);
    if (!landscape) model().rotation.y = s.angle;
    if (sun) sun.shadow.needsUpdate = true;
    controls.enabled = true;
    controls.update();
    for (const el of dialog.querySelectorAll("select")) el.disabled = false;
    resize();
    format();
    status.textContent = text;
  }
  button.onclick = async () => {
    if (job) return end("Cancelled");
    const width = +$("dimensions").value || canvas.width;
    const height = +$("dimensions").value
      ? width === 1080
        ? 1920
        : (width * 9) / 16
      : canvas.height;
    const video = $("format").value === "MP4",
      sequence = $("format").value === "PNG sequence";
    const fps = landscape ? +$("fps15").value : 24;
    const timeline = (video || sequence) && $("shot").value === "Timeline";
    if (timeline && !cinema?.()?.duration()) return end("Add a shot first");
    if (sequence && !batch && !(await window.nativeEB.folder())) return;
    const duration = timeline ? cinema().duration() : +$("duration").value;
    const w = video ? width - (width % 2) : width,
      h = video ? height - (height % 2) : height;
    const s = (job = {
      position: camera.position.clone(),
      angle: landscape ? 0 : model().rotation.y,
      index: 0,
      total: video || sequence ? Math.max(1, Math.round(fps * duration)) : 1,
      fps,
      duration,
      timeline,
      sequence,
      stamp: Date.now(),
      samples: landscape && !video && !sequence ? +$("samples15").value : 0,
      move: $("shot").value,
      path: timeline
        ? cinema().exportPath()
        : (video || sequence) && $("shot").value === "Camera path"
          ? cameraPath?.()
          : null,
      w,
      h,
      warm: landscape
        ? video || sequence
          ? 12
          : Math.max(1, +$("samples15").value)
        : 4,
    });
    controls.enabled = false;
    for (const el of dialog.querySelectorAll("select")) el.disabled = true;
    button.textContent = "Cancel";
    status.textContent = "Preparing…";
    try {
      if (video) {
        if (!globalThis.VideoEncoder)
          throw Error("MP4 needs WebCodecs. Use Chrome on localhost.");
        const config = {
          codec: "avc1.640033",
          width: w,
          height: h,
          bitrate: w >= 3840 ? 55000000 : 18000000,
          framerate: fps,
          latencyMode: "quality",
          avc: { format: "avc" },
        };
        const supported = await VideoEncoder.isConfigSupported(config);
        if (s !== job) return;
        if (!supported.supported)
          throw Error(
            "H.264 unavailable at this size. Try 1280 × 720 in Chrome.",
          );
        s.mux = new Muxer({
          target: new ArrayBufferTarget(),
          video: { codec: "avc", width: w, height: h },
          fastStart: "in-memory",
        });
        s.encoder = new VideoEncoder({
          output: (chunk, meta) => {
            if (s === job) s.mux.addVideoChunk(chunk, meta);
          },
          error: (e) => {
            if (s === job) end(e.message);
          },
        });
        s.encoder.configure(config);
      }
      renderer.setPixelRatio(1);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.fov = landscape
        ? camera.fov
        : w < h
          ? Math.min(79, (39 * h) / w)
          : 39;
      camera.updateProjectionMatrix();
      s.ready = true;
    } catch (e) {
      end(e.message);
    }
  };
  function beforeRender() {
    const s = job;
    if (!s?.ready || s.total === 1) return;
    const t = s.index / (s.total - 1),
      ease = (1 - Math.cos(t * Math.PI)) / 2;
    if (s.path)
      return s.path.seek(s.timeline ? s.index / (s.fps * s.duration) : t);
    const offset = s.position.clone().sub(controls.target);
    if (landscape) {
      const dir = controls.target.clone().sub(s.position);
      if (s.move === "Pan")
        dir.applyAxisAngle(new Vector3(0, 1, 0), 0.28 * (0.5 - ease));
      camera.lookAt(s.position.clone().add(dir));
      return;
    }
    if (s.move === "Arc") {
      // Limit the sweep for the gallery and colonnade cameras so the lens
      // stays on the room side of the wall and the pillars.
      const angle = Math.atan2(offset.x, offset.z);
      const radius = Math.hypot(offset.x, offset.z);
      const limit = (x) =>
        Math.asin(Math.min(1, Math.max(-1, (x - controls.target.x) / radius)));
      const start = Math.min(0.4, Math.max(0, limit(4.28) - angle));
      const stop = Math.max(-0.4, Math.min(0, limit(-3.05) - angle));
      offset.applyAxisAngle(
        new Vector3(0, 1, 0),
        start + (stop - start) * ease,
      );
    }
    if (s.move === "Push in") offset.multiplyScalar(1 - 0.36 * ease);
    if (s.move === "Turntable") {
      model().rotation.y = s.angle + (2 * Math.PI * s.index) / s.total;
      if (sun) sun.shadow.needsUpdate = true;
    }
    camera.position.copy(controls.target).add(offset);
    camera.lookAt(controls.target);
  }
  function afterRender() {
    const s = job;
    if (!s?.ready || s.warm-- > 0 || s.encoder?.encodeQueueSize > 5) return;
    try {
      if (!s.encoder) {
        s.ready = false;
        canvas.toBlob(async (blob) => {
          if (job !== s) return;
          if (s.sequence && blob) {
            try {
              const bytes = new Uint8Array(await blob.arrayBuffer());
              if (s !== job) return;
              await window.nativeEB.writeRender(bytes, "png", s.stamp, s.index);
              if (s !== job) return;
              status.textContent = "Frame " + ++s.index + " / " + s.total;
              if (s.index === s.total) {
                if (batch) queue.shift();
                end("Saved " + s.total + " PNG frames", true);
                if (batch) requestAnimationFrame(next);
              } else s.ready = true;
            } catch (e) {
              if (s === job) end(e.message);
            }
            return;
          }
          if (blob)
            deliver(s, blob, "render.png", "PNG saved · " + s.w + " × " + s.h);
          else end("PNG failed");
        }, "image/png");
        return;
      }
      const frame = new VideoFrame(canvas, {
        timestamp: Math.round((s.index * 1e6) / s.fps),
        duration:
          Math.round(((s.index + 1) * 1e6) / s.fps) -
          Math.round((s.index * 1e6) / s.fps),
      });
      try {
        s.encoder.encode(frame, { keyFrame: s.index % (2 * s.fps) === 0 });
      } finally {
        frame.close();
      }
      status.textContent = "Frame " + ++s.index + " / " + s.total;
      if (s.index === s.total) {
        s.ready = false;
        s.encoder
          .flush()
          .then(() => {
            if (job !== s) return;
            s.mux.finalize();
            deliver(
              s,
              new Blob([s.mux.target.buffer], { type: "video/mp4" }),
              "motion.mp4",
              "MP4 saved · " + s.total + " frames",
            );
          })
          .catch((e) => {
            if (job === s) end(e.message);
          });
      }
    } catch (e) {
      end(e.message);
    }
  }
  return {
    beforeRender,
    afterRender,
    panning: () => job?.move === "Pan" && job.total > 1,
    samples: () => job?.samples || 0,
    isRendering: () => !!job,
    exportFPS: () => job?.fps ?? 24,
    exportTime: () => (job ? job.index / job.fps : null),
  };
}
